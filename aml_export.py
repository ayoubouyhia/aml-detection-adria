"""
Couche de sortie 'pret pour ingestion' : schemas versionnes (JSON Schema, dictionnaire de
donnees, DDL PostgreSQL), exports plats (CSV, NDJSON, JSON, Parquet) et paquet d'ingestion
ZIP (3 tables relationnelles + manifeste avec empreintes SHA-256).

Le modele de sortie est volontairement NORMALISE en 3 tables (alerte / scenario / variable)
pour se charger directement dans une zone de staging de data engineering sans parsing JSON.
"""

import csv
import hashlib
import io
import json
import time
import zipfile

import aml_engine as E

SCHEMA_VERSION = E.SCHEMA_VERSION

RISK_LEVEL = {"eleve": "HIGH", "moyen": "MEDIUM"}
STATUS_CODE = {
    "nouveau": "NEW", "en_revue": "IN_REVIEW", "escalade": "ESCALATED",
    "confirme": "CONFIRMED", "faux_positif": "FALSE_POSITIVE",
}


def iso(ts):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(ts)) if ts else None


def _model_versions():
    return {m["code"]: m["model_version"] for m in E.model_info_public()}


# ---------------------------------------------------------------------------
# Tables normalisees
# ---------------------------------------------------------------------------
ALERT_COLS = ["schema_version", "alert_id", "run_id", "generated_at", "account_id", "risk_level", "risk_score",
              "severity_margin", "n_scenarios", "scenario_codes", "rule_codes", "primary_motive", "status",
              "assignee", "analyst_note", "updated_at", "ground_truth_label"]
SCENARIO_COLS = ["alert_id", "run_id", "account_id", "scenario_code", "scenario_label", "model_version",
                 "model_score", "decision_threshold", "severity_margin", "rule_codes", "motive"]
FEATURE_COLS = ["alert_id", "run_id", "account_id", "scenario_code", "feature_code", "feature_label", "feature_value"]


def build_tables(run, alerts):
    versions = _model_versions()
    a_rows, s_rows, f_rows = [], [], []
    generated = iso(run["created_at"])
    for a in alerts:
        codes = [E.MODELS[k]["code"] for k in a["scenarios"]]
        rule_codes = [E.RULES[r]["code"] for r in a["rules"] if r in E.RULES]
        first = a["scenarios"][0] if a["scenarios"] else None
        a_rows.append({
            "schema_version": SCHEMA_VERSION, "alert_id": a["alert_id"], "run_id": run["id"], "generated_at": generated,
            "account_id": a["compte"], "risk_level": RISK_LEVEL.get(a["niveau"], a["niveau"]),
            "risk_score": round(a["score_max"], 5), "severity_margin": round(a["marge"], 3),
            "n_scenarios": a["nb_modeles"], "scenario_codes": "|".join(codes), "rule_codes": "|".join(rule_codes),
            "primary_motive": a["motifs"].get(first, "") if first else "",
            "status": STATUS_CODE.get(a.get("status", "nouveau"), a.get("status")),
            "assignee": a.get("assignee") or "", "analyst_note": a.get("note") or "",
            "updated_at": iso(a.get("updated_at")), "ground_truth_label": a.get("label") if a.get("label") is not None else "",
        })
        for k in a["scenarios"]:
            m = E.MODELS[k]
            rc = [E.RULES[r]["code"] for r in a["rules"] if r in E.RULES and E.RULES[r]["model"] == k]
            s_rows.append({
                "alert_id": a["alert_id"], "run_id": run["id"], "account_id": a["compte"], "scenario_code": m["code"],
                "scenario_label": m["label"], "model_version": versions.get(m["code"]), "model_score": a["scores"].get(k),
                "decision_threshold": a["thresholds"].get(k), "severity_margin": round(E.marge_severite(a["scores"].get(k, 0), a["thresholds"].get(k, 1)), 3),
                "rule_codes": "|".join(rc), "motive": a["motifs"].get(k, ""),
            })
            for fcode, val in (a["features"].get(k) or {}).items():
                f_rows.append({
                    "alert_id": a["alert_id"], "run_id": run["id"], "account_id": a["compte"], "scenario_code": m["code"],
                    "feature_code": fcode, "feature_label": E.FEATURE_LABELS.get(fcode, fcode), "feature_value": val,
                })
    return a_rows, s_rows, f_rows


def to_csv(rows, cols):
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=cols, lineterminator="\n", extrasaction="ignore")
    w.writeheader()
    w.writerows(rows)
    return buf.getvalue()


def nested_records(run, alerts):
    """Enregistrements JSON imbriques (un objet par alerte) - conformes a ALERT_JSON_SCHEMA."""
    versions = _model_versions()
    out = []
    for a in alerts:
        scen = []
        for k in a["scenarios"]:
            m = E.MODELS[k]
            scen.append({
                "scenario_code": m["code"], "scenario_label": m["label"], "model_version": versions.get(m["code"]),
                "model_score": a["scores"].get(k), "decision_threshold": a["thresholds"].get(k),
                "motive": a["motifs"].get(k, ""),
                "rules": [{"code": E.RULES[r]["code"], "label": E.RULES[r]["label"], "reference": E.RULES[r]["reference"]}
                          for r in a["rules"] if r in E.RULES and E.RULES[r]["model"] == k],
                "features": [{"code": f, "label": E.FEATURE_LABELS.get(f, f), "value": v} for f, v in (a["features"].get(k) or {}).items()],
            })
        out.append({
            "schema_version": SCHEMA_VERSION, "alert_id": a["alert_id"], "run_id": run["id"], "generated_at": iso(run["created_at"]),
            "account_id": a["compte"], "risk_level": RISK_LEVEL.get(a["niveau"], a["niveau"]),
            "risk_score": round(a["score_max"], 5), "severity_margin": round(a["marge"], 3),
            "status": STATUS_CODE.get(a.get("status", "nouveau")), "assignee": a.get("assignee"),
            "analyst_note": a.get("note"), "scenarios": scen,
        })
    return out


def to_ndjson(records):
    return "\n".join(json.dumps(r, ensure_ascii=False) for r in records) + ("\n" if records else "")


def to_parquet_bytes(rows, cols):
    import pandas as pd
    buf = io.BytesIO()
    pd.DataFrame(rows, columns=cols).to_parquet(buf, index=False)
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Schemas / dictionnaires
# ---------------------------------------------------------------------------
ALERT_JSON_SCHEMA = {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "$id": "https://aml.adria.local/schemas/alert-v1.json",
    "title": "AML Alert", "type": "object",
    "required": ["schema_version", "alert_id", "run_id", "generated_at", "account_id", "risk_level", "risk_score", "scenarios"],
    "properties": {
        "schema_version": {"type": "string", "const": SCHEMA_VERSION},
        "alert_id": {"type": "string", "description": "Identifiant unique et stable de l'alerte"},
        "run_id": {"type": "string", "description": "Identifiant du lot de scoring (traçabilité)"},
        "generated_at": {"type": "string", "format": "date-time"},
        "account_id": {"type": "string", "description": "Compte émetteur alerté"},
        "risk_level": {"type": "string", "enum": ["HIGH", "MEDIUM"]},
        "risk_score": {"type": "number", "minimum": 0, "maximum": 1, "description": "Score maximal parmi les scénarios déclenchés"},
        "severity_margin": {"type": "number", "minimum": 0, "maximum": 1, "description": "Dépassement normalisé du seuil de décision"},
        "status": {"type": "string", "enum": list(STATUS_CODE.values())},
        "assignee": {"type": ["string", "null"]},
        "analyst_note": {"type": ["string", "null"]},
        "scenarios": {"type": "array", "minItems": 1, "items": {
            "type": "object", "required": ["scenario_code", "model_score", "decision_threshold"],
            "properties": {
                "scenario_code": {"type": "string", "enum": [m["code"] for m in E.MODELS.values()]},
                "scenario_label": {"type": "string"}, "model_version": {"type": "string"},
                "model_score": {"type": "number"}, "decision_threshold": {"type": "number"},
                "motive": {"type": "string"},
                "rules": {"type": "array", "items": {"type": "object", "properties": {
                    "code": {"type": "string"}, "label": {"type": "string"}, "reference": {"type": "string"}}}},
                "features": {"type": "array", "items": {"type": "object", "properties": {
                    "code": {"type": "string"}, "label": {"type": "string"}, "value": {"type": "number"}}}},
            }}},
    },
}

OUTPUT_DICTIONARY = {
    "alerts": [
        ("schema_version", "string", "Version du schéma de sortie"),
        ("alert_id", "string (PK)", "Identifiant unique de l'alerte"),
        ("run_id", "string", "Lot de scoring d'origine"),
        ("generated_at", "timestamp UTC", "Date de génération (ISO 8601)"),
        ("account_id", "string", "Compte émetteur alerté"),
        ("risk_level", "enum HIGH|MEDIUM", "Niveau de risque : HIGH si ≥ 2 scénarios ou marge ≥ 0,5"),
        ("risk_score", "decimal(6,5)", "Score max des scénarios déclenchés (0-1)"),
        ("severity_margin", "decimal(4,3)", "Dépassement normalisé du seuil (0 = juste au-dessus, 1 = score max)"),
        ("n_scenarios", "int", "Nombre de scénarios déclenchés"),
        ("scenario_codes", "string (|)", "Codes de scénarios séparés par |"),
        ("rule_codes", "string (|)", "Règles métier déclenchées (R1…R12, RM1, RM2)"),
        ("primary_motive", "string", "Motif en langage naturel du 1er scénario"),
        ("status", "enum", "NEW|IN_REVIEW|ESCALATED|CONFIRMED|FALSE_POSITIVE"),
        ("assignee", "string", "Analyste assigné"),
        ("analyst_note", "string", "Commentaire de l'analyste"),
        ("updated_at", "timestamp UTC", "Dernière mise à jour du statut"),
        ("ground_truth_label", "int|null", "Étiquette 0/1 si fournie dans le fichier source"),
    ],
    "alert_scenarios": [
        ("alert_id", "string (FK)", "Alerte"), ("run_id", "string", "Lot"), ("account_id", "string", "Compte"),
        ("scenario_code", "enum", "STRUCTURING_SMURFING | CASH_INTENSIVE | NETWORK"),
        ("scenario_label", "string", "Libellé du scénario"), ("model_version", "string", "Version (hash) du modèle"),
        ("model_score", "decimal(6,5)", "Score du modèle pour ce compte"), ("decision_threshold", "decimal(6,5)", "Seuil de décision appliqué"),
        ("severity_margin", "decimal(4,3)", "Marge de sévérité du scénario"), ("rule_codes", "string (|)", "Règles déclenchées"),
        ("motive", "string", "Motif déterministe"),
    ],
    "alert_features": [
        ("alert_id", "string (FK)", "Alerte"), ("run_id", "string", "Lot"), ("account_id", "string", "Compte"),
        ("scenario_code", "enum", "Scénario"), ("feature_code", "string", "Code technique de la variable"),
        ("feature_label", "string", "Libellé lisible"), ("feature_value", "double", "Valeur calculée"),
    ],
}

INPUT_DICTIONARY = [
    {"field": f[1], "key": f[0], "required": f[2], "type": f[4], "description": f[3]} for f in E.CANONICAL_FIELDS
]

DDL_POSTGRESQL = """-- Schéma de staging AML v{v} (PostgreSQL) - généré par le système AML
CREATE TABLE IF NOT EXISTS aml_alert (
    alert_id         VARCHAR(64) PRIMARY KEY,
    schema_version   VARCHAR(8)  NOT NULL,
    run_id           VARCHAR(64) NOT NULL,
    generated_at     TIMESTAMPTZ NOT NULL,
    account_id       VARCHAR(64) NOT NULL,
    risk_level       VARCHAR(8)  NOT NULL CHECK (risk_level IN ('HIGH','MEDIUM')),
    risk_score       NUMERIC(6,5) NOT NULL,
    severity_margin  NUMERIC(4,3),
    n_scenarios      SMALLINT,
    scenario_codes   TEXT,
    rule_codes       TEXT,
    primary_motive   TEXT,
    status           VARCHAR(16) NOT NULL DEFAULT 'NEW',
    assignee         VARCHAR(64),
    analyst_note     TEXT,
    updated_at       TIMESTAMPTZ,
    ground_truth_label SMALLINT
);
CREATE INDEX IF NOT EXISTS ix_aml_alert_account ON aml_alert(account_id);
CREATE INDEX IF NOT EXISTS ix_aml_alert_run ON aml_alert(run_id);

CREATE TABLE IF NOT EXISTS aml_alert_scenario (
    alert_id           VARCHAR(64) NOT NULL REFERENCES aml_alert(alert_id),
    run_id             VARCHAR(64) NOT NULL,
    account_id         VARCHAR(64) NOT NULL,
    scenario_code      VARCHAR(32) NOT NULL,
    scenario_label     VARCHAR(64),
    model_version      VARCHAR(64),
    model_score        NUMERIC(6,5) NOT NULL,
    decision_threshold NUMERIC(6,5) NOT NULL,
    severity_margin    NUMERIC(4,3),
    rule_codes         TEXT,
    motive             TEXT,
    PRIMARY KEY (alert_id, scenario_code)
);

CREATE TABLE IF NOT EXISTS aml_alert_feature (
    alert_id      VARCHAR(64) NOT NULL REFERENCES aml_alert(alert_id),
    run_id        VARCHAR(64) NOT NULL,
    account_id    VARCHAR(64) NOT NULL,
    scenario_code VARCHAR(32) NOT NULL,
    feature_code  VARCHAR(96) NOT NULL,
    feature_label VARCHAR(128),
    feature_value DOUBLE PRECISION,
    PRIMARY KEY (alert_id, scenario_code, feature_code)
);

-- Chargement (exemple psql, depuis le paquet d'ingestion) :
-- \\copy aml_alert FROM 'alerts.csv' CSV HEADER
-- \\copy aml_alert_scenario FROM 'alert_scenarios.csv' CSV HEADER
-- \\copy aml_alert_feature FROM 'alert_features.csv' CSV HEADER
""".format(v=SCHEMA_VERSION)


def transaction_template_csv():
    cols = [f[1] for f in E.CANONICAL_FIELDS if f[0] not in ("label", "typology")]
    example = ["2026-01-15 10:32:00", "MA0001234567", "MA0007654321", "9500.00", "Cash Deposit", "Morocco", "Morocco", "Moroccan dirham", "Moroccan dirham", "TX-000001"]
    return ",".join(cols) + "\n" + ",".join(example) + "\n"


# ---------------------------------------------------------------------------
# Paquet d'ingestion
# ---------------------------------------------------------------------------
def _sha(b):
    return hashlib.sha256(b).hexdigest()


def build_package(run, alerts):
    a_rows, s_rows, f_rows = build_tables(run, alerts)
    files = {
        "alerts.csv": to_csv(a_rows, ALERT_COLS).encode("utf-8"),
        "alert_scenarios.csv": to_csv(s_rows, SCENARIO_COLS).encode("utf-8"),
        "alert_features.csv": to_csv(f_rows, FEATURE_COLS).encode("utf-8"),
        "alerts.ndjson": to_ndjson(nested_records(run, alerts)).encode("utf-8"),
        "schema_alert.json": json.dumps(ALERT_JSON_SCHEMA, ensure_ascii=False, indent=2).encode("utf-8"),
        "ddl_postgresql.sql": DDL_POSTGRESQL.encode("utf-8"),
        "data_dictionary.json": json.dumps({"output": {t: [{"field": a, "type": b, "description": c} for a, b, c in cols]
                                                        for t, cols in OUTPUT_DICTIONARY.items()},
                                            "input": INPUT_DICTIONARY}, ensure_ascii=False, indent=2).encode("utf-8"),
    }
    rows = {"alerts.csv": len(a_rows), "alert_scenarios.csv": len(s_rows), "alert_features.csv": len(f_rows), "alerts.ndjson": len(alerts)}
    manifest = {
        "package_format": "aml-ingestion-package", "schema_version": SCHEMA_VERSION,
        "generated_at": iso(time.time()), "encoding": "UTF-8", "csv": {"delimiter": ",", "quote": "\"", "decimal": ".", "header": True, "null": ""},
        "run": {"run_id": run["id"], "created_at": iso(run["created_at"]), "source_file": run.get("filename"),
                "input_sha256": run.get("input_sha256"), "n_rows": run.get("n_rows"), "n_accounts": run.get("n_accounts"),
                "n_alerts": run.get("n_alerts"), "n_high_risk": run.get("n_high"), "options": run.get("options"),
                "input_mapping": run.get("mapping")},
        "models": E.model_info_public() and [{"scenario_code": m["code"], "model_version": m["model_version"], "algorithm": m["algorithm"],
                                              "decision_threshold": m["threshold"], "validation": m["validation"]} for m in E.model_info_public()],
        "files": [{"name": n, "bytes": len(b), "sha256": _sha(b), "rows": rows.get(n)} for n, b in files.items()],
    }
    files["manifest.json"] = json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8")
    readme = (
        f"Paquet d'ingestion AML - run {run['id']}\n\n"
        "1. Vérifier l'intégrité : comparer les SHA-256 de manifest.json.\n"
        "2. Créer les tables : ddl_postgresql.sql.\n"
        "3. Charger : alerts.csv -> aml_alert, alert_scenarios.csv -> aml_alert_scenario, alert_features.csv -> aml_alert_feature.\n"
        "4. alerts.ndjson : même contenu au format JSON imbriqué (une alerte par ligne) pour un bus d'événements / data lake.\n"
        "5. schema_alert.json : JSON Schema (draft 2020-12) pour valider chaque enregistrement.\n"
        "6. data_dictionary.json : dictionnaire de données (sortie et entrée).\n"
    )
    files["README.txt"] = readme.encode("utf-8")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n in ["README.txt", "manifest.json", *[k for k in files if k not in ("README.txt", "manifest.json")]]:
            z.writestr(n, files[n])
    return buf.getvalue()


def openapi_spec(base_url=""):
    err = {"description": "Erreur", "content": {"application/json": {"schema": {"type": "object", "properties": {"error": {"type": "string"}}}}}}
    return {
        "openapi": "3.0.3",
        "info": {"title": "AML Scoring API", "version": SCHEMA_VERSION,
                 "description": "API d'ingestion et de scoring AML (3 modèles orchestrés). Authentification : en-tête X-API-Key si AML_API_KEY est défini côté serveur."},
        "servers": [{"url": base_url or "/"}],
        "components": {"securitySchemes": {"ApiKey": {"type": "apiKey", "in": "header", "name": "X-API-Key"}}},
        "security": [{"ApiKey": []}],
        "paths": {
            "/api/v1/score": {"post": {
                "summary": "Scorer un lot de transactions (fichier ou JSON)",
                "description": "multipart : champ 'file' (CSV/XLSX) + 'mapping' (JSON, optionnel, sinon auto-détecté) + 'options' (JSON). JSON : {transactions:[…], mapping?, options?}. wait=true attend la fin du run.",
                "parameters": [{"name": "wait", "in": "query", "schema": {"type": "boolean", "default": True}},
                               {"name": "profile", "in": "query", "schema": {"type": "string"}, "description": "Nom d'un profil de mapping enregistré"}],
                "responses": {"200": {"description": "Run terminé"}, "202": {"description": "Job accepté"}, "400": err}}},
            "/api/v1/jobs/{job_id}": {"get": {"summary": "Statut d'un job de scoring", "parameters": [{"name": "job_id", "in": "path", "required": True, "schema": {"type": "string"}}], "responses": {"200": {"description": "Statut et progression"}}}},
            "/api/v1/runs": {"get": {"summary": "Lister les runs", "responses": {"200": {"description": "Liste"}}}},
            "/api/v1/runs/{run_id}": {"get": {"summary": "Détail d'un run (résumé, qualité, performance)", "parameters": [{"name": "run_id", "in": "path", "required": True, "schema": {"type": "string"}}], "responses": {"200": {"description": "Run"}}}},
            "/api/v1/runs/{run_id}/alerts": {"get": {"summary": "Alertes d'un run (filtrables, paginées)", "parameters": [
                {"name": "run_id", "in": "path", "required": True, "schema": {"type": "string"}},
                {"name": "risk_level", "in": "query", "schema": {"type": "string", "enum": ["eleve", "moyen"]}},
                {"name": "limit", "in": "query", "schema": {"type": "integer"}}, {"name": "offset", "in": "query", "schema": {"type": "integer"}}],
                "responses": {"200": {"description": "Alertes"}}}},
            "/api/v1/runs/{run_id}/export": {"get": {"summary": "Export d'un run", "parameters": [
                {"name": "run_id", "in": "path", "required": True, "schema": {"type": "string"}},
                {"name": "format", "in": "query", "schema": {"type": "string", "enum": ["package", "json", "ndjson", "csv", "csv_scenarios", "csv_features", "parquet"]}}],
                "responses": {"200": {"description": "Fichier"}}}},
            "/api/v1/schema/alert": {"get": {"summary": "JSON Schema de l'alerte (v1)", "responses": {"200": {"description": "JSON Schema"}}}},
            "/api/v1/schema/transaction": {"get": {"summary": "Dictionnaire de données du schéma d'entrée canonique", "responses": {"200": {"description": "Dictionnaire"}}}},
            "/api/v1/schema/ddl": {"get": {"summary": "DDL PostgreSQL des tables de staging", "responses": {"200": {"description": "SQL"}}}},
            "/api/v1/templates/transactions.csv": {"get": {"summary": "Gabarit CSV d'entrée", "responses": {"200": {"description": "CSV"}}}},
            "/api/v1/health": {"get": {"summary": "Santé du service et des modèles", "security": [], "responses": {"200": {"description": "OK"}}}},
        },
    }
