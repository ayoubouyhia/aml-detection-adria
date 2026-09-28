# Détection AML — Adria Business & Technology

Prototype de détection du blanchiment de capitaux par apprentissage automatique, réalisé dans le cadre d'un stage de fin d'année (EMSI). Trois détecteurs indépendants (structuring/smurfing, cash-intensif, réseau/graphe), orchestrés dans un dashboard unifié avec une API de scoring pour tester n'importe quel fichier de transactions.

**Ce que c'est** : une preuve de faisabilité technique, validée par split temporel out-of-time sur un jeu de données synthétique (SAML-D). **Ce que ce n'est pas** : un système prêt pour la production — pas de données bancaires réelles, authentification et rôles minimalistes (variables d'environnement), SQLite, serveur Flask. Voir `rapport_stage.docx` (chapitre Conclusion) pour le détail des limites assumées.

## Structure du dépôt

```
detect_structuring.py      Pipeline structuring/smurfing (règles R1-R4, RM1, modèle XGBoost)
detect_cash_intensif.py    Pipeline cash-intensif (règles R5-R8, seuils CGI marocain)
detect_reseau.py           Pipeline analyse de réseau (règles R9-R12, RM2, NetworkX)
app.py                     Serveur Flask : plateforme AML (interface + API v1)
aml_engine.py / aml_store.py / aml_export.py   Moteur, persistance, exports d'ingestion
static/                    Interface web
generate_dashboard.py      Génère dashboard.html à partir des metrics*.json/alerts*.json
business_value.py          Traduit les métriques en charge opérationnelle (alertes/jour)
score_transaction.py       Scoring CLI d'un compte unique, sans passer par le dashboard

rapport_assets/            Génération du rapport de stage (docx-js) -> rapport_stage.docx
slides_assets/             Génération des supports PowerPoint (pptxgenjs)
shared_assets/             Logo EMSI (réutilisé par le rapport et les slides)
test_files/                Générateurs de CSV synthétiques pour tester le scorer
charts/                    Graphiques statiques (matplotlib) utilisés dans rapport/slides
```

## Prérequis

- Python 3.10+ avec `pandas`, `numpy`, `scikit-learn`, `xgboost`, `networkx`, `joblib`, `flask`, `tqdm`
- Node.js 18+ (uniquement pour régénérer le rapport et les slides)
- Le fichier [SAML-D](https://www.kaggle.com/datasets/berkanoztas/synthetic-transaction-monitoring-dataset-aml) (`SAML-D.csv`, ~950 Mo) — **non versionné**, à télécharger et placer à la racine du dépôt avant de lancer les pipelines d'entraînement
- Optionnel : `GEMINI_API_KEY` (clé gratuite sur aistudio.google.com) pour les explications LLM du dashboard hors-ligne — sans clé, des explications de secours (templates) sont utilisées

## Lancer les pipelines (entraînement)

Chaque script est autonome et produit un `metrics_*.json`, un `alerts_*.json` et un `model_*.joblib` :

```bash
python3 detect_structuring.py
python3 detect_cash_intensif.py
python3 detect_reseau.py
```

## Générer le dashboard hors-ligne (avec explications LLM)

```bash
export GEMINI_API_KEY="ta_cle"   # optionnel
python3 generate_dashboard.py
```

Produit `dashboard.html`, consultable directement (double-clic), avec les alertes prioritaires de chaque prototype déjà expliquées.

## Plateforme AML (interface SaaS + API)

```bash
python3 app.py          # puis http://127.0.0.1:5000
```

Nécessite que les 3 pipelines aient tourné au moins une fois (fichiers `model_*.joblib` présents). L'ancien dashboard statique reste disponible sur `/legacy`.

| Module | Rôle |
|---|---|
| `static/` | Interface web (vue d'ensemble, nouveau scoring, alertes, monitoring, historique, modèles, intégration) |
| `aml_engine.py` | Moteur : détection de format, **mapping vers le schéma canonique**, contrôle qualité, orchestration des 3 modèles, évaluation, statistiques de surveillance |
| `aml_store.py` | Persistance SQLite (`data/aml.db`) : runs, alertes, journal d'audit, jobs, profils de mapping |
| `aml_export.py` | Sorties prêtes pour l'ingestion : JSON Schema, DDL PostgreSQL, CSV/NDJSON/Parquet, paquet ZIP avec manifeste SHA-256, OpenAPI |
| `app.py` | Routes (interface + API `/api/...` et API versionnée `/api/v1/...`) |

**Pour l'analyste data** : import CSV/Excel de toute taille (séparateur/encodage détectés, écriture disque par blocs), mapping des colonnes avec confiance et profils réutilisables, score de qualité des données, seuils par modèle réglables + simulateur de seuil sur la distribution des scores, exécution asynchrone avec progression, comparaison de runs, file d'alertes filtrable avec workflow (nouveau → en revue → escaladé / confirmé / faux positif), dossier d'investigation (règles déclenchées + références réglementaires, position des variables dans la population, frise et réseau de contreparties, journal d'audit, dossier imprimable).

**Monitoring des modèles** : débit, latence, taux d'alerte et qualité des données par run ; dérive (PSI) des scores et des variables vs run précédent ou run de référence ; précision « terrain » calculée en direct à partir des décisions des analystes ; sur un fichier étiqueté (colonne 0/1), précision, rappel, ROC et PR mesurés.

**Ingestion bancaire / data engineering** : paquet d'ingestion (`alerts.csv`, `alert_scenarios.csv`, `alert_features.csv`, `alerts.ndjson`, `schema_alert.json`, `ddl_postgresql.sql`, `data_dictionary.json`, `manifest.json`), API `POST /api/v1/score` (fichier ou JSON), webhook signé HMAC de fin de run.

Variables d'environnement (toutes optionnelles) : `AML_USERS` (`nom:motdepasse:role,…`, role = `analyste` ou `manager`, active la connexion), `AML_API_KEY` (exigée en en-tête `X-API-Key` sur `/api/v1/*`), `AML_SECRET_KEY`, `AML_DATA_DIR`, `AML_WEBHOOK_URL`, `AML_WEBHOOK_SECRET`. Sans `AML_USERS`, l'application est en mode ouvert (démo).

Fichiers de test prêts à l'emploi dans `test_files/` (dont un fichier multi-scénarios et des fichiers étiquetés) ; bouton « Lancer la démo » dans l'interface. Pour les très gros fichiers via l'API, utiliser `?wait=false` puis interroger `/api/v1/jobs/{id}`.

## Régénérer le rapport et les slides

```bash
cd rapport_assets && npm install && node index.js      # -> ../rapport_stage.docx
cd ../slides_assets && npm install
node build_deck.js               # -> soutenance_AML.pptx (support technique détaillé)
node build_feasibility.js        # -> faisabilite_tuteur.pptx (point tuteur)
node build_soutenance_emsi.js    # -> soutenance_EMSI.pptx (soutenance officielle, plan EMSI)
```

Ces trois decks ont des usages distincts — ne pas les fusionner.

## Résultats (split temporel out-of-time)

| Prototype | Précision | Rappel | Alertes générées |
|---|---|---|---|
| Structuring/Smurfing | 74,8% | 50,1% | 563 |
| Cash-intensif | 73,8% | 35,3% | 344 |
| Réseau/Graphe | 98,9% | 54,1% | 657 |

Chiffres exacts et méthodologie complète dans `rapport_stage.docx`.
