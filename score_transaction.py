"""
Scoring a la demande - illustration de l'usage du modele sauvegarde
======================================================================

Charge le modele deja entraine (model_structuring.joblib, cf detect_structuring.py)
et calcule un score de risque structuring/smurfing pour les transactions ENVOYEES
par un compte, a partir de son historique dans SAML-D.csv - sans re-entrainer ni
relancer tout le pipeline (10-20 min).

IMPORTANT : le signal de smurfing (nb_emetteurs_distincts_vers_beneficiaire_7j) porte
sur le BENEFICIAIRE de chaque transaction, pas sur le compte emetteur lui-meme -
un compte n'est "suspect" qu'au travers d'une transaction precise (qui envoie a qui).
Ce script recalcule donc, pour chaque transaction envoyee par le compte, le signal
receveur du VRAI destinataire de cette transaction (pas du compte demande), exactement
comme le fait le pipeline complet - juste restreint aux comptes concernes, donc rapide.

USAGE :
  python3 score_transaction.py <compte_emetteur>
      -> reprend toutes les transactions envoyees par ce compte, affiche les plus
         a risque.
  python3 score_transaction.py            # exemple : premier compte de alerts.json
"""

import sys
import json
import joblib
import pandas as pd

from detect_structuring import (
    CSV_PATH, THRESHOLD, MODEL_PATH, FEATURE_COLUMNS,
    CANDIDATES, find_col, add_threshold_flags,
    compute_emitter_features, compute_receiver_features,
)


def score_account(account, csv_path=CSV_PATH, threshold=THRESHOLD, top_n=3):
    account = str(account)

    print(f"Lecture de l'historique dans {csv_path}...")
    df = pd.read_csv(csv_path)
    cols = {name: find_col(df, cands, name) for name, cands in CANDIDATES.items()}
    df[cols["sender"]] = df[cols["sender"]].astype(str)
    df[cols["receiver"]] = df[cols["receiver"]].astype(str)
    df[cols["date"]] = pd.to_datetime(df[cols["date"]], errors="coerce")
    df = df.dropna(subset=[cols["date"]]).reset_index(drop=True)
    df["_row_id"] = df.index
    df = add_threshold_flags(df, cols, threshold)

    sent = df[df[cols["sender"]] == account]
    if sent.empty:
        raise SystemExit(f"Aucune transaction envoyee trouvee pour le compte {account}.")

    emitter_feat = compute_emitter_features(sent, cols, threshold)

    # On ne recalcule le signal receveur que pour les destinataires reellement payes
    # par ce compte (rapide), avec TOUT leur historique entrant (pas juste ce compte) -
    # sinon le nombre d'emetteurs distincts serait sous-estime.
    destinataires = sent[cols["receiver"]].unique()
    dest_rows = df[df[cols["receiver"]].isin(destinataires)]
    receiver_feat = compute_receiver_features(dest_rows, cols)

    merged = emitter_feat.merge(
        receiver_feat[["_row_id", "nb_emetteurs_distincts_vers_beneficiaire_7j"]],
        on="_row_id", how="left",
    )
    merged["nb_emetteurs_distincts_vers_beneficiaire_7j"] = (
        merged["nb_emetteurs_distincts_vers_beneficiaire_7j"].fillna(0)
    )

    X = merged[FEATURE_COLUMNS].fillna(0)
    model = joblib.load(MODEL_PATH)
    merged["proba"] = model.predict_proba(X)[:, 1]

    with open("metrics.json", encoding="utf-8") as f:
        metrics = json.load(f)
    seuil = metrics.get("threshold_proba", 0.5)

    def niveau(proba):
        if proba < seuil:
            return "aucune alerte"
        if proba >= seuil + (1 - seuil) * 0.5:
            return "PRIORITE ELEVEE"
        return "PRIORITE MOYENNE"

    top = merged.sort_values("proba", ascending=False).head(top_n)
    print(f"\nCompte {account} - {len(sent)} transactions envoyees analysees")
    print(f"Seuil de decision du modele : {seuil}\n")
    for _, row in top.iterrows():
        print(f"[{row[cols['date']].date()}] vers {row[cols['receiver']]}  "
              f"montant={row[cols['amount']]:.2f}  score={row['proba']:.4f}  {niveau(row['proba'])}")

    best = top.iloc[0]
    print("\nDetail des variables pour la transaction la plus a risque :")
    print(best[FEATURE_COLUMNS].round(2).to_string())
    return float(best["proba"])


if __name__ == "__main__":
    account_arg = sys.argv[1] if len(sys.argv) > 1 else None
    if account_arg is None:
        with open("alerts.json", encoding="utf-8") as f:
            alerts = json.load(f)
        account_arg = alerts[0]["compte"]
        print(f"Aucun compte precise en argument, utilisation d'un exemple issu des alertes : {account_arg}")
    score_account(account_arg)
