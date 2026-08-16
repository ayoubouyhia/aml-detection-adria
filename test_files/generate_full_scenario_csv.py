"""
Genere un CSV synthetique concu pour declencher REELLEMENT les 3 modeles via le scorer
en ligne (pas juste les regles metier) : les seuils de decision sont eleves
(structuring=0.993, cash-intensif=0.974, reseau=0.999), donc les motifs doivent etre
statistiquement marques, pas juste "presents". Inclut aussi un compte multi-scenario
(cash-intensif + reseau) pour tester le niveau de risque "eleve" par cumul de scenarios.
"""

import csv
import random
from datetime import datetime, timedelta

random.seed(7)

PAYMENT_TYPES_NORMAL = ["Cross-border", "Credit card", "Debit card", "Cheque", "ACH"]

def rand_account():
    return random.randint(1_000_000_000, 9_999_999_999)

def rand_date(start, days_range):
    return start + timedelta(days=random.uniform(0, days_range), hours=random.uniform(0, 23))

rows = []
base_date = datetime(2024, 3, 1)

# --- ~150 transactions normales (bruit de fond) ---
for _ in range(150):
    rows.append({
        "Sender_account": rand_account(),
        "Receiver_account": rand_account(),
        "Amount": round(random.uniform(50, 5000), 2),
        "Date": rand_date(base_date, 45).strftime("%Y-%m-%d"),
        "Payment_type": random.choice(PAYMENT_TYPES_NORMAL),
    })

# --- Groupe A : SMURFING agressif - 6 emetteurs distincts, 4 virements chacun (burst
#     marque par rapport a leur propre historique quasi inexistant), vers le meme
#     beneficiaire, montants tres proches du seuil, concentres sur 2 jours. ---
beneficiaire_smurf = rand_account()
smurf_start = base_date + timedelta(days=5)
smurf_emitters = []
for _ in range(6):
    emetteur = rand_account()
    smurf_emitters.append(emetteur)
    for _ in range(4):
        rows.append({
            "Sender_account": emetteur,
            "Receiver_account": beneficiaire_smurf,
            "Amount": round(random.uniform(9200, 9900), 2),
            "Date": rand_date(smurf_start, 2).strftime("%Y-%m-%d"),
            "Payment_type": "Cross-border",
        })

# --- Groupe B : STRUCTURING classique - 1 emetteur fractionne un gros montant en
#     12 virements juste sous le seuil, vers des beneficiaires differents, en 3 jours
#     (burst de frequence marque, en plus de la proximite du seuil). ---
structureur = rand_account()
struct_start = base_date + timedelta(days=10)
for _ in range(16):
    rows.append({
        "Sender_account": structureur,
        "Receiver_account": rand_account(),
        "Amount": round(random.uniform(6500, 9950), 2),
        "Date": rand_date(struct_start, 2).strftime("%Y-%m-%d"),
        "Payment_type": "Cross-border",
    })

# --- Groupe C : CASH-INTENSIF marque - 2 comptes, 12 retraits especes chacun, montants
#     eleves et rapproches, pour depasser nettement les seuils CGI (5000/j, 50000/mois)
#     et le ratio cash/total. ---
cash_start = base_date + timedelta(days=18)
cash_comptes = []
for _ in range(2):
    compte = rand_account()
    cash_comptes.append(compte)
    for _ in range(12):
        rows.append({
            "Sender_account": compte,
            "Receiver_account": compte,
            "Amount": round(random.uniform(5500, 6800), 2),
            "Date": rand_date(cash_start, 10).strftime("%Y-%m-%d"),
            "Payment_type": "Cash Withdrawal",
        })

# --- Groupe D : RESEAU - cycle A->B->C->A repete + fan-in vers le pivot (motif deja
#     valide precedemment). ---
a, b, c = rand_account(), rand_account(), rand_account()
cycle_start = base_date + timedelta(days=25)
cycle_edges = [(a, b), (b, c), (c, a), (a, b), (b, c), (c, a)]
for sender, receiver in cycle_edges:
    rows.append({
        "Sender_account": sender,
        "Receiver_account": receiver,
        "Amount": round(random.uniform(1000, 4000), 2),
        "Date": rand_date(cycle_start, 5).strftime("%Y-%m-%d"),
        "Payment_type": random.choice(["Cross-border", "ACH"]),
    })
for _ in range(3):
    rows.append({
        "Sender_account": rand_account(),
        "Receiver_account": a,
        "Amount": round(random.uniform(1000, 4000), 2),
        "Date": rand_date(cycle_start, 5).strftime("%Y-%m-%d"),
        "Payment_type": "Cross-border",
    })

# --- Groupe E : MULTI-SCENARIO - un compte a la fois tres cash-intensif ET implique
#     dans un cycle reseau (A rejoue le role de gros retireur especes en plus du cycle
#     ci-dessus), pour tester une alerte "risque eleve" par cumul de scenarios. ---
multi_start = base_date + timedelta(days=25)
for _ in range(8):
    rows.append({
        "Sender_account": a,
        "Receiver_account": a,
        "Amount": round(random.uniform(4800, 5900), 2),
        "Date": rand_date(multi_start, 8).strftime("%Y-%m-%d"),
        "Payment_type": "Cash Withdrawal",
    })

random.shuffle(rows)

out_path = "test_full_scenarios.csv"
with open(out_path, "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=["Sender_account", "Receiver_account", "Amount", "Date", "Payment_type"])
    writer.writeheader()
    writer.writerows(rows)

print(f"{len(rows)} lignes ecrites dans {out_path}")
print(f"  Smurfing -> beneficiaire {beneficiaire_smurf}, emetteurs {smurf_emitters}")
print(f"  Structuring -> emetteur {structureur}")
print(f"  Cash-intensif -> comptes {cash_comptes}")
print(f"  Reseau/cycle + multi-scenario -> compte pivot {a}")
