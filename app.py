"""
Serveur local de scoring - import CSV -> detection avec les 3 modeles deja entraines
========================================================================================

Sert le dashboard unifie (dashboard.html) ET expose une API pour scorer un fichier
CSV importe par l'utilisateur avec l'un des 3 modeles deja entraines (structuring,
cash-intensif, reseau). Pas de reentrainement - un CSV importe n'a generalement pas
de typologie labellisee, donc rien sur quoi reentrainer ; on applique les modeles
existants (comme score_transaction.py, mais pour un fichier entier via une interface
web plutot qu'un compte via la ligne de commande).

USAGE :
  python3 app.py
  puis ouvrir http://127.0.0.1:5000 dans un navigateur.

PREREQUIS : les 3 pipelines doivent avoir deja tourne au moins une fois (model_*.joblib
presents) - ce serveur ne fait QUE charger des modeles existants, jamais les creer.
"""

import io
import json
import os
import traceback

import joblib
import numpy as np
import pandas as pd
from flask import Flask, jsonify, request, send_file

from detect_structuring import (
    CANDIDATES as CANDIDATES_STRUCT,
    find_col,
    add_threshold_flags,
    add_maroc_flag,
    compute_emitter_features,
    compute_receiver_features,
    apply_business_rules as apply_rules_struct,
    FEATURE_COLUMNS as FEATURES_STRUCT,
    MODEL_PATH as MODEL_PATH_STRUCT,
)
from detect_cash_intensif import (
    engineer_features as engineer_features_cash,
    apply_business_rules as apply_rules_cash,
    FEATURE_COLUMNS as FEATURES_CASH,
    MODEL_PATH as MODEL_PATH_CASH,
)
from detect_reseau import (
    build_graph_features,
    apply_business_rules as apply_rules_reseau,
    FEATURE_COLUMNS as FEATURES_RESEAU,
    MODEL_PATH as MODEL_PATH_RESEAU,
)
from generate_dashboard import FEATURE_LABELS

app = Flask(__name__)
# Limite la taille d'un CSV importe (Mo) - sans ca, un fichier enorme (ou un envoi
# malveillant repete) peut saturer la memoire du serveur avant meme d'atteindre le
# parsing pandas. 50 Mo est largement suffisant pour les CSV de transactions vises ici.
app.config["MAX_CONTENT_LENGTH"] = 50 * 1024 * 1024


@app.errorhandler(413)
def fichier_trop_volumineux(e):
    return jsonify({"error": "Fichier trop volumineux (limite : 50 Mo)."}), 413


# Colonnes necessaires pour SCORER (pas de label/typologie requis, contrairement a
# l'entrainement - un fichier importe par un utilisateur n'a generalement pas de
# colonne "Is_laundering" ou "Laundering_type").
SCORING_CANDIDATES = {
    k: v for k, v in CANDIDATES_STRUCT.items() if k in ("amount", "date", "sender", "receiver", "payment_type")
}

def load_threshold(metrics_path, default=0.5):
    """Seuil de decision optimise sauvegarde par le pipeline d'entrainement - permet de
    dire si un score constitue une VRAIE alerte pour ce modele, pas juste un chiffre brut
    (chaque prototype a son propre seuil, cf detect_*.py)."""
    if os.path.exists(metrics_path):
        with open(metrics_path, encoding="utf-8") as f:
            return json.load(f).get("threshold_proba", default)
    return default


MODELS = {
    "structuring": {
        "label": "Structuring & Smurfing",
        "model_path": MODEL_PATH_STRUCT,
        "features": FEATURES_STRUCT,
        "threshold": load_threshold("metrics.json"),
    },
    "cash_intensif": {
        "label": "Cash-intensif",
        "model_path": MODEL_PATH_CASH,
        "features": FEATURES_CASH,
        "threshold": load_threshold("metrics_cash_intensif.json"),
    },
    "reseau": {
        "label": "Reseau / Graphe",
        "model_path": MODEL_PATH_RESEAU,
        "features": FEATURES_RESEAU,
        "threshold": load_threshold("metrics_reseau.json"),
    },
}


def detect_columns(df):
    cols = {}
    missing = []
    for name, candidates in SCORING_CANDIDATES.items():
        try:
            cols[name] = find_col(df, candidates, name)
        except ValueError:
            missing.append(name)
    if missing:
        raise ValueError(
            f"Colonnes introuvables pour {missing} - ce fichier n'a pas le schema attendu "
            f"(emetteur/beneficiaire/montant/date/type de paiement). Colonnes disponibles : {list(df.columns)}"
        )
    return cols


def score_structuring(df, cols):
    df = df.copy()
    df[cols["date"]] = pd.to_datetime(df[cols["date"]], errors="coerce")
    df = df.dropna(subset=[cols["date"]])
    df = add_threshold_flags(df, cols)
    df = add_maroc_flag(df, cols)

    frames = []
    for _, group in df.groupby(cols["sender"]):
        frames.append(compute_emitter_features(group, cols))
    out = pd.concat(frames, ignore_index=True) if frames else df

    out = out.sort_values(cols["receiver"])
    smurf_frames = []
    for _, group in out.groupby(cols["receiver"]):
        smurf_frames.append(compute_receiver_features(group, cols))
    out = pd.concat(smurf_frames, ignore_index=True) if smurf_frames else out
    out[FEATURES_STRUCT] = out[FEATURES_STRUCT].fillna(0)
    out = apply_rules_struct(out)
    return out


def score_cash_intensif(df, cols):
    df = df.copy()
    out = engineer_features_cash(df, cols)
    out = apply_rules_cash(out)
    return out


def score_reseau(df, cols):
    df = df.copy()
    df[cols["date"]] = pd.to_datetime(df[cols["date"]], errors="coerce")
    df = df.dropna(subset=[cols["date"]])
    df = add_maroc_flag(df, cols)
    # Fichier autonome importe (pas de split temporel a respecter ici, pas de "futur"
    # a proteger vis-a-vis d'un train/test) : le graphe est construit sur tout le fichier.
    out = build_graph_features(df, cols, df)
    out = apply_rules_reseau(out)
    return out


SCORERS = {
    "structuring": score_structuring,
    "cash_intensif": score_cash_intensif,
    "reseau": score_reseau,
}


def _fmt_dh(v):
    try:
        return f"{float(v):,.0f}".replace(",", " ")
    except (TypeError, ValueError):
        return str(v)


def motif_structuring(row):
    """Motif deterministe (pas de LLM) : instantane, sans quota ni latence, indispensable
    pour un scoring interactif. Priorite aux regles metier reellement declenchees (motif
    precis et actionnable) ; a defaut, motif generique base sur le signal le plus ecarte."""
    if row.get("R4_smurfing", 0) == 1:
        return f"Smurfing : {row.get('nb_emetteurs_distincts_vers_beneficiaire_7j', 0):.0f} emetteurs distincts vers ce beneficiaire en 7 jours."
    if row.get("R1_fractionnement", 0) == 1:
        return f"Fractionnement : {row.get('nb_trans_sous_seuil_7j', 0):.0f} transactions sous le seuil de detection en 7 jours."
    if row.get("R2_cumul_24h", 0) == 1:
        return f"Cumul proche du seuil sur 24h ({_fmt_dh(row.get('montant_cumule_7j', 0))})."
    if row.get("R3_hawala", 0) == 1:
        return "Signature de transfert alternatif : depot especes suivi d'un virement sortant de montant equivalent sous 48h."
    if row.get("RM1_alt_transfert_maroc", 0) == 1:
        return "Signature de transfert alternatif liee au Maroc (cf. priorite BAM sur les systemes financiers alternatifs)."
    return f"Signal du modele sans regle explicite declenchee (deviation vs historique : {row.get('deviation_vs_historique', 0):.1f})."


def motif_cash_intensif(row):
    if row.get("R6_cash_mois", 0) == 1:
        return f"Cumul cash mensuel de {_fmt_dh(row.get('montant_cash_cumule_30j', 0))} (seuil CGI Art. 11-II/106 : 50 000/mois)."
    if row.get("R5_cash_jour", 0) == 1:
        return f"Cumul cash journalier de {_fmt_dh(row.get('montant_cash_cumule_24h', 0))} (seuil CGI Art. 11-II/106 : 5 000/jour)."
    if row.get("R7_facture_cash", 0) == 1:
        return "Facture reglee en especes >= 20 000 (CGI Art. 193, amende de 6%)."
    if row.get("R8_retraits_frequents", 0) == 1:
        return f"{row.get('nb_retraits_cash_7j', 0):.0f} retraits especes en 7 jours."
    return f"Signal du modele sans regle explicite declenchee (ratio cash/total 30j : {row.get('ratio_cash_total_30j', 0):.0%})."


def motif_reseau(row):
    if row.get("R9_cycle", 0) == 1:
        return f"Compte implique dans un cycle de transactions (taille {row.get('scc_size', 0):.0f})."
    if row.get("R10_fan_in", 0) == 1:
        return f"Beneficiaire d'une concentration de flux : {row.get('in_degree_beneficiaire', 0):.0f} emetteurs distincts."
    if row.get("R12_ratio_extreme", 0) == 1:
        return f"Ratio entrant/sortant extreme ({row.get('in_out_ratio', 0):.2f})."
    if row.get("R11_reciprocite", 0) == 1:
        return "Flux reciproques detectes avec au moins une contrepartie (aller-retour)."
    if row.get("RM2_structure_maroc", 0) == 1:
        return "Structure de reseau suspecte avec exposition Maroc (cf. priorite BAM sur les systemes financiers alternatifs)."
    return f"Signal du modele sans regle explicite declenchee (PageRank : {row.get('pagerank', 0):.4f})."


MOTIF_BUILDERS = {
    "structuring": motif_structuring,
    "cash_intensif": motif_cash_intensif,
    "reseau": motif_reseau,
}


def score_one_model(model_key, df, cols):
    """Calcule le score par compte pour UN modele deja entraine. Reutilise par l'endpoint
    mono-modele et par l'endpoint d'orchestration (les 3 modeles en une requete)."""
    model_info = MODELS[model_key]
    if not os.path.exists(model_info["model_path"]):
        raise FileNotFoundError(f"{model_info['model_path']} introuvable - lance d'abord le pipeline correspondant.")

    featured = SCORERS[model_key](df, cols).copy()
    model = joblib.load(model_info["model_path"])
    X = featured[model_info["features"]].fillna(0)
    featured["score_modele"] = model.predict_proba(X)[:, 1]
    featured["compte"] = featured[cols["sender"]].astype(str)
    per_account = featured.sort_values("score_modele", ascending=False).drop_duplicates("compte").copy()
    # Motif calcule uniquement sur les lignes retenues (une par compte), pas sur le
    # fichier transaction par transaction en amont - inutile de le calculer pour des
    # lignes qui seront de toute facon ecartees par le drop_duplicates.
    #
    # PRINCIPE D'ARCHITECTURE (pas une limite a corriger, un choix delibere) : le score
    # XGBoost lui-meme n'a et ne peut avoir aucune connaissance du droit marocain - c'est
    # un modele statistique entraine sur les motifs de SAML-D, rien de plus. Le droit
    # marocain (CGI pour cash-intensif, MENAFATF Cas n°22 pour structuring/reseau, BAM pour
    # RM1/RM2) vit exclusivement dans CETTE couche de regles/motifs, evaluee en parallele
    # du score ML, jamais injectee dans son entrainement. C'est le motif ci-dessus, pas le
    # score, qui porte la conformite reglementaire - imiter une "IA qui connait la loi"
    # serait un mensonge architectural, pas une amelioration.
    per_account["motif"] = per_account.apply(MOTIF_BUILDERS[model_key], axis=1)
    return per_account, model_info


@app.route("/")
def index():
    return send_file("dashboard.html")


@app.route("/api/score", methods=["POST"])
def api_score():
    # Comportement par defaut (et seul chemin expose par le dashboard) : orchestrer les
    # 3 modeles automatiquement, sans choix manuel - voir api_score_all(). Le parametre
    # "model" explicite reste accepte pour un usage ponctuel/debug d'un seul modele.
    model_key = request.form.get("model", "all")
    if model_key == "all":
        return api_score_all()
    if model_key not in MODELS:
        return jsonify({"error": f"Modele inconnu : {model_key}"}), 400

    file = request.files.get("file")
    if file is None:
        return jsonify({"error": "Aucun fichier recu"}), 400

    try:
        df = pd.read_csv(io.BytesIO(file.read()))
    except Exception as e:
        return jsonify({"error": f"CSV illisible : {e}"}), 400

    try:
        cols = detect_columns(df)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    try:
        per_account, model_info = score_one_model(model_key, df, cols)
        top = per_account.head(50)

        records = []
        for _, row in top.iterrows():
            records.append({
                "compte": row["compte"],
                "score_modele": round(float(row["score_modele"]), 4),
                "features": {c: round(float(row[c]), 3) for c in model_info["features"]},
            })

        return jsonify({
            "model": model_key,
            "model_label": model_info["label"],
            "colonnes_detectees": {k: v for k, v in cols.items()},
            "n_lignes": int(len(df)),
            "n_comptes_scores": int(len(per_account)),
            "alertes": records,
        })
    except FileNotFoundError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": f"Erreur pendant le scoring : {e}"}), 500


def api_score_all():
    """Orchestration : passe le fichier importe par les 3 modeles automatiquement (pas
    de choix manuel) et renvoie une vue consolidee par compte - c'est cette forme,
    pas un modele unique fusionnant les 3 typologies, qui correspond a la fois a une
    vraie integration core banking et a ce que fait reellement l'industrie AML
    (plusieurs detecteurs specialises orchestres, jamais un classificateur universel -
    fusionner degraderait la precision par typologie, deja constate empiriquement).

    PRECISION : seuls les comptes dont le score depasse le seuil de decision optimise
    d'AU MOINS UN modele sont remontes comme alerte - pas un "top N par score brut"
    qui inclurait des comptes sans veritable signal. C'est ce qui distingue un systeme
    AML exploitable d'une simple liste de scores."""
    file = request.files.get("file")
    if file is None:
        return jsonify({"error": "Aucun fichier recu"}), 400

    try:
        df = pd.read_csv(io.BytesIO(file.read()))
    except Exception as e:
        return jsonify({"error": f"CSV illisible : {e}"}), 400

    try:
        cols = detect_columns(df)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    try:
        per_model = {}
        for model_key in MODELS:
            per_account, model_info = score_one_model(model_key, df, cols)
            per_model[model_key] = (per_account.set_index("compte"), model_info["threshold"], model_info["features"])

        # Marge de severite = a quel point le score depasse le seuil de decision du modele,
        # normalisee entre 0 (juste au-dessus du seuil) et 1 (score maximal). Un compte peut
        # etre a risque eleve avec UN SEUL scenario si le signal y est tres fort (ex: cumul
        # cash tres au-dessus du seuil legal, ou motif tres net) - pas seulement s'il cumule
        # plusieurs scenarios a la fois. Les deux voies vers "eleve" sont volontairement
        # independantes : largeur (plusieurs scenarios) OU profondeur (un signal tres marque).
        MARGE_RISQUE_ELEVE = 0.5

        def marge_severite(score, threshold):
            if threshold >= 1:
                return 0.0
            return max(0.0, (score - threshold) / (1 - threshold))

        all_comptes = sorted(set().union(*[acc_df.index for acc_df, _, _ in per_model.values()]))
        alertes = []
        n_alertes_par_scenario = {k: 0 for k in MODELS}
        for compte in all_comptes:
            scores, marges, scenarios_declenches = {}, {}, []
            motifs, features = {}, {}
            for model_key, (acc_df, threshold, feature_cols) in per_model.items():
                has_row = compte in acc_df.index
                score = float(acc_df.loc[compte, "score_modele"]) if has_row else 0.0
                scores[model_key] = round(score, 4)
                if score >= threshold:
                    scenarios_declenches.append(model_key)
                    n_alertes_par_scenario[model_key] += 1
                    marges[model_key] = round(marge_severite(score, threshold), 3)
                    label = MODELS[model_key]["label"]
                    if has_row:
                        row = acc_df.loc[compte]
                        motifs[label] = row["motif"]
                        features[label] = {
                            FEATURE_LABELS.get(c, c): round(float(row[c]), 3) for c in feature_cols
                        }

            if not scenarios_declenches:
                continue  # PAS une alerte : aucun modele ne depasse son seuil - on ne le remonte pas

            marge_max = max(marges.values())
            niveau = "eleve" if (len(scenarios_declenches) >= 2 or marge_max >= MARGE_RISQUE_ELEVE) else "moyen"
            alertes.append({
                "compte": compte,
                "scores": scores,
                "scenarios_declenches": [MODELS[k]["label"] for k in scenarios_declenches],
                "motifs": motifs,
                "features": features,
                "nb_modeles_alertes": len(scenarios_declenches),
                "score_max": max(scores.values()),
                "marge_severite_max": marge_max,
                "niveau_risque": niveau,
            })

        alertes.sort(key=lambda r: (r["niveau_risque"] == "eleve", r["nb_modeles_alertes"], r["marge_severite_max"]), reverse=True)
        n_comptes_haut_risque = sum(1 for a in alertes if a["niveau_risque"] == "eleve")

        return jsonify({
            "model": "all",
            "model_label": "Les 3 modeles (orchestration)",
            "colonnes_detectees": {k: v for k, v in cols.items()},
            "n_lignes": int(len(df)),
            "n_comptes_total": len(all_comptes),
            "n_alertes_total": len(alertes),
            "n_comptes_haut_risque": n_comptes_haut_risque,
            "seuils": {k: round(v[1], 3) for k, v in per_model.items()},
            "repartition_scenarios": [
                {"scenario": MODELS[k]["label"], "n": n,
                 "pct": round(100 * n / len(alertes), 1) if alertes else 0}
                for k, n in n_alertes_par_scenario.items()
            ],
            "alertes": alertes[:100],
        })
    except FileNotFoundError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": f"Erreur pendant le scoring : {e}"}), 500


if __name__ == "__main__":
    # debug=True expose la console de debogage Werkzeug, qui permet l'execution de code
    # arbitraire depuis une page d'erreur - un risque reel des qu'un serveur est accessible
    # au-dela de 127.0.0.1. Desactive ici ; en local, la variable FLASK_DEBUG=1 le
    # reactive explicitement pour qui en a besoin sans en faire le comportement par defaut.
    debug_mode = os.environ.get("FLASK_DEBUG") == "1"
    port = int(os.environ.get("PORT", 5000))
    print(f"Dashboard + API de scoring : http://127.0.0.1:{port}")
    app.run(debug=debug_mode, host="0.0.0.0", port=port)
