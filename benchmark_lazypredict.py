"""
Benchmark multi-algorithmes avec LazyPredict
==============================================

OBJECTIF : comparer des dizaines d'ALGORITHMES (Random Forest, regression
logistique, arbres, SVM, KNN, etc.) sur UNE SEULE tache fixe : la detection
structuring/smurfing. Ce n'est PAS une comparaison entre scenarios (structuring
vs cash-intensif vs PEP...) - c'est "pour structuring/smurfing precisement,
quel algorithme gagne empiriquement ?", en complement du choix theorique
(Random Forest) deja justifie dans le benchmark qualitatif.

Ce script reutilise le pipeline de detect_structuring.py (chargement,
feature engineering, regles, jeu d'entrainement) puis, au lieu d'entrainer
un seul Random Forest, utilise LazyPredict pour comparer automatiquement
des dizaines d'algorithmes de classification en une seule commande.

PREREQUIS :
  pip install lazypredict --break-system-packages
"""

import sys
import pandas as pd
from sklearn.model_selection import train_test_split

# Reutilise le pipeline deja construit et teste dans detect_structuring.py
from detect_structuring import (
    CSV_PATH, load_data, show_typologies, engineer_features,
    apply_business_rules, build_training_set, FEATURE_COLUMNS,
)

try:
    from lazypredict.Supervised import LazyClassifier
except ImportError:
    sys.exit(
        "Le package 'lazypredict' n'est pas installe.\n"
        "Lance : pip install lazypredict --break-system-packages"
    )

# Nombre de cas NORMAUX a echantillonner pour le benchmark d'algorithmes.
# Les cas positifs (structuring/smurfing) sont TOUS conserves, quel que soit
# ce nombre - seuls les negatifs, largement majoritaires, sont sous-echantillonnes.
N_NEGATIFS_ECHANTILLON = 20_000


def main():
    raw_df, cols = load_data(CSV_PATH)
    structuring_labels = show_typologies(raw_df, cols)

    if len(structuring_labels) == 0:
        sys.exit(
            "Aucune typologie cible detectee automatiquement.\n"
            "Verifie STRUCTURING_KEYWORDS/TARGET_TYPOLOGIES dans detect_structuring.py."
        )

    featured_df, cols = engineer_features(raw_df, cols)
    featured_df = apply_business_rules(featured_df)
    training_set = build_training_set(featured_df, cols, structuring_labels)

    X_full = training_set[FEATURE_COLUMNS]
    y_full = training_set["label"]

    # Sous-echantillonnage : tous les positifs + un echantillon de negatifs,
    # pour que la comparaison de ~30 algorithmes reste faisable en quelques minutes
    # au lieu de plusieurs heures sur les donnees completes.
    positifs = training_set[training_set["label"] == 1]
    negatifs = training_set[training_set["label"] == 0]
    n_neg = min(N_NEGATIFS_ECHANTILLON, len(negatifs))
    echantillon = pd.concat([positifs, negatifs.sample(n=n_neg, random_state=42)])
    echantillon = echantillon.sample(frac=1, random_state=42)  # melange

    print(f"\nEchantillon pour LazyPredict : {len(echantillon):,} lignes "
          f"({len(positifs):,} structuring/smurfing + {n_neg:,} normales echantillonnees "
          f"sur {len(negatifs):,} disponibles).")
    print("Le modele final choisi sera re-entraine sur les donnees completes avec detect_structuring.py.\n")

    X = echantillon[FEATURE_COLUMNS]
    y = echantillon["label"]

    # Meme decoupage train/test que dans detect_structuring.py, pour comparer equitablement
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.3, random_state=42, stratify=y
    )

    print(f"\nComparaison d'ALGORITHMES sur UNE seule cible fixe (structuring/smurfing) :")
    print(f"{len(X_train)} lignes d'entrainement, {len(X_test)} de test, {len(FEATURE_COLUMNS)} features...")
    print("(peut prendre plusieurs minutes selon le nombre de lignes)\n")

    clf = LazyClassifier(verbose=0, ignore_warnings=True, custom_metric=None)
    models, predictions = clf.fit(X_train, X_test, y_train, y_test)

    print("\n=== Classement complet (tries par Accuracy) ===")
    print(models.to_string())

    models.to_csv("lazypredict_benchmark.csv")
    print("\nExporte : lazypredict_benchmark.csv")
    print("\nRappel : sur des classes desequilibrees (peu de cas positifs), regarde")
    print("le F1 Score et le ROC AUC plutot que la seule Accuracy, qui peut etre")
    print("trompeuse si le modele se contente de predire la classe majoritaire.")

    generate_comparison_html(models)


def generate_comparison_html(models, top_n=15, out_path="lazypredict_comparison.html"):
    """Genere un petit dashboard HTML comparant les N meilleurs modeles (F1 Score),
    dans le meme style que dashboard.html, puisque LazyPredict n'a pas de vraie
    visualisation integree fiable (juste un tableau)."""
    import json
    sort_col = "F1 Score" if "F1 Score" in models.columns else models.columns[0]
    top = models.sort_values(sort_col, ascending=False).head(top_n)
    data = [{"name": idx, "value": round(float(row[sort_col]), 4)} for idx, row in top.iterrows()]

    html = f"""<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><title>Comparaison LazyPredict</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.js"></script>
<style>
  body {{ font-family: Arial, sans-serif; background: #F5F7FA; margin: 0; padding: 32px; }}
  h1 {{ font-family: Georgia, serif; color: #1B2A56; font-size: 24px; margin: 0 0 4px; }}
  .subtitle {{ color: #64748B; font-size: 13px; margin: 0 0 24px; }}
  .panel {{ background: white; border: 1px solid #E4E2DC; border-radius: 12px; padding: 24px; }}
  .chart-wrap {{ position: relative; height: {max(320, top_n * 32)}px; }}
  .fallback {{ font-size: 13px; color: #64748B; }}
</style></head><body>
  <h1>Comparaison des algorithmes (LazyPredict)</h1>
  <p class="subtitle">Top {top_n} modeles, tries par {sort_col} - detection structuring/smurfing</p>
  <div class="panel"><div class="chart-wrap"><canvas id="chart"></canvas></div></div>
<script>
const data = {json.dumps(data, ensure_ascii=False)};
try {{
  new Chart(document.getElementById('chart'), {{
    type: 'bar',
    data: {{ labels: data.map(d => d.name), datasets: [{{ data: data.map(d => d.value), backgroundColor: '#3E6B96', borderRadius: 4 }}] }},
    options: {{
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: {{ legend: {{ display: false }} }},
      scales: {{ x: {{ title: {{ display: true, text: "{sort_col}" }} }} }}
    }}
  }});
}} catch (e) {{
  document.querySelector('.chart-wrap').innerHTML = '<p class="fallback">' +
    data.map(d => `${{d.name}}: ${{d.value}}`).join('<br>') + '</p>';
}}
</script></body></html>"""
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"Visualisation generee : {out_path} (ouvre-le dans un navigateur)")


if __name__ == "__main__":
    main()
