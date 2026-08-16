"""
Genere les graphiques statiques (PNG) pour les slides de soutenance et le rapport
de stage, a partir de metrics.json et business_value.json. Ne relance pas le
pipeline - lecture seule.

Palette et regles de mise en forme : skill dataviz (categorical fixe, pas de
double axe, labels directs, encre secondaire pour les axes/labels).
"""

import json
import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.font_manager as fm

OUT_DIR = "charts"

# --- Palette (reference dataviz skill, mode clair) ---
BLUE = "#2a78d6"      # slot 1 - categorical
ORANGE = "#eb6834"    # slot 2 - categorical
SURFACE = "#fcfcfb"
INK_PRIMARY = "#0b0b0b"
INK_SECONDARY = "#52514e"
INK_MUTED = "#898781"
GRIDLINE = "#e1e0d9"
BASELINE = "#c3c2b7"

plt.rcParams.update({
    "font.family": "sans-serif",
    "font.sans-serif": ["Helvetica Neue", "Arial", "DejaVu Sans"],
    "figure.facecolor": SURFACE,
    "axes.facecolor": SURFACE,
    "savefig.facecolor": SURFACE,
    "text.color": INK_PRIMARY,
    "axes.edgecolor": BASELINE,
    "axes.labelcolor": INK_SECONDARY,
    "xtick.color": INK_MUTED,
    "ytick.color": INK_MUTED,
    "axes.titlesize": 15,
    "axes.titlecolor": INK_PRIMARY,
    "axes.titleweight": "bold",
    "font.size": 12,
})


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def chart_alertes_jour(business, out_dir):
    fig, ax = plt.subplots(figsize=(7, 4.2))
    labels = ["Regles seules\n(R1-R4)", "Modele ML\n(seuil optimise)"]
    values = [business["regles_seules"]["alertes_par_jour"], business["modele_ml"]["alertes_par_jour"]]
    colors = [BLUE, ORANGE]

    bars = ax.bar(labels, values, color=colors, width=0.5, zorder=3)
    ax.set_yscale("log")
    ax.set_ylim(bottom=3, top=60000)
    ax.set_ylabel("Alertes generees / jour (echelle log)")
    ax.set_title("Volume d'alertes : moteur de regles vs modele ML")
    ax.grid(axis="y", color=GRIDLINE, linewidth=0.8, zorder=0)
    ax.set_axisbelow(True)
    for spine in ["top", "right", "left"]:
        ax.spines[spine].set_visible(False)
    ax.spines["bottom"].set_color(BASELINE)

    for bar, val in zip(bars, values):
        ax.annotate(f"{val:,.1f}".replace(",", " "), xy=(bar.get_x() + bar.get_width() / 2, val),
                    xytext=(0, 6), textcoords="offset points", ha="center",
                    fontsize=13, fontweight="bold", color=INK_PRIMARY)

    facteur = values[0] / values[1]
    ax.text(0.5, 22000, f"~{facteur:,.0f}x moins d'alertes a traiter", ha="center",
            fontsize=11, color=INK_SECONDARY, style="italic")

    fig.tight_layout()
    fig.savefig(os.path.join(out_dir, "chart_alertes_jour.png"), dpi=300)
    plt.close(fig)


def chart_stabilite_split(metrics, out_dir):
    # Reference : split aleatoire mesure lors d'un run precedent (avant l'ajout du
    # split temporel), garde ici a titre de comparaison documentee.
    splits = ["Split aleatoire\n(avant)", "Split temporel\nout-of-time (actuel)"]
    precision = [0.746, metrics["precision"]]
    recall = [0.507, metrics["recall"]]

    x = range(len(splits))
    width = 0.32
    fig, ax = plt.subplots(figsize=(7, 4.2))
    b1 = ax.bar([i - width / 2 for i in x], precision, width, label="Precision", color=BLUE, zorder=3)
    b2 = ax.bar([i + width / 2 for i in x], recall, width, label="Rappel", color=ORANGE, zorder=3)

    ax.set_xticks(list(x))
    ax.set_xticklabels(splits)
    ax.set_ylim(0, 1)
    ax.set_ylabel("Score")
    ax.set_title("Stabilite de la performance : split aleatoire vs temporel")
    ax.grid(axis="y", color=GRIDLINE, linewidth=0.8, zorder=0)
    ax.set_axisbelow(True)
    for spine in ["top", "right", "left"]:
        ax.spines[spine].set_visible(False)
    ax.spines["bottom"].set_color(BASELINE)
    ax.legend(frameon=False, loc="upper right", labelcolor=INK_SECONDARY)

    for bars in (b1, b2):
        for bar in bars:
            h = bar.get_height()
            ax.annotate(f"{h:.1%}", xy=(bar.get_x() + bar.get_width() / 2, h), xytext=(0, 4),
                        textcoords="offset points", ha="center", fontsize=10.5, color=INK_PRIMARY)

    fig.tight_layout()
    fig.savefig(os.path.join(out_dir, "chart_stabilite_split.png"), dpi=300)
    plt.close(fig)


def chart_typologie(metrics, out_dir):
    rep = metrics["repartition_typologies"]["rappel_par_typologie"]
    labels = list(rep.keys())
    recalls = [rep[t]["recall"] for t in labels]
    n_cas = [rep[t]["n_cas"] for t in labels]
    colors = [BLUE, ORANGE]

    fig, ax = plt.subplots(figsize=(7, 4.2))
    bars = ax.bar(labels, recalls, color=colors, width=0.45, zorder=3)
    ax.set_ylim(0, 1)
    ax.set_ylabel("Rappel (part des vrais cas detectes)")
    ax.set_title("Rappel par typologie (split temporel)")
    ax.grid(axis="y", color=GRIDLINE, linewidth=0.8, zorder=0)
    ax.set_axisbelow(True)
    for spine in ["top", "right", "left"]:
        ax.spines[spine].set_visible(False)
    ax.spines["bottom"].set_color(BASELINE)

    for bar, r, n in zip(bars, recalls, n_cas):
        ax.annotate(f"{r:.1%}\n({n} cas)", xy=(bar.get_x() + bar.get_width() / 2, r), xytext=(0, 6),
                    textcoords="offset points", ha="center", fontsize=11, color=INK_PRIMARY)

    fig.tight_layout()
    fig.savefig(os.path.join(out_dir, "chart_typologie.png"), dpi=300)
    plt.close(fig)


FEATURE_LABELS = {
    "nb_trans_sous_seuil_7j": "Nb trans. sous le seuil (7j)",
    "montant_cumule_7j": "Montant cumule (7j)",
    "montant_cumule_30j": "Montant cumule (30j)",
    "ratio_montant_vs_seuil": "Ratio montant / seuil",
    "nb_contreparties_distinctes_7j": "Contreparties distinctes (7j)",
    "ecart_type_montants_7j": "Ecart-type des montants (7j)",
    "delai_moyen_entre_trans_7j": "Delai moyen entre trans. (h)",
    "ratio_cash_vs_virement_30j": "Ratio cash / virement (30j)",
    "deviation_vs_historique": "Deviation vs historique (z-score)",
    "nb_emetteurs_distincts_vers_beneficiaire_7j": "Emetteurs distincts -> 1 beneficiaire (7j)",
}


def chart_feature_importance(metrics, out_dir):
    importances = metrics["feature_importances"]
    items = sorted(importances.items(), key=lambda kv: kv[1])
    labels = [FEATURE_LABELS.get(k, k) for k, _ in items]
    values = [v for _, v in items]

    fig, ax = plt.subplots(figsize=(8, 5))
    bars = ax.barh(labels, values, color=BLUE, height=0.6, zorder=3)
    ax.set_xlabel("Importance")
    ax.set_title("Importance des variables (modele XGBoost)")
    ax.grid(axis="x", color=GRIDLINE, linewidth=0.8, zorder=0)
    ax.set_axisbelow(True)
    for spine in ["top", "right", "left"]:
        ax.spines[spine].set_visible(False)
    ax.spines["bottom"].set_color(BASELINE)

    for bar, v in zip(bars, values):
        ax.annotate(f"{v:.1%}", xy=(v, bar.get_y() + bar.get_height() / 2), xytext=(5, 0),
                    textcoords="offset points", va="center", fontsize=10, color=INK_PRIMARY)

    fig.tight_layout()
    fig.savefig(os.path.join(out_dir, "chart_feature_importance.png"), dpi=300)
    plt.close(fig)


def chart_reseau_typologie(metrics_reseau, out_dir):
    rep = metrics_reseau["repartition_typologies"]["rappel_par_typologie"]
    items = sorted(rep.items(), key=lambda kv: kv[1]["recall"])
    labels = [k for k, _ in items]
    recalls = [v["recall"] for _, v in items]

    fig, ax = plt.subplots(figsize=(8, 5.2))
    bars = ax.barh(labels, recalls, color=BLUE, height=0.6, zorder=3)
    ax.set_xlim(0, 1)
    ax.set_xlabel("Rappel")
    ax.set_title("Rappel par typologie de reseau (9 motifs de graphe)")
    ax.grid(axis="x", color=GRIDLINE, linewidth=0.8, zorder=0)
    ax.set_axisbelow(True)
    for spine in ["top", "right", "left"]:
        ax.spines[spine].set_visible(False)
    ax.spines["bottom"].set_color(BASELINE)
    for bar, r in zip(bars, recalls):
        ax.annotate(f"{r:.0%}", xy=(r, bar.get_y() + bar.get_height() / 2), xytext=(5, 0),
                    textcoords="offset points", va="center", fontsize=10, color=INK_PRIMARY)
    fig.tight_layout()
    fig.savefig(os.path.join(out_dir, "chart_reseau_typologie.png"), dpi=300)
    plt.close(fig)


def chart_reseau_leak_fix(out_dir):
    # Valeurs constatees lors du run initial (fuite : graphe construit sur tout le fichier,
    # y compris le futur des transactions de test) vs le run corrige (graphe construit
    # uniquement sur les transactions avant la coupure temporelle).
    labels = ["Avant correction\n(fuite de donnees)", "Apres correction\n(graphe borne dans le temps)"]
    precision = [1.00, 0.989]
    recall = [0.984, 0.541]

    x = range(len(labels))
    width = 0.32
    fig, ax = plt.subplots(figsize=(7, 4.5))
    b1 = ax.bar([i - width / 2 for i in x], precision, width, label="Precision", color=BLUE, zorder=3)
    b2 = ax.bar([i + width / 2 for i in x], recall, width, label="Rappel", color=ORANGE, zorder=3)
    ax.set_xticks(list(x))
    ax.set_xticklabels(labels)
    ax.set_ylim(0, 1.15)
    ax.set_ylabel("Score")
    ax.set_title("Detection et correction d'une fuite de donnees (modele reseau)")
    ax.grid(axis="y", color=GRIDLINE, linewidth=0.8, zorder=0)
    ax.set_axisbelow(True)
    for spine in ["top", "right", "left"]:
        ax.spines[spine].set_visible(False)
    ax.spines["bottom"].set_color(BASELINE)
    ax.legend(frameon=False, loc="upper center", ncol=2, labelcolor=INK_SECONDARY)
    for bars in (b1, b2):
        for bar in bars:
            h = bar.get_height()
            ax.annotate(f"{h:.1%}", xy=(bar.get_x() + bar.get_width() / 2, h), xytext=(0, 4),
                        textcoords="offset points", ha="center", fontsize=10.5, color=INK_PRIMARY)
    fig.tight_layout()
    fig.savefig(os.path.join(out_dir, "chart_reseau_leak_fix.png"), dpi=300)
    plt.close(fig)


def chart_trois_prototypes(metrics, metrics_cash, metrics_reseau, out_dir):
    labels = ["Structuring\n& Smurfing", "Cash-intensif", "Reseau\n/ Graphe"]
    precision = [metrics["precision"], metrics_cash["precision"], metrics_reseau["precision"]]
    recall = [metrics["recall"], metrics_cash["recall"], metrics_reseau["recall"]]

    x = range(len(labels))
    width = 0.32
    fig, ax = plt.subplots(figsize=(8, 4.6))
    b1 = ax.bar([i - width / 2 for i in x], precision, width, label="Precision", color=BLUE, zorder=3)
    b2 = ax.bar([i + width / 2 for i in x], recall, width, label="Rappel", color=ORANGE, zorder=3)
    ax.set_xticks(list(x))
    ax.set_xticklabels(labels)
    ax.set_ylim(0, 1.15)
    ax.set_ylabel("Score")
    ax.set_title("Les 3 prototypes valides, cote a cote")
    ax.grid(axis="y", color=GRIDLINE, linewidth=0.8, zorder=0)
    ax.set_axisbelow(True)
    for spine in ["top", "right", "left"]:
        ax.spines[spine].set_visible(False)
    ax.spines["bottom"].set_color(BASELINE)
    ax.legend(frameon=False, loc="upper center", ncol=2, labelcolor=INK_SECONDARY)
    for bars in (b1, b2):
        for bar in bars:
            h = bar.get_height()
            ax.annotate(f"{h:.0%}", xy=(bar.get_x() + bar.get_width() / 2, h), xytext=(0, 4),
                        textcoords="offset points", ha="center", fontsize=10.5, color=INK_PRIMARY)
    fig.tight_layout()
    fig.savefig(os.path.join(out_dir, "chart_trois_prototypes.png"), dpi=300)
    plt.close(fig)


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    metrics = load("metrics.json")
    business = load("business_value.json")
    metrics_cash = load("metrics_cash_intensif.json")
    metrics_reseau = load("metrics_reseau.json")

    chart_alertes_jour(business, OUT_DIR)
    chart_stabilite_split(metrics, OUT_DIR)
    chart_typologie(metrics, OUT_DIR)
    chart_feature_importance(metrics, OUT_DIR)
    chart_reseau_typologie(metrics_reseau, OUT_DIR)
    chart_reseau_leak_fix(OUT_DIR)
    chart_trois_prototypes(metrics, metrics_cash, metrics_reseau, OUT_DIR)

    print(f"7 graphiques generes dans {OUT_DIR}/")
