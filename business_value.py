"""
Traduction en valeur metier - combien d'alertes/jour un analyste traiterait
==============================================================================

Prend metrics.json (produit par detect_structuring.py) et convertit les metriques
abstraites (precision/rappel/FPR) en langage exploitable par une banque : nombre
d'alertes par jour, part de vraies alertes, comparaison avec le moteur de regles
seul (R1-R4). Ne relance pas le pipeline (10-40 min) - lecture seule de metrics.json.

Volume base sur la PERIODE DE TEST reelle de SAML-D (out-of-time), pas une
extrapolation du volume d'une vraie banque marocaine (donnee non disponible,
cf skill aml-pipeline : Adria n'a pas acces a du volume reel).
"""

import json
from datetime import date

METRICS_PATH = "metrics.json"


def load_metrics(path=METRICS_PATH):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def compute_workload(metrics):
    n_test = metrics["n_test"]
    n_pos = sum(t.get("n_cas", 0) for t in metrics["repartition_typologies"]["rappel_par_typologie"].values())
    n_days = (date.fromisoformat(metrics["test_date_fin"]) - date.fromisoformat(metrics["test_date_debut"])).days

    n_alerts_model = metrics["n_alerts_model"]
    precision_model = metrics["precision"]

    n_alerts_rules_tp = round(metrics["recall_rules"] * n_pos)
    n_alerts_rules_fp = round(metrics["false_positive_rate_rules"] * (n_test - n_pos))
    n_alerts_rules = n_alerts_rules_tp + n_alerts_rules_fp

    return {
        "periode_test_jours": n_days,
        "transactions_testees": n_test,
        "vrais_cas_periode": n_pos,
        "regles_seules": {
            "alertes_total": n_alerts_rules,
            "alertes_par_jour": round(n_alerts_rules / n_days, 1),
            "dont_vraies_par_jour": round(n_alerts_rules_tp / n_days, 2),
            "dont_fausses_par_jour": round(n_alerts_rules_fp / n_days, 1),
        },
        "modele_ml": {
            "alertes_total": n_alerts_model,
            "alertes_par_jour": round(n_alerts_model / n_days, 1),
            "dont_vraies_par_jour": round((n_alerts_model * precision_model) / n_days, 2),
            "dont_fausses_par_jour": round((n_alerts_model * (1 - precision_model)) / n_days, 2),
        },
    }


def print_report(w):
    print("=== Traduction en valeur metier (echelle du jeu de test SAML-D) ===")
    print(f"Periode testee : {w['periode_test_jours']} jours, {w['transactions_testees']:,} transactions, "
          f"{w['vrais_cas_periode']} vrais cas de structuring/smurfing.\n")

    r, m = w["regles_seules"], w["modele_ml"]
    print(f"{'':25s}{'Regles seules (R1-R4)':>25s}{'Modele ML (seuil optimise)':>30s}")
    print(f"{'Alertes/jour':25s}{r['alertes_par_jour']:>25,.1f}{m['alertes_par_jour']:>30,.1f}")
    print(f"{'  dont vraies/jour':25s}{r['dont_vraies_par_jour']:>25.2f}{m['dont_vraies_par_jour']:>30.2f}")
    print(f"{'  dont fausses/jour':25s}{r['dont_fausses_par_jour']:>25,.1f}{m['dont_fausses_par_jour']:>30.2f}")

    facteur = r["alertes_par_jour"] / m["alertes_par_jour"] if m["alertes_par_jour"] else float("inf")
    print(f"\n-> Le moteur de regles seul generarait ~{r['alertes_par_jour']:,.0f} alertes/jour : intraitable "
          f"pour un analyste humain. Le modele ML ramene ca a ~{m['alertes_par_jour']:.0f} alertes/jour, "
          f"soit {facteur:.0f}x moins - un volume qu'un analyste peut reellement traiter, en gardant "
          f"la grande majorite des vrais cas.")
    print("\nATTENTION : volume calcule sur l'echelle du jeu de test SAML-D, pas sur le volume reel")
    print("d'une banque marocaine (donnee non disponible - cf limite deja documentee du stage).")
    print("Le RATIO regles/modele et le POURCENTAGE de vraies alertes restent transposables ;")
    print("le nombre absolu d'alertes/jour, non.")


if __name__ == "__main__":
    metrics = load_metrics()
    workload = compute_workload(metrics)
    print_report(workload)
    with open("business_value.json", "w", encoding="utf-8") as f:
        json.dump(workload, f, ensure_ascii=False, indent=2)
    print("\nExporte : business_value.json")
