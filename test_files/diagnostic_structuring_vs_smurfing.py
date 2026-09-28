"""
Diagnostic ad hoc : confirme empiriquement pourquoi le detecteur Structuring & Smurfing
ne remonte, sur test_transactions_1000.csv, que des comptes lies au smurfing (aucun
compte de pur fractionnement/structuring), alors que sur le vrai jeu de test SAML-D
(metrics.json), le rappel Structuring (0.79) est superieur au rappel Smurfing (0.604).

Rejoue exactement le pipeline de score_one_model('structuring', ...) dans app.py :
compute_emitter_features -> compute_receiver_features -> score XGBoost -> compte =
sender, une ligne (la mieux notee) par compte. Puis compare les features et le score
moyen par typologie de verite terrain (Is_laundering / Laundering_type, injectes dans
le fichier synthetique par generate_test_1000_30pct.py) - pas seulement pour les 21
alertes deja visibles dans le dashboard, mais pour les 40 comptes structuring et 50
comptes smurfing (emetteurs) generes, alertes ou non.
"""

import sys
sys.path.insert(0, "..")

import joblib
import pandas as pd

from detect_structuring import (
    CANDIDATES, find_col, add_threshold_flags,
    compute_emitter_features, compute_receiver_features,
    FEATURE_COLUMNS, MODEL_PATH,
)

CSV = sys.argv[1] if len(sys.argv) > 1 else "test_transactions_1000.csv"
THRESHOLD_PROBA = 0.989  # metrics.json -> threshold_proba
print(f"=== Fichier analyse : {CSV} ===\n")

df = pd.read_csv(CSV)
cols = {name: find_col(df, cands, name) for name, cands in CANDIDATES.items()}
df[cols["date"]] = pd.to_datetime(df[cols["date"]])
df = add_threshold_flags(df, cols)

# --- meme pipeline que score_structuring() dans app.py ---
frames = [compute_emitter_features(g, cols) for _, g in df.groupby(cols["sender"])]
out = pd.concat(frames, ignore_index=True)
out = out.sort_values(cols["receiver"])
smurf_frames = [compute_receiver_features(g, cols) for _, g in out.groupby(cols["receiver"])]
out = pd.concat(smurf_frames, ignore_index=True)
out[FEATURE_COLUMNS] = out[FEATURE_COLUMNS].fillna(0)

model = joblib.load(f"../{MODEL_PATH}")
out["score_modele"] = model.predict_proba(out[FEATURE_COLUMNS])[:, 1]
out["compte"] = out[cols["sender"]].astype(str)

# une ligne (la mieux notee) par compte-emetteur, exactement comme app.py
per_account = out.sort_values("score_modele", ascending=False).drop_duplicates("compte")

# La verite terrain est par TRANSACTION (Laundering_type de la ligne elle-meme).
# Pour juger un compte, on retient son typologie majoritaire parmi ses lignes AML.
typ_par_compte = (
    df[df["Is_laundering"] == 1]
    .groupby(cols["sender"])["Laundering_type"].agg(lambda s: s.value_counts().idxmax())
    .rename("typologie_reelle")
)
typ_par_compte.index = typ_par_compte.index.astype(str)
per_account = per_account.merge(typ_par_compte, left_on="compte", right_index=True, how="left")
per_account["typologie_reelle"] = per_account["typologie_reelle"].fillna("Normal")

print("=== Score moyen et features cles, par typologie reelle (best row per compte-emetteur) ===\n")
resume = per_account.groupby("typologie_reelle").agg(
    n_comptes=("compte", "count"),
    score_moyen=("score_modele", "mean"),
    n_au_dessus_seuil=("score_modele", lambda s: int((s >= THRESHOLD_PROBA).sum())),
    nb_trans_sous_seuil_7j_moy=("nb_trans_sous_seuil_7j", "mean"),
    nb_transactions_recues_7j_moy=("nb_transactions_recues_7j", "mean"),
    nb_emetteurs_distincts_moy=("nb_emetteurs_distincts_vers_beneficiaire_7j", "mean"),
)
print(resume.round(3).to_string())

print(f"\nSeuil de decision (threshold_proba, metrics.json) : {THRESHOLD_PROBA}")
print(f"Total comptes-emetteurs distincts scores : {len(per_account)}")

print("\n=== Detail : 3 comptes structuring vs 3 comptes smurfing (au hasard) ===")
for typo in ["Structuring", "Smurfing"]:
    sub = per_account[per_account["typologie_reelle"] == typo].head(3)
    for _, row in sub.iterrows():
        print(f"\n[{typo}] compte {row['compte']}  score={row['score_modele']:.6f}  "
              f"au-dessus du seuil={row['score_modele'] >= THRESHOLD_PROBA}")
        for feat in FEATURE_COLUMNS:
            print(f"    {feat} = {row[feat]:.3f}")
