"""
Variante de generate_test_1000_30pct.py : meme volume (1000 lignes, 30% AML), mais le
fractionnement (structuring) est desormais CONCENTRE sur un seul beneficiaire par cas
(comme le vrai Cas n 22 MENAFATF cite dans detect_structuring.py : "15 depots
fractionnes consolides vers un beneficiaire unique"), au lieu d'etre disperse sur 5
beneficiaires distincts comme dans la v1. Sert a verifier empiriquement l'hypothese
issue de diagnostic_structuring_vs_smurfing.py : le modele XGBoost repose a 54.6% sur
nb_transactions_recues_7j (cote beneficiaire) - un fractionnement disperse (v1) reste
invisible (score moyen 0.000), un fractionnement concentre (v2) devrait le rendre
visible via ce meme signal, sans que R1 (nb_trans_sous_seuil_7j, 1.5% d'importance)
n'ait change.

Seul le bloc structuring change par rapport a generate_test_1000_30pct.py ; smurfing
et normal restent identiques (memes proportions, memes plages).
"""

import csv
import random
from datetime import datetime, timedelta

random.seed(42)

THRESHOLD = 10_000
AML_PAYMENT_TYPES = ["Cross-border", "Credit card", "Cheque", "ACH"]
NORMAL_PAYMENT_TYPES = ["Cash Deposit", "Cross-border", "Credit card", "Debit card", "Cheque", "ACH"]

FIELDNAMES = [
    "Sender_account", "Receiver_account", "Amount", "Date",
    "Payment_type", "Is_laundering", "Laundering_type",
]


def rand_account():
    return random.randint(1_000_000_000, 9_999_999_999)


def rand_date(start, days_range):
    return start + timedelta(days=random.uniform(0, days_range), hours=random.uniform(0, 23))


rows = []
base_date = datetime(2024, 3, 1)
FULL_RANGE_DAYS = 90

# --- 700 transactions normales, etalees sur toute la periode (identique a la v1) ---
for _ in range(700):
    rows.append({
        "Sender_account": rand_account(),
        "Receiver_account": rand_account(),
        "Amount": round(random.uniform(50, 5000), 2),
        "Date": rand_date(base_date, FULL_RANGE_DAYS).strftime("%Y-%m-%d"),
        "Payment_type": random.choice(NORMAL_PAYMENT_TYPES),
        "Is_laundering": 0,
        "Laundering_type": "",
    })

# --- 200 lignes structuring (R1 fractionnement) : 40 comptes x 5 virements VERS UN
#     SEUL BENEFICIAIRE par cas (au lieu de 5 beneficiaires distincts en v1), montants
#     80-99% du seuil, sur une fenetre de 7 jours, jamais en cash ---
N_STRUCTURING_CASES = 40
for _ in range(N_STRUCTURING_CASES):
    emetteur = rand_account()
    beneficiaire_unique = rand_account()
    case_start = base_date + timedelta(days=random.uniform(0, FULL_RANGE_DAYS - 7))
    for _ in range(5):
        rows.append({
            "Sender_account": emetteur,
            "Receiver_account": beneficiaire_unique,
            "Amount": round(random.uniform(THRESHOLD * 0.80, THRESHOLD * 0.99), 2),
            "Date": rand_date(case_start, 7).strftime("%Y-%m-%d"),
            "Payment_type": random.choice(AML_PAYMENT_TYPES),
            "Is_laundering": 1,
            "Laundering_type": "Structuring",
        })

# --- 100 lignes smurfing (R4 fan-in) : identique a la v1 ---
N_SMURFING_GROUPS = 10
for _ in range(N_SMURFING_GROUPS):
    beneficiaire = rand_account()
    group_start = base_date + timedelta(days=random.uniform(0, FULL_RANGE_DAYS - 7))
    for _ in range(5):
        emetteur = rand_account()
        for _ in range(2):
            rows.append({
                "Sender_account": emetteur,
                "Receiver_account": beneficiaire,
                "Amount": round(random.uniform(THRESHOLD * 0.85, THRESHOLD * 0.98), 2),
                "Date": rand_date(group_start, 7).strftime("%Y-%m-%d"),
                "Payment_type": random.choice(AML_PAYMENT_TYPES),
                "Is_laundering": 1,
                "Laundering_type": "Smurfing",
            })

random.shuffle(rows)

n_aml = sum(1 for r in rows if r["Is_laundering"] == 1)
out_path = "test_transactions_1000_v2_concentre.csv"
with open(out_path, "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=FIELDNAMES)
    writer.writeheader()
    writer.writerows(rows)

print(f"{len(rows)} lignes ecrites dans {out_path}")
print(f"  dont {n_aml} lignes AML ({n_aml / len(rows):.1%}) : "
      f"{N_STRUCTURING_CASES * 5} structuring (concentre sur 1 beneficiaire/cas), "
      f"{N_SMURFING_GROUPS * 5 * 2} smurfing")
