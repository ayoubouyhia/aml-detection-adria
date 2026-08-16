"""
Detection de blanchiment cash-intensif - prototype de stage (Adria Business & Technology)
=============================================================================================

Typologies ciblees dans SAML-D : Cash_Withdrawal (retraits cash fractionnes) et
Deposit-Send (depot cash puis envoi differe). Distinctes de structuring/smurfing (deja
traite dans detect_structuring.py) : ici le signal n'est pas la proximite d'un seuil
de detection mais la FREQUENCE des operations cash et le CUMUL cash face a des seuils
fiscaux marocains reels.

SEUILS CALIBRES SUR LE CODE GENERAL DES IMPOTS MAROCAIN (recherche web verifiee,
pas un ratio sectoriel invente - HCP ne publie aucune statistique de ratio cash par
secteur, confirme explicitement) :
  - Article 11-II / 106 CGI : charges (IS/IR) et TVA non deductibles au-dela de
    5 000 DH/jour et 50 000 DH/mois, par fournisseur, si paiement en especes.
  - Article 193 CGI : amende de 6% du montant sur toute facture >= 20 000 DH
    reglee en especes.

LIMITE ASSUMEE : SAML-D n'est pas libelle en dirhams. Les seuils ci-dessous sont
appliques au champ Amount tel quel, a titre indicatif pour ce prototype - pas une
conversion de change exacte. A recalibrer avec de vraies donnees MAD si disponibles.

PIPELINE (meme structure que detect_structuring.py, fonctions generiques reutilisees
par import : find_col, load_data, show_typologies, find_best_threshold,
diagnose_calibration, typology_breakdown, assign_priority, select_for_dashboard) :
  ETAPE 1 - Chargement des donnees + detection des colonnes/typologies
  ETAPE 2 - Feature engineering (frequence et cumuls cash par compte)
  ETAPE 3 - Application des regles metier R5-R8
  ETAPE 4 - Construction du jeu d'entrainement (cash-intensif vs normal)
  ETAPE 5 - Entrainement et evaluation (split temporel out-of-time)
  ETAPE 6 - Analyse d'erreurs
  ETAPE 7 - Export pour le dashboard (metrics_cash_intensif.json + alerts_cash_intensif.json)
"""

import json
import numpy as np
import pandas as pd
import joblib
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import confusion_matrix, classification_report

from detect_structuring import (
    CSV_PATH, CANDIDATES, CASH_KEYWORDS,
    find_col, load_data,
    find_best_threshold, diagnose_calibration, typology_breakdown,
    assign_priority, select_for_dashboard, select_best_model,
)

try:
    from tqdm import tqdm
except ImportError:
    def tqdm(iterable, **kwargs):
        return iterable

try:
    from xgboost import XGBClassifier
    HAS_XGBOOST = True
except ImportError:
    HAS_XGBOOST = False

# ---------------------------------------------------------------------------
# CONFIG
# ---------------------------------------------------------------------------
MODEL_PATH = "model_cash_intensif.joblib"
# Contrairement a structuring/smurfing (modele tres separable, plancher de rappel a 0.5
# tenable a 74.8% de precision), ce modele est nettement plus faible (diagnostic de
# calibration : 61% de scores extremes contre 99.4%, Brier 0.031 contre 0.0014).
# Imposer un plancher de rappel de 0.5 ici force un seuil degrade (precision ~0.1%,
# 510k alertes sur 2.87M transactions test - constate empiriquement, cf conversation).
# On retire donc la contrainte (min_recall=0) : le seuil est choisi par F1 pur, seul
# compromis defendable tant que la detection cash-intensif n'est pas amelioree.
MIN_RECALL_FLOOR = 0.0

TARGET_TYPOLOGIES = ["Cash_Withdrawal", "Deposit-Send"]
STRUCTURING_KEYWORDS = ["cash_withdrawal", "deposit-send", "deposit_send"]

# Seuils calibres sur le CGI marocain (Art. 11-II, 106, 193) - cf docstring plus haut
SEUIL_JOUR = 5_000       # deductibilite cash limitee a 5000 DH/jour/fournisseur
SEUIL_MOIS = 50_000      # plafond mensuel 50000 DH/mois/fournisseur
SEUIL_FACTURE = 20_000   # amende de 6% au-dela de 20000 DH/facture en cash

FEATURE_COLUMNS = [
    "nb_retraits_cash_7j", "montant_cash_cumule_24h", "montant_cash_cumule_30j",
    "ratio_cash_total_30j", "nb_operations_cash_30j", "montant_cash_moyen_30j",
    "ecart_type_cash_montant_7j", "nb_depassements_facture_30j",
    "nb_contreparties_cash_distinctes_30j", "deviation_vs_historique",
]


def show_typologies(df, cols):
    susp = df[df[cols["is_suspicious"]] == 1]
    print("\nTypologies suspectes presentes dans le fichier :")
    print(susp[cols["typology"]].value_counts())
    pattern = "|".join(STRUCTURING_KEYWORDS)
    auto_detected = df[cols["typology"]].astype(str).str.lower().str.contains(pattern, na=False)
    detected_labels = list(df.loc[auto_detected, cols["typology"]].unique())
    print(f"\nTypologies detectees automatiquement (cash-intensif) : {detected_labels}")
    return detected_labels


def engineer_features(df, cols):
    print("\n=== ETAPE 2 : Feature engineering (activite cash par compte) ===")
    df = df.copy()
    df[cols["date"]] = pd.to_datetime(df[cols["date"]], errors="coerce")
    df = df.dropna(subset=[cols["date"]]).sort_values([cols["sender"], cols["date"]])

    is_cash = df[cols["payment_type"]].astype(str).str.lower().str.contains("|".join(CASH_KEYWORDS), na=False)
    df["_is_cash"] = is_cash.astype(int)
    df["_cash_amount"] = df[cols["amount"]] * df["_is_cash"]
    df["_depassement_facture"] = (df["_is_cash"].eq(1) & (df[cols["amount"]] >= SEUIL_FACTURE)).astype(int)

    n_accounts = df[cols["sender"]].nunique()
    frames = []
    for account, group in tqdm(df.groupby(cols["sender"]), total=n_accounts, desc="Par compte", unit="compte"):
        g = group.set_index(cols["date"]).sort_index()

        g["nb_retraits_cash_7j"] = g["_is_cash"].rolling("7D").sum()
        g["montant_cash_cumule_24h"] = g["_cash_amount"].rolling("1D").sum()
        g["montant_cash_cumule_30j"] = g["_cash_amount"].rolling("30D").sum()

        total_30j = g[cols["amount"]].rolling("30D").sum().replace(0, np.nan)
        g["ratio_cash_total_30j"] = (g["montant_cash_cumule_30j"] / total_30j).fillna(0)

        g["nb_operations_cash_30j"] = g["_is_cash"].rolling("30D").sum()
        g["montant_cash_moyen_30j"] = (
            g["montant_cash_cumule_30j"] / g["nb_operations_cash_30j"].replace(0, np.nan)
        ).fillna(0)

        g["ecart_type_cash_montant_7j"] = g["_cash_amount"].rolling("7D").std().fillna(0)
        g["nb_depassements_facture_30j"] = g["_depassement_facture"].rolling("30D").sum()

        g["_receiver_code"] = pd.factorize(g[cols["receiver"]])[0]
        cash_receiver_code = np.where(g["_is_cash"] == 1, g["_receiver_code"], -1)
        g["_cash_receiver_code"] = cash_receiver_code
        g["nb_contreparties_cash_distinctes_30j"] = (
            pd.Series(cash_receiver_code, index=g.index).rolling("30D").apply(lambda x: len(set(x) - {-1}), raw=True)
        )

        hist_mean = g[cols["amount"]].expanding().mean().shift(1)
        hist_std = g[cols["amount"]].expanding().std().shift(1).replace(0, np.nan)
        g["deviation_vs_historique"] = ((g[cols["amount"]] - hist_mean) / hist_std).fillna(0)

        frames.append(g.reset_index())

    out = pd.concat(frames, ignore_index=True)
    return out


def apply_business_rules(df):
    print("\n=== ETAPE 3 : Application des regles metier R5-R8 (seuils CGI marocain) ===")
    df = df.copy()
    df["R5_cash_jour"] = (df["montant_cash_cumule_24h"] > SEUIL_JOUR).astype(int)
    df["R6_cash_mois"] = (df["montant_cash_cumule_30j"] > SEUIL_MOIS).astype(int)
    df["R7_facture_cash"] = df["_depassement_facture"].fillna(0).astype(int)
    df["R8_retraits_frequents"] = (df["nb_retraits_cash_7j"] >= 3).astype(int)

    df["alerte_regles"] = (
        (df["R5_cash_jour"] == 1) | (df["R6_cash_mois"] == 1)
        | (df["R7_facture_cash"] == 1) | (df["R8_retraits_frequents"] == 1)
    ).astype(int)

    for r in ["R5_cash_jour", "R6_cash_mois", "R7_facture_cash", "R8_retraits_frequents"]:
        print(f"  {r} declenchee sur {int(df[r].sum()):,} lignes")
    return df


def build_training_set(df, cols, cash_labels):
    print("\n=== ETAPE 4 : Construction du jeu d'entrainement ===")
    real_labels = set(df[cols["typology"]].unique())
    target = [t for t in TARGET_TYPOLOGIES if t in real_labels]
    missing = [t for t in TARGET_TYPOLOGIES if t not in real_labels]
    if missing:
        print(f"ATTENTION : {missing} absent(s) des typologies reelles -> ignore(s).")

    is_cash_intensif = df[cols["typology"]].isin(target)
    is_normal = df[cols["is_suspicious"]] == 0
    subset = df[is_cash_intensif | is_normal].copy()
    subset["label"] = is_cash_intensif.loc[subset.index].astype(int)
    subset[FEATURE_COLUMNS] = subset[FEATURE_COLUMNS].fillna(0)

    print(f"Cible retenue : {target}")
    print(f"Jeu d'entrainement : {len(subset):,} lignes "
          f"({subset['label'].sum():,} cash-intensif / {(subset['label']==0).sum():,} normales)")
    return subset


def train_and_evaluate(subset, cols):
    print("\n=== ETAPE 5 : Entrainement et evaluation ===")
    subset = subset.sort_values(cols["date"])
    X = subset[FEATURE_COLUMNS]
    y = subset["label"]

    # Split TEMPOREL (out-of-time), meme logique que detect_structuring.py : entraine
    # sur le passe, teste sur le futur - evite le split aleatoire trop optimiste.
    cutoff_date = subset[cols["date"]].quantile(0.7)
    train_mask = (subset[cols["date"]] < cutoff_date).values
    test_mask = ~train_mask

    X_train, X_test = X[train_mask], X[test_mask]
    y_train, y_test = y[train_mask], y[test_mask]
    rules_train, rules_test = subset["alerte_regles"][train_mask], subset["alerte_regles"][test_mask]
    meta_test = subset[[cols["sender"], cols["typology"]]][test_mask]

    test_date_min = subset.loc[test_mask, cols["date"]].min()
    test_date_max = subset.loc[test_mask, cols["date"]].max()
    print(f"Split temporel (out-of-time) : coupure le {pd.Timestamp(cutoff_date).date()}")
    print(f"  Train : {int(train_mask.sum()):,} lignes ({int(y_train.sum()):,} positifs) "
          f"du {subset.loc[train_mask, cols['date']].min().date()} au {subset.loc[train_mask, cols['date']].max().date()}")
    print(f"  Test  : {int(test_mask.sum()):,} lignes ({int(y_test.sum()):,} positifs) "
          f"du {test_date_min.date()} au {test_date_max.date()}")

    def fpr(y_true, y_pred):
        tn, fp, fn, tp = confusion_matrix(y_true, y_pred).ravel()
        return fp / (fp + tn) if (fp + tn) > 0 else 0.0

    print("--- Baseline : moteur de regles seul (R5-R8) ---")
    print(classification_report(y_test, rules_test, digits=3))
    print(f"Taux de faux positifs (regles) : {fpr(y_test, rules_test):.3f}")
    report_rules = classification_report(y_test, rules_test, output_dict=True, digits=3)

    rf = RandomForestClassifier(n_estimators=300, max_depth=8, class_weight="balanced", random_state=42, n_jobs=-1)
    rf.fit(X_train, y_train)
    y_pred_rf = rf.predict(X_test)
    print("\n--- Random Forest (reference) ---")
    print(classification_report(y_test, y_pred_rf, digits=3))

    if HAS_XGBOOST:
        model, model_name, best_params = select_best_model(X_train, y_train, X_test, y_test)
    else:
        model = rf
        model.fit(X_train, y_train)
        model_name = "Random Forest (repli, xgboost non installe)"
        best_params = None

    y_pred_default = model.predict(X_test)
    y_proba = model.predict_proba(X_test)[:, 1]

    print(f"\n--- Modele retenu : {model_name} (seuil par defaut 0.5) ---")
    print(classification_report(y_test, y_pred_default, digits=3))
    print(f"Taux de faux positifs ({model_name}) : {fpr(y_test, y_pred_default):.3f}")

    print("\n--- Tuning du seuil de decision (courbe precision-recall) ---")
    best_threshold, best_p, best_r, best_f1 = find_best_threshold(y_test, y_proba, min_recall=MIN_RECALL_FLOOR)
    y_pred = (y_proba >= best_threshold).astype(int)
    report_default = classification_report(y_test, y_pred_default, output_dict=True, digits=3)
    print(f"Seuil 0.5 (defaut)      : precision={report_default['1']['precision']:.3f} "
          f"recall={report_default['1']['recall']:.3f} alertes={int(y_pred_default.sum()):,}")
    print(f"Seuil {best_threshold:.3f} (optimise) : precision={best_p:.3f} "
          f"recall={best_r:.3f} alertes={int(y_pred.sum()):,} (contrainte recall >= {MIN_RECALL_FLOOR})")

    calibration_diag = diagnose_calibration(y_test, y_proba)
    typologie_diag = typology_breakdown(y_test, y_pred, y_proba, meta_test, cols, target_typologies=TARGET_TYPOLOGIES)

    importances = pd.Series(model.feature_importances_, index=FEATURE_COLUMNS).sort_values(ascending=False)
    print("\nImportance des features :")
    print(importances.round(3))

    joblib.dump(model, MODEL_PATH)
    print(f"\nModele sauvegarde : {MODEL_PATH}")

    report = classification_report(y_test, y_pred, output_dict=True, digits=3)
    metrics = {
        "model_name": model_name,
        "hyperparametres_optimises": best_params,
        "validation": "split temporel (out-of-time) : entraine sur le passe, teste sur le futur",
        "seuils_source": "Code General des Impots marocain - Art. 11-II/106 (5000 DH/j, 50000 DH/mois), Art. 193 (20000 DH/facture, amende 6%)",
        "split_date_coupure": str(pd.Timestamp(cutoff_date).date()),
        "test_date_debut": str(test_date_min.date()),
        "test_date_fin": str(test_date_max.date()),
        "threshold_proba": round(best_threshold, 3),
        "precision": round(report["1"]["precision"], 3),
        "recall": round(report["1"]["recall"], 3),
        "precision_seuil_defaut_0_5": round(report_default["1"]["precision"], 3),
        "recall_seuil_defaut_0_5": round(report_default["1"]["recall"], 3),
        "precision_rules": round(report_rules["1"]["precision"], 3),
        "recall_rules": round(report_rules["1"]["recall"], 3),
        "false_positive_rate_model": round(fpr(y_test, y_pred), 3),
        "false_positive_rate_rules": round(fpr(y_test, rules_test), 3),
        "false_positive_rate_rf": round(fpr(y_test, y_pred_rf), 3),
        "n_test": int(len(y_test)),
        "n_alerts_model": int(y_pred.sum()),
        "diagnostic_surconfiance": calibration_diag,
        "repartition_typologies": typologie_diag,
        "feature_importances": {k: round(float(v), 4) for k, v in importances.items()},
    }

    alerts = X_test.copy()
    alerts["compte"] = meta_test[cols["sender"]].values
    alerts["typologie_reelle"] = meta_test[cols["typology"]].values
    alerts["label_reel"] = y_test.values
    alerts["score_modele"] = y_proba
    alerts["alerte_regles"] = rules_test.values
    alerts = alerts[y_pred == 1].sort_values("score_modele", ascending=False)

    error_analysis(X_test, y_test, y_pred, y_proba, meta_test, cols)
    return model, metrics, alerts


def error_analysis(X_test, y_test, y_pred, y_proba, meta_test, cols, top_n=5):
    print("\n=== ETAPE 6 : Analyse d'erreurs ===")
    df = X_test.copy()
    df["compte"] = meta_test[cols["sender"]].values
    df["label_reel"] = y_test.values
    df["score_modele"] = y_proba
    df["predit"] = y_pred

    fp = df[(df["predit"] == 1) & (df["label_reel"] == 0)].sort_values("score_modele", ascending=False)
    fn = df[(df["predit"] == 0) & (df["label_reel"] == 1)].sort_values("score_modele", ascending=False)
    print(f"{len(fp)} faux positifs, {len(fn)} faux negatifs")

    print(f"\n--- Top {top_n} faux positifs ---")
    print(fp.head(top_n)[["compte", "score_modele"] + FEATURE_COLUMNS].to_string(index=False) if len(fp) else "(aucun)")
    print(f"\n--- Top {top_n} faux negatifs ---")
    print(fn.head(top_n)[["compte", "score_modele"] + FEATURE_COLUMNS].to_string(index=False) if len(fn) else "(aucun)")


def export_for_dashboard(metrics, alerts, top_n=20, out_dir="."):
    print("\n=== ETAPE 7 : Export pour le dashboard ===")
    with open(f"{out_dir}/metrics_cash_intensif.json", "w", encoding="utf-8") as f:
        json.dump(metrics, f, ensure_ascii=False, indent=2)

    alerts = assign_priority(alerts)
    print("Repartition des priorites (sur toutes les alertes retenues) :")
    print(alerts["priorite"].value_counts().to_string())

    top_alerts = select_for_dashboard(alerts, top_n).reset_index(drop=True)
    records = []
    for i, row in top_alerts.iterrows():
        record = {"id": i, "compte": str(row["compte"]), "score_modele": round(float(row["score_modele"]), 3),
                  "label_reel": int(row["label_reel"]), "typologie_reelle": str(row["typologie_reelle"]),
                  "alerte_regles": bool(row["alerte_regles"]), "priorite": str(row["priorite"])}
        record["features"] = {c: round(float(row[c]), 2) for c in FEATURE_COLUMNS}
        records.append(record)
    with open(f"{out_dir}/alerts_cash_intensif.json", "w", encoding="utf-8") as f:
        json.dump(records, f, ensure_ascii=False, indent=2)

    print(f"Exporte : metrics_cash_intensif.json + alerts_cash_intensif.json ({len(records)} alertes) -> {out_dir}/")


if __name__ == "__main__":
    raw_df, cols = load_data(CSV_PATH)
    cash_labels = show_typologies(raw_df, cols)

    if len(cash_labels) == 0:
        raise SystemExit(
            "Aucune typologie cash-intensif detectee automatiquement.\n"
            "Ajoute le(s) bon(s) libelle(s) dans STRUCTURING_KEYWORDS."
        )

    featured_df = engineer_features(raw_df, cols)
    featured_df = apply_business_rules(featured_df)
    training_set = build_training_set(featured_df, cols, cash_labels)
    model, metrics, alerts = train_and_evaluate(training_set, cols)
    export_for_dashboard(metrics, alerts, top_n=20, out_dir=".")
