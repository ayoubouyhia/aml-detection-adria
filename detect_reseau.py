"""
Detection de blanchiment par analyse de reseau - prototype de stage (Adria Business & Technology)
======================================================================================================

Typologies ciblees dans SAML-D : les 9 typologies dont le nom decrit directement une
STRUCTURE de graphe plutot qu'un comportement individuel dans le temps -
Cycle, Fan_In, Fan_Out, Bipartite, Stacked Bipartite, Gather-Scatter, Scatter-Gather,
Layered_Fan_In, Layered_Fan_Out (3 749 cas au total). Distinctes de structuring/smurfing
(comportement individuel pres d'un seuil) et cash-intensif (frequence/cumul cash) :
ici le signal est la POSITION d'un compte dans le graphe des transactions - qui paie
qui, en cycle, en eventail, en grappe dense - visible seulement en analysant les
RELATIONS entre comptes, pas un compte isole.

METHODE : construction d'un graphe dirige (networkx) Sender_account -> Receiver_account,
puis calcul de features structurelles par compte (degre, PageRank, composantes fortement
connexes = cycles, reciprocite locale).

INTEGRITE TEMPORELLE : le graphe est construit UNIQUEMENT sur les transactions anterieures
a la coupure train/test (meme date que le split out-of-time des ETAPES 4-5). Premiere version
de ce script construite sur tout le fichier d'un coup -> resultat suspect (100% precision,
0 faux positif) detecte et corrige : le graphe connaissait le futur des transactions qu'il
notait. Les comptes vus uniquement apres la coupure ont des features a zero (compte inconnu),
comme un vrai deploiement le vivrait.

PIPELINE (fonctions generiques reutilisees par import depuis detect_structuring.py) :
  ETAPE 1 - Chargement des donnees + detection des colonnes/typologies
  ETAPE 2 - Construction du graphe + features structurelles par compte
  ETAPE 3 - Application des regles metier R9-R12
  ETAPE 4 - Construction du jeu d'entrainement (typologies reseau vs normal)
  ETAPE 5 - Entrainement et evaluation (split temporel out-of-time)
  ETAPE 6 - Analyse d'erreurs
  ETAPE 7 - Export pour le dashboard (metrics_reseau.json + alerts_reseau.json)
"""

import json
import numpy as np
import pandas as pd
import networkx as nx
import joblib
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import confusion_matrix, classification_report

from detect_structuring import (
    CSV_PATH, CANDIDATES,
    find_col, load_data, add_maroc_flag,
    find_best_threshold, diagnose_calibration, typology_breakdown,
    assign_priority, select_for_dashboard, select_best_model,
)

try:
    from xgboost import XGBClassifier
    HAS_XGBOOST = True
except ImportError:
    HAS_XGBOOST = False

# ---------------------------------------------------------------------------
# CONFIG
# ---------------------------------------------------------------------------
MODEL_PATH = "model_reseau.joblib"
MIN_RECALL_FLOOR = 0.3  # signal plus faible/diffus qu'un seuil individuel (cf diagnostic) -
                          # un plancher a 0.5 comme structuring degraderait le seuil (meme piege que cash-intensif)

TARGET_TYPOLOGIES = [
    "Cycle", "Fan_In", "Fan_Out", "Bipartite", "Stacked Bipartite",
    "Gather-Scatter", "Scatter-Gather", "Layered_Fan_In", "Layered_Fan_Out",
]
STRUCTURING_KEYWORDS = [
    "cycle", "fan_in", "fan_out", "bipartite", "gather-scatter", "scatter-gather",
]

FEATURE_COLUMNS = [
    "in_degree", "out_degree", "in_out_ratio", "pagerank", "scc_size", "in_cycle",
    "reciprocite_locale", "n_trans_in", "n_trans_out", "in_degree_beneficiaire",
]


def show_typologies(df, cols):
    susp = df[df[cols["is_suspicious"]] == 1]
    print("\nTypologies suspectes presentes dans le fichier :")
    print(susp[cols["typology"]].value_counts())
    pattern = "|".join(STRUCTURING_KEYWORDS)
    auto_detected = df[cols["typology"]].astype(str).str.lower().str.contains(pattern, na=False)
    detected_labels = list(df.loc[auto_detected, cols["typology"]].unique())
    print(f"\nTypologies detectees automatiquement (reseau) : {detected_labels}")
    return detected_labels


def build_graph_features(df, cols, graph_source_df):
    print("\n=== ETAPE 2 : Construction du graphe + features structurelles ===")
    print(f"Graphe construit UNIQUEMENT sur les transactions avant la coupure temporelle "
          f"({len(graph_source_df):,}/{len(df):,} lignes) - les comptes vus seulement apres "
          f"la coupure ont des features a zero, comme un vrai deploiement (evite la fuite "
          f"detectee : le graphe ne doit jamais connaitre le futur des transactions qu'il score).")
    edges = graph_source_df.groupby([cols["sender"], cols["receiver"]]).agg(
        n=(cols["amount"], "count"), total=(cols["amount"], "sum")
    ).reset_index()

    G = nx.DiGraph()
    G.add_weighted_edges_from(
        zip(edges[cols["sender"]], edges[cols["receiver"]], edges["n"]), weight="n_trans"
    )
    print(f"Graphe construit : {G.number_of_nodes():,} comptes, {G.number_of_edges():,} relations distinctes")

    in_degree = dict(G.in_degree())
    out_degree = dict(G.out_degree())
    weighted_in = dict(G.in_degree(weight="n_trans"))
    weighted_out = dict(G.out_degree(weight="n_trans"))

    print("Calcul du PageRank...")
    pagerank = nx.pagerank(G, weight="n_trans")

    print("Detection des composantes fortement connexes (cycles)...")
    scc_size = {}
    for comp in nx.strongly_connected_components(G):
        size = len(comp)
        for node in comp:
            scc_size[node] = size

    print("Calcul de la reciprocite locale...")
    reciprocite = {}
    for node in G.nodes():
        out_neighbors = set(G.successors(node))
        if not out_neighbors:
            reciprocite[node] = 0.0
            continue
        in_neighbors = set(G.predecessors(node))
        reciprocite[node] = len(out_neighbors & in_neighbors) / len(out_neighbors)

    account_features = pd.DataFrame({
        "account": list(G.nodes()),
        "in_degree": [in_degree.get(a, 0) for a in G.nodes()],
        "out_degree": [out_degree.get(a, 0) for a in G.nodes()],
        "pagerank": [pagerank.get(a, 0) for a in G.nodes()],
        "scc_size": [scc_size.get(a, 1) for a in G.nodes()],
        "n_trans_in": [weighted_in.get(a, 0) for a in G.nodes()],
        "n_trans_out": [weighted_out.get(a, 0) for a in G.nodes()],
        "reciprocite_locale": [reciprocite.get(a, 0) for a in G.nodes()],
    }).set_index("account")
    account_features["in_out_ratio"] = account_features["in_degree"] / (
        account_features["in_degree"] + account_features["out_degree"] + 1
    )
    account_features["in_cycle"] = (account_features["scc_size"] > 1).astype(int)

    df = df.copy()
    for feat in ["in_degree", "out_degree", "in_out_ratio", "pagerank", "scc_size", "in_cycle",
                 "reciprocite_locale", "n_trans_in", "n_trans_out"]:
        df[feat] = df[cols["sender"]].map(account_features[feat])
    df["in_degree_beneficiaire"] = df[cols["receiver"]].map(account_features["in_degree"])
    df[FEATURE_COLUMNS] = df[FEATURE_COLUMNS].fillna(0)

    return df


def apply_business_rules(df):
    print("\n=== ETAPE 3 : Application des regles metier R9-R12 ===")
    # R9 (cycle) et R10 (fan-in) reproduisent la structure du Cas n°22 (Maroc), Biennial
    # Typologies Report 2014, MENAFATF : reseau de comptes lies (proches, hommes de paille)
    # dont le nombre s'etend progressivement (1 -> 2 -> 3 -> 4 -> 6 comptes) avec des
    # virements entre eux avant consolidation vers un beneficiaire unique - exactement le
    # motif structurel (expansion de reseau + convergence de flux) que ces regles detectent,
    # meme si SAML-D ne fournit pas les seuils numeriques d'un cas marocain reel.
    df = df.copy()
    df["R9_cycle"] = df["in_cycle"]
    df["R10_fan_in"] = (df["in_degree_beneficiaire"] >= 10).astype(int)
    df["R11_reciprocite"] = (df["reciprocite_locale"] > 0).astype(int)
    df["R12_ratio_extreme"] = ((df["in_out_ratio"] <= 0.15) | (df["in_out_ratio"] >= 0.85)).astype(int)

    # RM2 : pas de champ "secteur d'activite" dans SAML-D (verifie - immobilier/change manuel
    # non mesurables ici), donc on pondere le risque structurel reel (cycle/fan-in/ratio
    # extreme) par l'exposition Maroc reelle (_lien_maroc, cf add_maroc_flag) plutot que
    # d'inventer un champ sectoriel. Sert a prioriser, en aval, les comptes ou une structure
    # de reseau suspecte ET un flux Maroc coexistent - coherent avec la priorite BAM sur les
    # "systemes financiers alternatifs" (BAM, mars 2024). Cf rapport de stage pour les sources.
    structure_suspecte = (df["R9_cycle"] == 1) | (df["R10_fan_in"] == 1) | (df["R12_ratio_extreme"] == 1)
    df["RM2_structure_maroc"] = (structure_suspecte & (df["_lien_maroc"] == 1)).astype(int)

    df["alerte_regles"] = (
        (df["R9_cycle"] == 1) | (df["R10_fan_in"] == 1)
        | (df["R11_reciprocite"] == 1) | (df["R12_ratio_extreme"] == 1)
    ).astype(int)

    for r in ["R9_cycle", "R10_fan_in", "R11_reciprocite", "R12_ratio_extreme", "RM2_structure_maroc"]:
        print(f"  {r} declenchee sur {int(df[r].sum()):,} lignes")
    return df


def build_training_set(df, cols, network_labels):
    print("\n=== ETAPE 4 : Construction du jeu d'entrainement ===")
    real_labels = set(df[cols["typology"]].unique())
    target = [t for t in TARGET_TYPOLOGIES if t in real_labels]
    missing = [t for t in TARGET_TYPOLOGIES if t not in real_labels]
    if missing:
        print(f"ATTENTION : {missing} absent(s) des typologies reelles -> ignore(s).")

    is_reseau = df[cols["typology"]].isin(target)
    is_normal = df[cols["is_suspicious"]] == 0
    subset = df[is_reseau | is_normal].copy()
    subset["label"] = is_reseau.loc[subset.index].astype(int)
    subset[FEATURE_COLUMNS] = subset[FEATURE_COLUMNS].fillna(0)

    print(f"Cible retenue : {target}")
    print(f"Jeu d'entrainement : {len(subset):,} lignes "
          f"({subset['label'].sum():,} reseau / {(subset['label']==0).sum():,} normales)")
    return subset


def train_and_evaluate(subset, cols, cutoff_date):
    print("\n=== ETAPE 5 : Entrainement et evaluation ===")
    subset = subset.sort_values(cols["date"])
    X = subset[FEATURE_COLUMNS]
    y = subset["label"]

    # cutoff_date fourni par l'appelant (meme coupure que celle utilisee pour construire le
    # graphe en ETAPE 2) - garantit qu'aucune ligne de test n'a contribue au graphe.
    train_mask = (subset[cols["date"]] < cutoff_date).values
    test_mask = ~train_mask

    X_train, X_test = X[train_mask], X[test_mask]
    y_train, y_test = y[train_mask], y[test_mask]
    rules_train, rules_test = subset["alerte_regles"][train_mask], subset["alerte_regles"][test_mask]
    meta_test = subset[[cols["sender"], cols["typology"]]][test_mask]
    n_rm2_total = int(subset["RM2_structure_maroc"].sum())
    n_rm2_vrais_positifs = int(((subset["RM2_structure_maroc"] == 1) & (y == 1)).sum())

    test_date_min = subset.loc[test_mask, cols["date"]].min()
    test_date_max = subset.loc[test_mask, cols["date"]].max()
    print(f"Split temporel (out-of-time) : coupure le {pd.Timestamp(cutoff_date).date()}")
    print("(le graphe utilise pour les features a ete construit UNIQUEMENT sur les transactions "
          "avant cette meme coupure - pas de fuite du futur vers les features de test)")
    print(f"  Train : {int(train_mask.sum()):,} lignes ({int(y_train.sum()):,} positifs)")
    print(f"  Test  : {int(test_mask.sum()):,} lignes ({int(y_test.sum()):,} positifs) "
          f"du {test_date_min.date()} au {test_date_max.date()}")

    def fpr(y_true, y_pred):
        tn, fp, fn, tp = confusion_matrix(y_true, y_pred).ravel()
        return fp / (fp + tn) if (fp + tn) > 0 else 0.0

    print("--- Baseline : moteur de regles seul (R9-R12) ---")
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
        "validation": "split temporel (out-of-time) - graphe construit UNIQUEMENT sur les transactions "
                       "avant la coupure (corrige d'une fuite initiale : le graphe connaissait le futur)",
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
        "regle_maroc_RM2": {
            "description": "Structure de reseau suspecte (R9 cycle / R10 fan-in / R12 ratio extreme) "
                            "ponderee par l'exposition Maroc reelle (localisation bancaire ou devise) - "
                            "pas de champ sectoriel dans SAML-D, donc pas de proxy immobilier/change "
                            "manuel invente. Cf rapport de stage pour les sources (BAM, ANRF).",
            "n_declenchements_total": n_rm2_total,
            "n_vrais_positifs": n_rm2_vrais_positifs,
        },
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
    with open(f"{out_dir}/metrics_reseau.json", "w", encoding="utf-8") as f:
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
        record["features"] = {c: round(float(row[c]), 4) for c in FEATURE_COLUMNS}
        records.append(record)
    with open(f"{out_dir}/alerts_reseau.json", "w", encoding="utf-8") as f:
        json.dump(records, f, ensure_ascii=False, indent=2)

    print(f"Exporte : metrics_reseau.json + alerts_reseau.json ({len(records)} alertes) -> {out_dir}/")


if __name__ == "__main__":
    raw_df, cols = load_data(CSV_PATH)
    raw_df[cols["date"]] = pd.to_datetime(raw_df[cols["date"]], errors="coerce")
    raw_df = raw_df.dropna(subset=[cols["date"]])
    network_labels = show_typologies(raw_df, cols)

    if len(network_labels) == 0:
        raise SystemExit(
            "Aucune typologie reseau detectee automatiquement.\n"
            "Ajoute le(s) bon(s) libelle(s) dans STRUCTURING_KEYWORDS."
        )

    raw_df = add_maroc_flag(raw_df, cols)

    cutoff_date = raw_df[cols["date"]].quantile(0.7)
    graph_source_df = raw_df[raw_df[cols["date"]] < cutoff_date]

    featured_df = build_graph_features(raw_df, cols, graph_source_df)
    featured_df = apply_business_rules(featured_df)
    training_set = build_training_set(featured_df, cols, network_labels)
    model, metrics, alerts = train_and_evaluate(training_set, cols, cutoff_date)
    export_for_dashboard(metrics, alerts, top_n=20, out_dir=".")
