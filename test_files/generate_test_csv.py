"""
Genere un petit CSV synthetique de test pour l'onglet "Scorer un fichier" du dashboard :
~100 transactions, dont ~25 suivent des motifs de blanchiment realistes (pas juste
un label - de vrais patterns statistiques que les modeles peuvent reconnaitre), et
~75 transactions normales. Colonnes minimales attendues par le scorer : emetteur,
beneficiaire, montant, date, type de paiement.
"""

import random
from datetime import datetime, timedelta

random.seed(42)

PAYMENT_TYPES_NORMAL = ["Cash Deposit", "Cross-border", "Credit card", "Debit card", "Cheque", "ACH"]

def rand_account():
    return random.randint(1_000_000_000, 9_999_999_999)

def rand_date(start, days_range):
    return start + timedelta(days=random.uniform(0, days_range), hours=random.uniform(0, 23))

rows = []
base_date = datetime(2024, 3, 1)

# --- 75 transactions normales ---
for _ in range(75):
    rows.append({
        "Sender_account": rand_account(),
        "Receiver_account": rand_account(),
        "Amount": round(random.uniform(50, 5000), 2),
        "Date": rand_date(base_date, 30).strftime("%Y-%m-%d"),
        "Payment_type": random.choice(PAYMENT_TYPES_NORMAL),
    })

# --- Groupe A : smurfing / fan-in (10 lignes) - 5 emetteurs distincts, 2 virements
#     chacun, vers le MEME beneficiaire, montants juste sous un seuil de 10 000,
#     en 5 jours, jamais en cash (comme observe empiriquement sur SAML-D). ---
beneficiaire_smurf = rand_account()
smurf_start = base_date + timedelta(days=5)
for _ in range(5):
    emetteur = rand_account()
    for _ in range(2):
        rows.append({
            "Sender_account": emetteur,
            "Receiver_account": beneficiaire_smurf,
            "Amount": round(random.uniform(8800, 9800), 2),
            "Date": rand_date(smurf_start, 5).strftime("%Y-%m-%d"),
            "Payment_type": random.choice(["Cross-border", "Credit card"]),
        })

# --- Groupe B : cash-intensif (8 lignes) - 2 comptes, 4 retraits cash rapproches
#     chacun, petits montants. ---
cash_start = base_date + timedelta(days=12)
for _ in range(2):
    compte = rand_account()
    for _ in range(4):
        rows.append({
            "Sender_account": compte,
            "Receiver_account": compte,
            "Amount": round(random.uniform(150, 800), 2),
            "Date": rand_date(cash_start, 6).strftime("%Y-%m-%d"),
            "Payment_type": "Cash Withdrawal",
        })

# --- Groupe C : cycle reseau (7 lignes) - A->B->C->A repete, plus quelques
#     transactions supplementaires vers le meme beneficiaire pivot pour creer
#     un fan-in. ---
a, b, c = rand_account(), rand_account(), rand_account()
cycle_start = base_date + timedelta(days=20)
cycle_edges = [(a, b), (b, c), (c, a), (a, b), (b, c)]
for sender, receiver in cycle_edges:
    rows.append({
        "Sender_account": sender,
        "Receiver_account": receiver,
        "Amount": round(random.uniform(1000, 4000), 2),
        "Date": rand_date(cycle_start, 4).strftime("%Y-%m-%d"),
        "Payment_type": random.choice(["Cross-border", "ACH"]),
    })
for _ in range(2):
    rows.append({
        "Sender_account": rand_account(),
        "Receiver_account": a,
        "Amount": round(random.uniform(1000, 4000), 2),
        "Date": rand_date(cycle_start, 4).strftime("%Y-%m-%d"),
        "Payment_type": "Cross-border",
    })

random.shuffle(rows)

import csv
out_path = "test_transactions_100.csv"
with open(out_path, "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=["Sender_account", "Receiver_account", "Amount", "Date", "Payment_type"])
    writer.writeheader()
    writer.writerows(rows)

print(f"{len(rows)} lignes ecrites dans {out_path}")
print(f"  dont {10} lignes smurfing/fan-in, {8} lignes cash-intensif, {7} lignes cycle reseau (25 au total)")
