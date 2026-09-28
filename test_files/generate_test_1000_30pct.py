"""
Genere un CSV synthetique de 1000 transactions pour tester le scorer (app.py /
score_transaction.py) sur un volume plus consequent que test_transactions_100.csv :
700 transactions normales (70%) + 300 transactions structuring/smurfing (30%),
avec de vrais patterns statistiques (pas juste un label) que les modeles peuvent
reconnaitre. Colonnes minimales attendues par le scorer : Sender_account,
Receiver_account, Amount, Date, Payment_type - plus Is_laundering/Laundering_type
en verite terrain pour pouvoir mesurer precision/rappel du scorer apres coup.

Repartition des 300 lignes AML :
  - 200 lignes structuring (R1 fractionnement) : 40 comptes, 5 virements chacun,
    montants juste sous le seuil de 10 000 (80-99%), en 7 jours.
  - 100 lignes smurfing (R4 fan-in) : 10 beneficiaires, 5 emetteurs distincts
    chacun, 2 virements chacun, montants proches du seuil, en 7 jours.
Jamais en cash (comme observe empiriquement sur SAML-D : Structuring ne passe que
par Cross-border/Credit card/Cheque/ACH, jamais par du cash).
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

# --- 700 transactions normales, etalees sur toute la periode ---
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

# --- 200 lignes structuring (R1 fractionnement) : 40 comptes x 5 virements,
#     montants 80-99% du seuil, sur une fenetre de 7 jours, jamais en cash ---
N_STRUCTURING_CASES = 40
for _ in range(N_STRUCTURING_CASES):
    emetteur = rand_account()
    case_start = base_date + timedelta(days=random.uniform(0, FULL_RANGE_DAYS - 7))
    for _ in range(5):
        rows.append({
            "Sender_account": emetteur,
            "Receiver_account": rand_account(),
            "Amount": round(random.uniform(THRESHOLD * 0.80, THRESHOLD * 0.99), 2),
            "Date": rand_date(case_start, 7).strftime("%Y-%m-%d"),
            "Payment_type": random.choice(AML_PAYMENT_TYPES),
            "Is_laundering": 1,
            "Laundering_type": "Structuring",
        })

# --- 100 lignes smurfing (R4 fan-in) : 10 beneficiaires x 5 emetteurs distincts
#     x 2 virements chacun, montants proches du seuil, sur 7 jours ---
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
out_path = "test_transactions_1000.csv"
with open(out_path, "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=FIELDNAMES)
    writer.writeheader()
    writer.writerows(rows)

print(f"{len(rows)} lignes ecrites dans {out_path}")
print(f"  dont {n_aml} lignes AML ({n_aml / len(rows):.1%}) : "
      f"{N_STRUCTURING_CASES * 5} structuring, {N_SMURFING_GROUPS * 5 * 2} smurfing")
