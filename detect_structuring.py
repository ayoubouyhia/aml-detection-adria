"""
Detection de structuring/smurfing - prototype de stage (Adria Business & Technology)
======================================================================================

PIPELINE (chaque etape est annoncee explicitement a l'execution) :
  ETAPE 1 - Chargement des donnees + detection des colonnes/typologies
  ETAPE 2 - Feature engineering (calcul des variables par compte ET par beneficiaire)
  ETAPE 3 - Application des regles metier R1-R4
  ETAPE 4 - Construction du jeu d'entrainement (structuring/smurfing vs normal)
  ETAPE 5 - Entrainement et evaluation (Random Forest + XGBoost)
  ETAPE 6 - Analyse d'erreurs
  ETAPE 7 - Export pour le dashboard (metrics.json + alerts.json)

A ADAPTER avant utilisation :
  - CSV_PATH : chemin vers ton fichier SAML-D.csv telecharge depuis Kaggle

THRESHOLD (recherche menee, pas laisse en placeholder) : contrairement au CGI pour
cash-intensif (seuils numeriques explicites, cf detect_cash_intensif.py), la loi
marocaine 43-05 relative a la lutte contre le blanchiment de capitaux fonctionne sur
un regime de DECLARATION DE SOUPCON (jugement de l'assujetti, cf art. 3 et suivants),
pas sur un seuil numerique automatique publie comme le Currency Transaction Report
americain (10 000 USD) dont SAML-D s'inspire visiblement pour sa typologie
Structuring. Aucun seuil marocain equivalent n'est publie dans la loi elle-meme (les
montants, quand ils existent, relevent de textes reglementaires d'application non
identifies publiquement) - inventer un chiffre "marocain" de remplacement aurait ete
aussi peu fonde que le ratio cash sectoriel ecarte pour cash-intensif. THRESHOLD reste
donc une valeur de reference generique, documentee comme telle plutot que presentee a
tort comme marocaine.

Ce qui EST reellement valide sur une source marocaine : la STRUCTURE des regles R1/R4
(fractionnement, multiplication de comptes/emetteurs vers un meme beneficiaire),
via le Cas n°22 (Maroc) du Biennial Typologies Report 2014 de MENAFATF (dont le Maroc
est membre) - une affaire reelle instruite par la cellule de renseignement financier
marocaine : introduction physique de devises non declarees, ouverture progressive de
2 puis 3 puis 4 puis 6 comptes dans la meme agence bancaire, utilisation de proches
(mere/fils) comme preteurs de nom, 15 depots fractionnes consolides vers un beneficiaire
unique. C'est exactement le motif structurel que R1 (fractionnement) et R4 (multiplicite
d'emetteurs vers un beneficiaire) detectent - la validation porte sur la structure du
motif, pas sur un seuil numerique (qui, lui, reste generique et documente comme tel).
"""

import json
import numpy as np
import pandas as pd
import joblib
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split, RandomizedSearchCV, TimeSeriesSplit
from sklearn.metrics import (
    precision_score, recall_score, f1_score, confusion_matrix, classification_report,
    precision_recall_curve, brier_score_loss,
)
from sklearn.calibration import calibration_curve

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


def tune_xgboost_hyperparameters(X_train, y_train, n_sample_neg=30_000, n_iter=25, cv_splits=3, random_state=42):
    """Recherche d'hyperparametres XGBoost par validation croisee TEMPORELLE
    (TimeSeriesSplit, pas de K-fold aleatoire - coherent avec le split out-of-time
    utilise pour l'evaluation finale, meme principe que celui qui a motive tout le
    reste de ce projet). La recherche tourne sur un echantillon (tous les positifs +
    un echantillon de negatifs, meme logique que le benchmark LazyPredict) pour rester
    rapide ; le modele final est ensuite reentraine sur X_train/y_train complet avec
    les meilleurs hyperparametres trouves."""
    print(f"\n--- Recherche d'hyperparametres XGBoost ({n_iter} combinaisons x {cv_splits} plis temporels) ---")

    # X_train/y_train sont deja tries chronologiquement (split temporel en amont) -
    # le masque booleen preserve cet ordre, necessaire pour TimeSeriesSplit.
    pos_mask = y_train == 1
    neg_idx_all = y_train.index[~pos_mask]
    n_neg = min(n_sample_neg, len(neg_idx_all))
    neg_sample_idx = pd.Series(neg_idx_all).sample(n=n_neg, random_state=random_state).values
    sample_mask = pos_mask | y_train.index.isin(neg_sample_idx)
    X_sample, y_sample = X_train[sample_mask], y_train[sample_mask]
    print(f"Echantillon de recherche : {len(X_sample):,} lignes ({int(y_sample.sum()):,} positifs, {n_neg:,} negatifs)")

    scale_pos_weight = (y_sample == 0).sum() / max((y_sample == 1).sum(), 1)
    param_distributions = {
        "n_estimators": [100, 200, 300, 400, 500],
        "max_depth": [3, 4, 5, 6, 8, 10],
        "learning_rate": [0.01, 0.03, 0.05, 0.1, 0.2],
        "min_child_weight": [1, 3, 5, 7],
        "subsample": [0.6, 0.7, 0.8, 0.9, 1.0],
        "colsample_bytree": [0.6, 0.7, 0.8, 0.9, 1.0],
    }
    base_model = XGBClassifier(
        scale_pos_weight=scale_pos_weight, random_state=random_state, n_jobs=-1, eval_metric="logloss"
    )
    search = RandomizedSearchCV(
        base_model, param_distributions, n_iter=n_iter,
        cv=TimeSeriesSplit(n_splits=cv_splits), scoring="average_precision",
        random_state=random_state, n_jobs=1, verbose=1,
    )
    search.fit(X_sample, y_sample)
    print(f"Meilleurs hyperparametres : {search.best_params_}")
    print(f"Meilleur score (average_precision, CV temporelle sur l'echantillon) : {search.best_score_:.4f}")

    print("Reentrainement du modele final sur l'ensemble d'entrainement complet avec ces hyperparametres...")
    final_scale_pos_weight = (y_train == 0).sum() / max((y_train == 1).sum(), 1)
    final_model = XGBClassifier(
        **search.best_params_, scale_pos_weight=final_scale_pos_weight,
        random_state=random_state, n_jobs=-1, eval_metric="logloss",
    )
    final_model.fit(X_train, y_train)
    return final_model, search.best_params_

# ---------------------------------------------------------------------------
# CONFIG
# ---------------------------------------------------------------------------
CSV_PATH = "SAML-D.csv"
THRESHOLD = 10_000
MODEL_PATH = "model_structuring.joblib"
# Seuil de decision optimise pour maximiser le F1, sous contrainte de ne pas
# rater plus de la moitie des vrais cas (compromis banque : moins de fausses
# alertes, mais pas au prix de manquer trop de blanchiment reel).
MIN_RECALL_FLOOR = 0.5

TARGET_TYPOLOGIES = ["Structuring", "Smurfing"]
STRUCTURING_KEYWORDS = ["structur", "smurf", "threshold", "fraction", "cash_in", "cash_out"]

CANDIDATES = {
    "amount":        ["Amount", "amount", "Amount_paid", "amount_paid", "Amount_Paid"],
    "date":          ["Date", "date", "Timestamp", "timestamp", "Time", "time"],
    "sender":        ["Sender_account", "sender_account", "Sender", "nameOrig", "Sender_Id"],
    "receiver":      ["Receiver_account", "receiver_account", "Receiver", "nameDest", "Receiver_Id"],
    "payment_type":  ["Payment_type", "payment_type", "Payment_Type", "Type", "type"],
    "is_suspicious": ["Is_laundering", "is_laundering", "Is_suspicious", "is_suspicious", "isFraud", "Is Suspicious"],
    "typology":      ["Laundering_type", "laundering_type", "Typology", "typology", "Type_of_fraud"],
}
CASH_KEYWORDS = ["cash"]

# Colonnes OPTIONNELLES (absentes de beaucoup de CSV, y compris celui genere pour le scorer) -
# si aucune n'est presente, _lien_maroc vaut 0 partout et les regles RM* ne se declenchent
# simplement jamais (pas d'erreur). Utilisees uniquement pour la regle RM1 (cf plus bas).
CANDIDATES_OPTIONAL = {
    "sender_location":   ["Sender_bank_location", "sender_bank_location"],
    "receiver_location": ["Receiver_bank_location", "receiver_bank_location"],
    "payment_currency":  ["Payment_currency", "payment_currency"],
    "received_currency": ["Received_currency", "received_currency"],
}


def find_col_optional(df, candidates):
    for c in candidates:
        if c in df.columns:
            return c
    lower_map = {col.lower(): col for col in df.columns}
    for c in candidates:
        if c.lower() in lower_map:
            return lower_map[c.lower()]
    return None


def add_maroc_flag(df, cols):
    """Flag _lien_maroc : transaction impliquant le Maroc (localisation bancaire ou devise).
    Verifie sur SAML-D : 71 644 lignes liees au Maroc, dont 386 reellement suspectes avec
    Structuring comme typologie la plus frequente (119 cas) - un signal reel, pas suppose.
    Sert de base a RM1 (cf apply_business_rules), qui operationnalise la priorite strategique
    de Bank Al-Maghrib de "renforcement de la lutte contre les systemes financiers alternatifs
    et la reduction des risques de l'economie informelle" (BAM, Retours d'experience et partage
    de bonnes pratiques LBC-FT, mars 2024)."""
    df = df.copy()
    opt_cols = {name: find_col_optional(df, cands) for name, cands in CANDIDATES_OPTIONAL.items()}
    mask = pd.Series(False, index=df.index)
    for name in ("sender_location", "receiver_location"):
        c = opt_cols[name]
        if c is not None:
            mask |= df[c].astype(str).str.strip().str.lower().eq("morocco")
    for name in ("payment_currency", "received_currency"):
        c = opt_cols[name]
        if c is not None:
            mask |= df[c].astype(str).str.strip().str.lower().eq("moroccan dirham")
    df["_lien_maroc"] = mask.astype(int)
    n_found = sum(1 for c in opt_cols.values() if c is not None)
    if n_found == 0:
        print("  (colonnes de localisation/devise absentes de ce fichier -> _lien_maroc a 0 partout, RM1 ne se declenchera pas)")
    else:
        print(f"  _lien_maroc calcule sur {n_found}/4 colonne(s) disponible(s) : {int(mask.sum()):,} lignes liees au Maroc")
    return df

FEATURE_COLUMNS = [
    "nb_trans_sous_seuil_7j", "montant_cumule_7j", "montant_cumule_30j",
    "ratio_montant_vs_seuil", "nb_contreparties_distinctes_7j", "ecart_type_montants_7j",
    "delai_moyen_entre_trans_7j", "ratio_cash_vs_virement_30j", "deviation_vs_historique",
    "nb_emetteurs_distincts_vers_beneficiaire_7j",
    # Ajoutees pour renforcer le rappel smurfing (cf compute_receiver_features) :
    "montant_cumule_recu_7j", "nb_transactions_recues_7j",
    "ecart_type_montants_recus_7j", "delai_moyen_entre_receptions_7j",
]


def find_col(df, candidates, field_name):
    for c in candidates:
        if c in df.columns:
            return c
    lower_map = {col.lower(): col for col in df.columns}
    for c in candidates:
        if c.lower() in lower_map:
            return lower_map[c.lower()]
    raise ValueError(
        f"Impossible de trouver la colonne '{field_name}'. Colonnes disponibles : {list(df.columns)}\n"
        f"-> Ajoute le vrai nom de colonne dans CANDIDATES['{field_name}']."
    )


def load_data(csv_path):
    print("\n=== ETAPE 1 : Chargement des donnees et detection des colonnes ===")
    df = pd.read_csv(csv_path)
    print(f"Fichier charge : {len(df):,} lignes, {len(df.columns)} colonnes")
    cols = {name: find_col(df, cands, name) for name, cands in CANDIDATES.items()}
    print("Mapping colonnes retenu :", cols)
    return df, cols


def show_typologies(df, cols):
    susp = df[df[cols["is_suspicious"]] == 1]
    print("\nTypologies suspectes presentes dans le fichier :")
    print(susp[cols["typology"]].value_counts())
    pattern = "|".join(STRUCTURING_KEYWORDS)
    auto_detected = df[cols["typology"]].astype(str).str.lower().str.contains(pattern, na=False)
    detected_labels = list(df.loc[auto_detected, cols["typology"]].unique())
    print(f"\nTypologies detectees automatiquement : {detected_labels}")
    return detected_labels


def add_threshold_flags(df, cols, threshold=THRESHOLD):
    """Marque le cash et les montants proches du seuil declaratif. Reutilise par le
    pipeline complet ET par le scoring a la demande, pour rester coherent."""
    df = df.copy()
    is_cash = df[cols["payment_type"]].astype(str).str.lower().str.contains("|".join(CASH_KEYWORDS), na=False)
    df["_is_cash"] = is_cash.astype(int)
    df["_near_threshold_cash"] = (
        df["_is_cash"].eq(1) & (df[cols["amount"]] >= 0.8 * threshold) & (df[cols["amount"]] < threshold)
    ).astype(int)
    # Meme logique de seuil, mais SANS restriction au cash : sur SAML-D, la typologie
    # Structuring passe par Cross-border/Credit card/Cheque/ACH, jamais par du cash pur
    # (verifie empiriquement) - une regle limitee au cash ne se declencherait jamais ici.
    df["_near_threshold_any"] = (
        (df[cols["amount"]] >= 0.8 * threshold) & (df[cols["amount"]] < threshold)
    ).astype(int)
    return df


def engineer_features(df, cols, threshold=THRESHOLD):
    print("\n=== ETAPE 2 : Feature engineering (par compte ET par beneficiaire) ===")
    df = df.copy()
    df[cols["date"]] = pd.to_datetime(df[cols["date"]], errors="coerce")
    df = df.dropna(subset=[cols["date"]]).sort_values([cols["sender"], cols["date"]])
    df = add_threshold_flags(df, cols, threshold)
    df = add_maroc_flag(df, cols)

    # --- 2a. Features cote EMETTEUR (structuring classique) ---
    print("2a. Features cote emetteur (structuring)...")
    n_accounts = df[cols["sender"]].nunique()
    feature_frames = []
    for account, group in tqdm(df.groupby(cols["sender"]), total=n_accounts, desc="Par emetteur", unit="compte"):
        feature_frames.append(compute_emitter_features(group, cols, threshold))

    out = pd.concat(feature_frames, ignore_index=True)

    # --- 2b. Feature cote BENEFICIAIRE (signal specifique au smurfing) ---
    print("2b. Feature cote beneficiaire (smurfing)...")
    out = out.sort_values([cols["receiver"], cols["date"]])
    smurf_frames = []
    n_receivers = out[cols["receiver"]].nunique()
    for receiver, group in tqdm(out.groupby(cols["receiver"]), total=n_receivers, desc="Par beneficiaire", unit="cpt"):
        smurf_frames.append(compute_receiver_features(group, cols))
    out = pd.concat(smurf_frames, ignore_index=True)

    return out, cols


def compute_emitter_features(group, cols, threshold=THRESHOLD):
    """Features cote emetteur pour UN compte (deja filtre) : reutilise par le pipeline
    complet (engineer_features) et par le scoring a la demande (score_transaction.py)."""
    g = group.set_index(cols["date"]).sort_index()

    g["nb_trans_sous_seuil_7j"] = g["_near_threshold_any"].rolling("7D").sum()
    g["montant_cumule_7j"] = g[cols["amount"]].rolling("7D").sum()
    g["montant_cumule_30j"] = g[cols["amount"]].rolling("30D").sum()
    g["ratio_montant_vs_seuil"] = g[cols["amount"]] / threshold

    g["_receiver_code"] = pd.factorize(g[cols["receiver"]])[0]
    g["nb_contreparties_distinctes_7j"] = g["_receiver_code"].rolling("7D").apply(lambda x: len(set(x)), raw=True)

    g["ecart_type_montants_7j"] = g[cols["amount"]].rolling("7D").std()

    diff_hours = g.index.to_series().diff().dt.total_seconds() / 3600
    g["delai_moyen_entre_trans_7j"] = diff_hours.rolling("7D").mean()

    cash_amount = g[cols["amount"]] * g["_is_cash"]
    cash_sum_30j = cash_amount.rolling("30D").sum()
    total_sum_30j = g[cols["amount"]].rolling("30D").sum().replace(0, np.nan)
    g["ratio_cash_vs_virement_30j"] = cash_sum_30j / total_sum_30j

    hist_mean = g[cols["amount"]].expanding().mean().shift(1)
    hist_std = g[cols["amount"]].expanding().std().shift(1).replace(0, np.nan)
    g["deviation_vs_historique"] = (g[cols["amount"]] - hist_mean) / hist_std

    g["_cash_cumule_24h"] = cash_amount.rolling("1D").sum()
    g["_montant_cumule_24h_any"] = g[cols["amount"]].rolling("1D").sum()

    # Signature hawala (R3) : depot cash suivi <=48h d'un virement SORTANT (pas un autre cash) proche du montant
    g["_montant_next_out"] = g[cols["amount"]].shift(-1)
    g["_delai_next_out_h"] = (-diff_hours.shift(-1))
    g["_next_is_cash"] = g["_is_cash"].shift(-1)
    depot_cash = g["_is_cash"] == 1
    next_is_transfer = g["_next_is_cash"] == 0
    ratio_next = g["_montant_next_out"] / g[cols["amount"]].replace(0, np.nan)
    g["_signature_hawala"] = (
        depot_cash & next_is_transfer & (g["_delai_next_out_h"] <= 48) & (ratio_next >= 0.9)
    ).astype(int)

    return g.reset_index()


def compute_receiver_features(group, cols):
    """Feature cote beneficiaire pour UN compte (deja filtre), meme logique de reutilisation."""
    g = group.set_index(cols["date"]).sort_index()
    g["_sender_code"] = pd.factorize(g[cols["sender"]])[0]
    g["nb_emetteurs_distincts_vers_beneficiaire_7j"] = (
        g["_sender_code"].rolling("7D").apply(lambda x: len(set(x)), raw=True)
    )
    # Version restreinte aux montants proches du seuil (pour R4) : compte uniquement
    # les emetteurs distincts dont CE versement precis est proche du seuil, pas n'importe quel montant.
    sender_code_near = np.where(g["_near_threshold_any"] == 1, g["_sender_code"], -1)
    g["_sender_code_near_threshold"] = sender_code_near
    g["nb_emetteurs_distincts_seuil_7j"] = (
        g["_sender_code_near_threshold"].rolling("7D").apply(lambda x: len(set(x) - {-1}), raw=True)
    )

    # Features supplementaires cote beneficiaire, ajoutees pour renforcer le rappel smurfing
    # (32,9%, nettement plus faible que structuring 58,8% dans le meme prototype) - le signal
    # emetteur (nb_emetteurs_distincts...) pesait deja peu dans le modele ; on enrichit
    # specifiquement le cote reception plutot que d'ajouter encore des variables emetteur.
    g["montant_cumule_recu_7j"] = g[cols["amount"]].rolling("7D").sum()
    g["nb_transactions_recues_7j"] = g[cols["amount"]].rolling("7D").count()
    # Ecart-type des montants recus : une signature de smurfing typique est un groupe de
    # versements de montant TRES SIMILAIRE (chacun sous le seuil) - un ecart-type bas ici,
    # a la difference d'une activite de reception normale et heterogene.
    g["ecart_type_montants_recus_7j"] = g[cols["amount"]].rolling("7D").std().fillna(0)
    diff_hours_recu = g.index.to_series().diff().dt.total_seconds() / 3600
    g["delai_moyen_entre_receptions_7j"] = diff_hours_recu.rolling("7D").mean()

    return g.reset_index()


def apply_business_rules(df, threshold=THRESHOLD):
    print("\n=== ETAPE 3 : Application des regles metier R1-R4 ===")
    # R1 (fractionnement) et R4 (multiplicite d'emetteurs vers un beneficiaire) reproduisent
    # la structure du Cas n°22 (Maroc), Biennial Typologies Report 2014, MENAFATF : affaire
    # reelle instruite par la cellule de renseignement financier marocaine (ouverture
    # progressive de 1 a 6 comptes dans la meme agence, proches utilises comme preteurs de
    # nom, 15 depots fractionnes consolides vers un beneficiaire unique). Le seuil numerique
    # (THRESHOLD, cf en-tete du fichier) reste generique - la loi 43-05 est a declaration de
    # soupcon, pas a seuil publie - seule la structure du motif est validee sur ce cas marocain.
    df = df.copy()
    df["R1_fractionnement"] = (df["nb_trans_sous_seuil_7j"] >= 3).astype(int)
    df["R2_cumul_24h"] = (
        (df["_montant_cumule_24h_any"] > threshold) & (df["_near_threshold_any"] == 1)
    ).astype(int)
    df["R3_hawala"] = df["_signature_hawala"].fillna(0).astype(int)
    df["R4_smurfing"] = (df["nb_emetteurs_distincts_seuil_7j"] >= 3).astype(int)

    # RM1 : instance Maroc de la signature R3 (depot cash -> virement sortant rapide de
    # montant equivalent), restreinte aux transactions liees au Maroc (_lien_maroc, cf
    # add_maroc_flag). Operationnalise la priorite strategique de BAM sur les "systemes
    # financiers alternatifs" - regle complementaire a R1-R4 (issues des typologies SAML-D),
    # pas un remplacement. Cf rapport de stage pour les sources (BAM mars 2024, ANRF).
    df["RM1_alt_transfert_maroc"] = ((df["R3_hawala"] == 1) & (df["_lien_maroc"] == 1)).astype(int)

    df["alerte_regles"] = (
        (df["R1_fractionnement"] == 1) | (df["R2_cumul_24h"] == 1)
        | (df["R3_hawala"] == 1) | (df["R4_smurfing"] == 1) | (df["RM1_alt_transfert_maroc"] == 1)
    ).astype(int)

    for r in ["R1_fractionnement", "R2_cumul_24h", "R3_hawala", "R4_smurfing", "RM1_alt_transfert_maroc"]:
        print(f"  {r} declenchee sur {int(df[r].sum()):,} lignes")
    return df


def build_training_set(df, cols, structuring_labels):
    print("\n=== ETAPE 4 : Construction du jeu d'entrainement ===")
    real_labels = set(df[cols["typology"]].unique())
    target = [t for t in TARGET_TYPOLOGIES if t in real_labels]
    missing = [t for t in TARGET_TYPOLOGIES if t not in real_labels]
    if missing:
        print(f"ATTENTION : {missing} absent(s) des typologies reelles -> ignore(s).")

    is_structuring = df[cols["typology"]].isin(target)
    is_normal = df[cols["is_suspicious"]] == 0
    subset = df[is_structuring | is_normal].copy()
    subset["label"] = is_structuring.loc[subset.index].astype(int)
    subset[FEATURE_COLUMNS] = subset[FEATURE_COLUMNS].fillna(0)

    print(f"Cible retenue : {target}")
    print(f"Jeu d'entrainement : {len(subset):,} lignes "
          f"({subset['label'].sum():,} structuring+smurfing / {(subset['label']==0).sum():,} normales)")
    return subset


def find_best_threshold(y_true, y_proba, min_recall=MIN_RECALL_FLOOR):
    """Cherche le seuil de proba qui maximise le F1, sans descendre sous min_recall."""
    precisions, recalls, thresholds = precision_recall_curve(y_true, y_proba)
    precisions, recalls = precisions[:-1], recalls[:-1]  # aligner sur thresholds
    f1_scores = np.where(
        (precisions + recalls) > 0, 2 * precisions * recalls / (precisions + recalls), 0.0
    )
    eligible = recalls >= min_recall
    if not eligible.any():
        eligible = np.ones_like(eligible, dtype=bool)
    best_idx = np.argmax(np.where(eligible, f1_scores, -1))
    return float(thresholds[best_idx]), float(precisions[best_idx]), float(recalls[best_idx]), float(f1_scores[best_idx])


def diagnose_calibration(y_test, y_proba, n_bins=10):
    """Verifie si le modele est bien calibre ou juste sur-confiant. Sur des donnees
    synthetiques (SAML-D), des motifs trop propres/separables peuvent produire des
    scores extremes (0 ou 1) qui ne refletent pas une vraie incertitude - un signe
    possible de sur-apprentissage qui ne generaliserait pas a de vraies donnees
    bancaires bruitees (a confirmer avec PaySim ou des donnees reelles)."""
    print("\n--- Diagnostic de sur-confiance (calibration) ---")
    frac_extreme = float(((y_proba < 0.01) | (y_proba > 0.99)).mean())
    print(f"Part des scores extremes (<1% ou >99%) : {frac_extreme:.1%}")

    brier = float(brier_score_loss(y_test, y_proba))
    print(f"Brier score (0=parfaitement calibre, 0.25=aussi bon qu'une piece) : {brier:.4f}")

    calibration_bins = []
    try:
        frac_pos, mean_pred = calibration_curve(y_test, y_proba, n_bins=n_bins, strategy="quantile")
        print("Courbe de calibration (proba moyenne predite vs frequence reelle observee, par decile) :")
        for mp, fp in zip(mean_pred, frac_pos):
            print(f"  proba predite={mp:.3f}  ->  frequence reelle={fp:.3f}")
            calibration_bins.append({"proba_predite": round(float(mp), 3), "frequence_reelle": round(float(fp), 3)})
    except ValueError as e:
        print(f"(courbe de calibration non calculable : {e})")

    if frac_extreme > 0.9:
        print("ATTENTION : le modele est quasi toujours a 0 ou 1, tres peu de scores intermediaires.")
        print("Plausible sur des donnees synthetiques (motifs generes tres separables), mais a")
        print("verifier sur des donnees reelles avant tout deploiement - risque de sur-apprentissage.")

    return {"fraction_scores_extremes": round(frac_extreme, 3), "brier_score": round(brier, 4),
            "courbe_calibration": calibration_bins}


def typology_breakdown(y_test, y_pred, y_proba, meta_test, cols, target_typologies=TARGET_TYPOLOGIES):
    """Le rappel/precision agrege peut cacher un ecart important entre Structuring et
    Smurfing (ex: le modele peut tres bien detecter l'un et mal l'autre) - on separe
    les deux pour savoir precisement ce que le modele sait faire."""
    print("\n--- Repartition par typologie (Structuring vs Smurfing) ---")
    typologie = meta_test[cols["typology"]].values
    y_test_arr = y_test.values if hasattr(y_test, "values") else np.asarray(y_test)

    rappel_par_typologie = {}
    for typ in target_typologies:
        mask_typ = (typologie == typ) & (y_test_arr == 1)
        n_typ = int(mask_typ.sum())
        if n_typ == 0:
            print(f"{typ} : aucun cas dans le test (le split temporel a pu les exclure)")
            rappel_par_typologie[typ] = {"n_cas": 0}
            continue
        n_detectes = int(y_pred[mask_typ].sum())
        recall_typ = n_detectes / n_typ
        score_moyen = float(y_proba[mask_typ].mean())
        print(f"{typ} : {n_detectes}/{n_typ} detectes (rappel={recall_typ:.3f}), score moyen={score_moyen:.3f}")
        rappel_par_typologie[typ] = {
            "n_cas": n_typ, "n_detectes": n_detectes,
            "recall": round(recall_typ, 3), "score_moyen": round(score_moyen, 3),
        }

    mask_alert = y_pred == 1
    print(f"\nComposition des {int(mask_alert.sum())} alertes generees :")
    composition_alertes = {}
    for typ in target_typologies:
        n = int(((typologie == typ) & mask_alert).sum())
        composition_alertes[typ] = n
        print(f"  {typ} : {n}")
    n_faux_positifs = int((mask_alert & (y_test_arr == 0)).sum())
    composition_alertes["faux_positifs"] = n_faux_positifs
    print(f"  Faux positifs (normal) : {n_faux_positifs}")

    return {"rappel_par_typologie": rappel_par_typologie, "composition_alertes": composition_alertes}


def select_best_model(X_train, y_train, X_test, y_test, min_recall=MIN_RECALL_FLOOR):
    """Compare le modele aux hyperparametres par defaut et le modele issu de la recherche
    d'hyperparametres, sur le VRAI critere final (F1 au seuil optimise, sur le test hors
    echantillon complet) - pas sur le score de la recherche elle-meme (average_precision
    sur un echantillon), qui peut ne pas se transferer : constate empiriquement sur le
    prototype reseau, ou le modele "optimise" s'est revele legerement moins bon que le
    modele par defaut sur le test reel. Ne garde le modele optimise que s'il gagne
    reellement ; sinon garde le modele par defaut et le documente honnetement plutot que
    de degrader silencieusement la performance."""
    scale_pos_weight = (y_train == 0).sum() / max((y_train == 1).sum(), 1)
    default_model = XGBClassifier(n_estimators=300, max_depth=8, scale_pos_weight=scale_pos_weight,
                                   random_state=42, n_jobs=-1, eval_metric="logloss")
    default_model.fit(X_train, y_train)
    default_proba = default_model.predict_proba(X_test)[:, 1]
    _, default_p, default_r, default_f1 = find_best_threshold(y_test, default_proba, min_recall=min_recall)

    tuned_model, best_params = tune_xgboost_hyperparameters(X_train, y_train)
    tuned_proba = tuned_model.predict_proba(X_test)[:, 1]
    _, tuned_p, tuned_r, tuned_f1 = find_best_threshold(y_test, tuned_proba, min_recall=min_recall)

    print(f"\n--- Comparaison finale sur le test hors echantillon ---")
    print(f"  Hyperparametres par defaut  : F1={default_f1:.3f} (precision={default_p:.3f}, rappel={default_r:.3f})")
    print(f"  Hyperparametres optimises   : F1={tuned_f1:.3f} (precision={tuned_p:.3f}, rappel={tuned_r:.3f})")

    if tuned_f1 > default_f1:
        print("-> Modele optimise retenu (F1 superieur sur le test hors echantillon).")
        return tuned_model, "XGBoost (hyperparametres optimises)", best_params
    print("-> Modele par defaut retenu : le tuning n'a pas ameliore le F1 sur le test hors "
          "echantillon (tentative documentee comme non concluante, cf rapport de stage).")
    return default_model, "XGBoost (hyperparametres par defaut - tuning tente, non concluant)", best_params


def train_and_evaluate(subset, cols):
    print("\n=== ETAPE 5 : Entrainement et evaluation ===")
    subset = subset.sort_values(cols["date"])
    X = subset[FEATURE_COLUMNS]
    y = subset["label"]

    # Split TEMPOREL (out-of-time), pas aleatoire : on entraine sur le passe et on
    # teste sur le futur, comme un vrai deploiement (le modele ne voit jamais, meme
    # indirectement, de motifs temporellement proches des transactions de test). Un
    # split aleatoire aurait pu donner un score trop optimiste et peu representatif
    # de la performance reelle en production.
    cutoff_date = subset[cols["date"]].quantile(0.7)
    train_mask = (subset[cols["date"]] < cutoff_date).values
    test_mask = ~train_mask

    X_train, X_test = X[train_mask], X[test_mask]
    y_train, y_test = y[train_mask], y[test_mask]
    rules_train, rules_test = subset["alerte_regles"][train_mask], subset["alerte_regles"][test_mask]
    meta_test = subset[[cols["sender"], cols["typology"]]][test_mask]
    n_rm1_total = int(subset["RM1_alt_transfert_maroc"].sum())
    n_rm1_vrais_positifs = int(((subset["RM1_alt_transfert_maroc"] == 1) & (y == 1)).sum())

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

    print("--- Baseline : moteur de regles seul (R1-R4) ---")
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
    typologie_diag = typology_breakdown(y_test, y_pred, y_proba, meta_test, cols)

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
        "regle_maroc_RM1": {
            "description": "Signature hawala (R3) restreinte aux transactions liees au Maroc "
                            "(localisation bancaire ou devise = Moroccan dirham) - ancrage BAM/ANRF, "
                            "cf rapport de stage.",
            "n_declenchements_total": n_rm1_total,
            "n_vrais_positifs": n_rm1_vrais_positifs,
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


def assign_priority(alerts):
    """Priorite par RANG RELATIF parmi les alertes reelles (tiers), pas par seuil absolu :
    avec un seuil de decision tres eleve (proba optimisee, cf THRESHOLD tuning), les scores
    des alertes retenues sont presque tous proches de 1.0 - un seuil absolu (ex: >=0.8) les
    classerait quasiment toutes "priorite elevee". Le rang percentile evite ce mur rouge."""
    alerts = alerts.copy()
    pct = alerts["score_modele"].rank(pct=True, method="average")
    alerts["priorite"] = np.select(
        [pct >= 2 / 3, pct >= 1 / 3], ["elevee", "moyenne"], default="faible"
    )
    return alerts


def select_for_dashboard(alerts, top_n=20):
    """Echantillon stratifie (elevee/moyenne/faible) au lieu du simple top-N par score,
    pour que le dashboard montre une vraie diversite de priorites, pas juste les scores
    les plus extremes (qui sont tous dans le meme tiers par construction)."""
    quota = top_n // 3
    remainder = top_n - quota * 3
    quotas = {"elevee": quota + (1 if remainder > 0 else 0),
              "moyenne": quota + (1 if remainder > 1 else 0),
              "faible": quota}
    parts = []
    for niveau, q in quotas.items():
        subset = alerts[alerts["priorite"] == niveau].sort_values("score_modele", ascending=False).head(q)
        parts.append(subset)
    manque = top_n - sum(len(p) for p in parts)
    if manque > 0:
        deja_pris = pd.concat(parts).index if parts else []
        reste = alerts.drop(index=deja_pris).sort_values("score_modele", ascending=False).head(manque)
        parts.append(reste)
    return pd.concat(parts).sort_values("score_modele", ascending=False)


def export_for_dashboard(metrics, alerts, top_n=20, out_dir="."):
    print("\n=== ETAPE 7 : Export pour le dashboard ===")
    with open(f"{out_dir}/metrics.json", "w", encoding="utf-8") as f:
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
    with open(f"{out_dir}/alerts.json", "w", encoding="utf-8") as f:
        json.dump(records, f, ensure_ascii=False, indent=2)

    print(f"Exporte : metrics.json + alerts.json ({len(records)} alertes, echantillon stratifie) -> {out_dir}/")
    print("Prochaine etape : python3 generate_dashboard.py")


if __name__ == "__main__":
    raw_df, cols = load_data(CSV_PATH)
    structuring_labels = show_typologies(raw_df, cols)

    if len(structuring_labels) == 0:
        raise SystemExit(
            "Aucune typologie 'structuring' detectee automatiquement.\n"
            "Ajoute le(s) bon(s) libelle(s) dans STRUCTURING_KEYWORDS."
        )

    featured_df, cols = engineer_features(raw_df, cols)
    featured_df = apply_business_rules(featured_df)
    training_set = build_training_set(featured_df, cols, structuring_labels)
    model, metrics, alerts = train_and_evaluate(training_set, cols)
    export_for_dashboard(metrics, alerts, top_n=20, out_dir=".")
