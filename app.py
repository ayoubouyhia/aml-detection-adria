"""
Plateforme AML - serveur (API + interface SaaS)
=================================================

Sert l'application web (static/index.html) et expose l'API :
  - ingestion (upload, detection de format, mapping, controle qualite),
  - scoring asynchrone des 3 modeles deja entraines (orchestration, seuils reglables),
  - gestion des alertes (workflow analyste, audit),
  - surveillance des modeles (performance, derive, retour terrain),
  - exports prets pour l'ingestion bancaire (paquet ZIP, CSV, NDJSON, Parquet, JSON Schema, DDL).

USAGE :
  python3 app.py            puis http://127.0.0.1:5000

VARIABLES D'ENVIRONNEMENT (toutes optionnelles) :
  AML_USERS       "nom:motdepasse:role,..." (role = analyste|manager) - active la connexion
  AML_API_KEY     cle exigee dans l'en-tete X-API-Key pour /api/v1/*
  AML_SECRET_KEY  secret de session Flask
  AML_DATA_DIR    dossier de donnees (base SQLite, fichiers importes)
  AML_WEBHOOK_URL / AML_WEBHOOK_SECRET   notification POST a la fin de chaque run (signee HMAC)

PREREQUIS : les 3 pipelines ont deja tourne (model_*.joblib presents) - ce serveur ne fait
que CHARGER des modeles existants, jamais les creer.
"""

import hashlib
import hmac
import io
import json
import os
import secrets
import shutil
import threading
import time
import traceback
import urllib.request

import numpy as np
import pandas as pd
from flask import Flask, Response, abort, jsonify, request, send_file, send_from_directory, session

import aml_engine as E
import aml_export as X
import aml_store as S

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
APP_VERSION = "2.0"
START_TIME = time.time()

app = Flask(__name__, static_folder=os.path.join(BASE_DIR, "static"), static_url_path="/static")
app.secret_key = os.environ.get("AML_SECRET_KEY") or secrets.token_hex(16)
app.config["MAX_CONTENT_LENGTH"] = None  # aucune limite de taille : les fichiers sont ecrits sur disque par blocs
app.config["JSON_AS_ASCII"] = False

STATUSES = ["nouveau", "en_revue", "escalade", "confirme", "faux_positif"]


# ---------------------------------------------------------------------------
# Authentification (optionnelle) et roles
# ---------------------------------------------------------------------------
def _users():
    users = {}
    for item in filter(None, (os.environ.get("AML_USERS") or "").split(",")):
        parts = item.split(":")
        if len(parts) >= 2:
            users[parts[0].strip()] = {"password": parts[1], "role": (parts[2].strip() if len(parts) > 2 else "analyste")}
    return users


USERS = _users()
API_KEY = os.environ.get("AML_API_KEY")
AUTH_ENABLED = bool(USERS)


def current_user():
    if not AUTH_ENABLED:
        return {"name": "Analyste (démo)", "role": "manager"}
    if "user" in session:
        return {"name": session["user"], "role": USERS.get(session["user"], {}).get("role", "analyste")}
    return None


def _api_key_ok():
    key = request.headers.get("X-API-Key") or request.args.get("api_key")
    return bool(API_KEY) and key and hmac.compare_digest(key, API_KEY)


PUBLIC = {"/api/config", "/api/auth/login", "/api/auth/logout", "/api/health", "/api/v1/health", "/api/v1/openapi.json"}


@app.before_request
def guard():
    path = request.path
    if not path.startswith("/api/") or path in PUBLIC:
        return None
    if path.startswith("/api/v1/") and API_KEY:
        if _api_key_ok() or current_user():
            return None
        return jsonify({"error": "Clé API invalide ou manquante (en-tête X-API-Key)."}), 401
    if current_user() is None:
        return jsonify({"error": "Authentification requise."}), 401
    return None


def require_manager():
    u = current_user()
    if not u or u["role"] != "manager":
        abort(403, description="Action réservée au rôle manager.")


@app.errorhandler(403)
def _403(e):
    return jsonify({"error": e.description}), 403


def actor():
    u = current_user()
    if u:
        return u["name"]
    return "api-key" if _api_key_ok() else "anonyme"


def both(rule, **kw):
    """Enregistre la meme vue sur /api/... et /api/v1/... (API versionnee stable)."""
    def deco(fn):
        app.add_url_rule("/api" + rule, endpoint=fn.__name__ + "_ui", view_func=fn, **kw)
        app.add_url_rule("/api/v1" + rule, endpoint=fn.__name__ + "_v1", view_func=fn, **kw)
        return fn
    return deco


# ---------------------------------------------------------------------------
# Pages et configuration
# ---------------------------------------------------------------------------
@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.route("/legacy")
def legacy():
    return send_file(os.path.join(BASE_DIR, "dashboard.html"))


@app.route("/api/config")
def api_config():
    u = current_user()
    return jsonify({
        "app": "AML Platform", "version": APP_VERSION, "tenant": os.environ.get("AML_TENANT", "Adria Business & Technology"),
        "auth_enabled": AUTH_ENABLED, "user": u, "api_key_required": bool(API_KEY),
        "statuses": STATUSES, "schema_version": E.SCHEMA_VERSION,
        "webhook_configured": bool(os.environ.get("AML_WEBHOOK_URL")),
    })


@app.route("/api/auth/login", methods=["POST"])
def api_login():
    body = request.get_json(silent=True) or {}
    name, pwd = body.get("username", ""), body.get("password", "")
    u = USERS.get(name)
    if not u or not hmac.compare_digest(u["password"], pwd):
        return jsonify({"error": "Identifiants invalides."}), 401
    session["user"] = name
    S.log_event(name, "auth", name, "login")
    return jsonify({"user": {"name": name, "role": u["role"]}})


@app.route("/api/auth/logout", methods=["POST"])
def api_logout():
    session.pop("user", None)
    return jsonify({"ok": True})


@app.route("/api/health")
@app.route("/api/v1/health")
def api_health():
    checks = {}
    for k, m in E.MODELS.items():
        checks[k] = os.path.exists(os.path.join(BASE_DIR, m["model_path"]))
    try:
        S.conn().execute("SELECT 1")
        db_ok = True
    except Exception:
        db_ok = False
    ok = all(checks.values()) and db_ok
    return jsonify({"status": "ok" if ok else "degraded", "models_loaded": checks, "database": db_ok,
                    "uptime_s": round(time.time() - START_TIME), "version": APP_VERSION}), (200 if ok else 503)


@app.route("/api/models")
def api_models():
    bv = E._load_json("business_value.json")
    return jsonify({"models": E.model_info_public(), "rules": [{"key": k, **v} for k, v in E.RULES.items()], "business_value": bv})


# ---------------------------------------------------------------------------
# Upload, detection de format, mapping
# ---------------------------------------------------------------------------
def _count_lines(path):
    n = 0
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 22), b""):
            n += chunk.count(b"\n")
    return max(n - 1, 0)


def _sample_inspect(upload, mapping, nrows=100_000):
    df = E.read_table(upload["path"], upload["meta"], nrows=nrows)
    try:
        canon, quality = E.normalize(df, mapping)
        return {"ok": True, "quality": quality}
    except ValueError as e:
        return {"ok": False, "error": str(e)}


def _distinct_values(df, col, limit=40):
    if not col or col not in df.columns:
        return []
    vc = df[col].astype(str).str.strip().value_counts().head(limit)
    return [{"value": k, "count": int(v)} for k, v in vc.items()]


@app.route("/api/uploads", methods=["POST"])
def api_upload():
    f = request.files.get("file")
    if f is None or not f.filename:
        return jsonify({"error": "Aucun fichier reçu."}), 400
    S.cleanup_uploads()
    uid = S.new_id("U")
    ext = os.path.splitext(f.filename)[1].lower() or ".csv"
    path = os.path.join(S.UPLOAD_DIR, uid + ext)
    f.save(path)  # ecriture par blocs sur disque : taille illimitee
    size = os.path.getsize(path)
    try:
        meta = E.sniff_file(path)
        df = E.read_table(path, meta, nrows=100_000)
        if df.shape[1] < 3:
            raise ValueError("Moins de 3 colonnes détectées : vérifiez le séparateur du fichier.")
        det = E.detect_mapping(df)
        mapping = E.default_mapping_from_detection(det)
        n_rows = _count_lines(path) if meta["kind"] == "csv" else len(E.read_table(path, meta))
        meta["n_rows"] = n_rows
        S.upload_save(uid, f.filename, path, size, meta)
        upload = S.upload_get(uid)
        insp = _sample_inspect(upload, mapping)
        pt_col = mapping["columns"].get("payment_type")
        S.log_event(actor(), "upload", uid, "upload", {"filename": f.filename, "bytes": size, "rows": n_rows})
        return jsonify({
            "upload_id": uid, "filename": f.filename, "size": size, "n_rows": n_rows, "meta": meta,
            "columns": list(df.columns), "preview": df.head(12).fillna("").to_dict("records"),
            "detection": det, "mapping": mapping, "inspect": insp,
            "payment_type_values": _distinct_values(df, pt_col),
            "canonical_fields": [{"key": c[0], "column": c[1], "required": c[2], "description": c[3]} for c in E.CANONICAL_FIELDS],
            "profiles": S.profile_list(),
        })
    except Exception as e:
        try:
            os.remove(path)
        except OSError:
            pass
        traceback.print_exc()
        return jsonify({"error": f"Fichier illisible : {e}"}), 400


@app.route("/api/uploads/<uid>/inspect", methods=["POST"])
def api_upload_inspect(uid):
    upload = S.upload_get(uid)
    if not upload:
        return jsonify({"error": "Import introuvable (expiré ?)."}), 404
    mapping = (request.get_json(silent=True) or {}).get("mapping") or {}
    out = _sample_inspect(upload, mapping)
    df = E.read_table(upload["path"], upload["meta"], nrows=50_000)
    out["payment_type_values"] = _distinct_values(df, (mapping.get("columns") or {}).get("payment_type"))
    return jsonify(out)


# ---------------------------------------------------------------------------
# Runs (scoring asynchrone)
# ---------------------------------------------------------------------------
def _notify_webhook(run):
    url = os.environ.get("AML_WEBHOOK_URL")
    if not url or not url.lower().startswith(("http://", "https://")):
        return
    payload = json.dumps({"event": "aml.run.completed", "run_id": run["id"], "n_alerts": run["n_alerts"],
                          "n_high_risk": run["n_high"], "n_rows": run["n_rows"], "created_at": X.iso(run["created_at"])}).encode()
    headers = {"Content-Type": "application/json"}
    secret = os.environ.get("AML_WEBHOOK_SECRET")
    if secret:
        headers["X-AML-Signature"] = "sha256=" + hmac.new(secret.encode(), payload, hashlib.sha256).hexdigest()
    try:
        urllib.request.urlopen(urllib.request.Request(url, data=payload, headers=headers, method="POST"), timeout=5)
        S.log_event("system", "run", run["id"], "webhook_sent", {"url": url})
    except Exception as e:
        S.log_event("system", "run", run["id"], "webhook_failed", {"error": str(e)})


def _execute_run(job_id, upload, mapping, options, user, source):
    run_id = S.new_id("R")
    t0 = time.time()

    def progress(stage, pct, msg=""):
        S.job_update(job_id, status="running", stage=stage, progress=round(pct, 3), message=msg)

    try:
        progress("lecture", 0.02, "Lecture du fichier")
        df = E.read_table(upload["path"], upload["meta"])
        sha = E.file_sha256(upload["path"])
        result, alerts = E.run_scoring(df, mapping, options, progress, run_id=run_id)
        result["options"]["upload_id"] = upload["id"]
        S.run_insert({
            "id": run_id, "created_at": t0, "finished_at": time.time(), "filename": upload["filename"], "input_sha256": sha,
            "source": source, "created_by": user, "status": "done",
            "n_rows": result["n_rows"], "n_rows_valid": result["n_rows_valid"], "n_accounts": result["n_accounts"],
            "n_alerts": result["n_alerts"], "n_high": result["n_high"], "duration_s": result["duration_s"],
            "options": result["options"], "mapping": mapping, "quality": result["quality"], "summary": result["summary"],
            "timings": result["timings"], "evaluation": result["evaluation"], "hist": result["hist"], "samples": result["samples"],
        })
        S.alerts_insert_many(run_id, alerts)
        S.log_event(user, "run", run_id, "run_completed", {"alerts": result["n_alerts"], "high": result["n_high"], "rows": result["n_rows"], "duration_s": result["duration_s"], "source": source})
        S.job_update(job_id, status="done", stage="done", progress=1.0, message="Terminé", run_id=run_id)
        threading.Thread(target=_notify_webhook, args=(S.run_get(run_id),), daemon=True).start()
    except Exception as e:
        traceback.print_exc()
        S.log_event(user, "run", run_id, "run_failed", {"error": str(e)})
        S.job_update(job_id, status="error", stage="error", message=str(e), error=str(e))


def _start_job(upload, mapping, options, source="ui"):
    jid = S.job_create()
    threading.Thread(target=_execute_run, args=(jid, upload, mapping, options, actor(), source), daemon=True).start()
    return jid


def _clean_options(o):
    o = o or {}
    models = [m for m in (o.get("models") or list(E.MODELS)) if m in E.MODELS]
    thr = {k: float(v) for k, v in (o.get("thresholds") or {}).items() if k in E.MODELS and v is not None}
    for k, v in thr.items():
        if not 0 < v <= 1:
            raise ValueError(f"Seuil invalide pour {k} : {v} (attendu entre 0 et 1).")
    marge = float(o.get("marge_risque_eleve", 0.5))
    return {"models": models, "thresholds": thr, "marge_risque_eleve": marge}


@app.route("/api/runs", methods=["POST"])
def api_run_create():
    body = request.get_json(silent=True) or {}
    upload = S.upload_get(body.get("upload_id", ""))
    if not upload:
        return jsonify({"error": "Import introuvable (expiré ?). Réimportez le fichier."}), 404
    try:
        options = _clean_options(body.get("options"))
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    mapping = body.get("mapping") or {}
    jid = _start_job(upload, mapping, options)
    return jsonify({"job_id": jid}), 202


@both("/jobs/<jid>")
def api_job(jid):
    j = S.job_get(jid)
    if not j:
        return jsonify({"error": "Job introuvable"}), 404
    return jsonify(j)


def _run_public(run, light=False):
    if not run:
        return None
    r = dict(run)
    r["can_rerun"] = bool(S.upload_get((r.get("options") or {}).get("upload_id", "")))
    r["status_counts"] = S.alerts_status_counts(r["id"])
    if light:
        for k in ("hist", "quality", "evaluation", "mapping", "timings"):
            r.pop(k, None)
    return r


@both("/runs")
def api_runs():
    return jsonify({"runs": [_run_public(r, light=True) for r in S.run_list(int(request.args.get("limit", 100)))]})


@both("/runs/<run_id>")
def api_run(run_id):
    r = S.run_get(run_id)
    if not r:
        return jsonify({"error": "Run introuvable"}), 404
    return jsonify(_run_public(r))


@app.route("/api/runs/<run_id>", methods=["DELETE"])
def api_run_delete(run_id):
    require_manager()
    S.run_delete(run_id)
    S.log_event(actor(), "run", run_id, "run_deleted")
    return jsonify({"ok": True})


@app.route("/api/runs/<run_id>/baseline", methods=["POST"])
def api_run_baseline(run_id):
    require_manager()
    if not S.run_get(run_id):
        return jsonify({"error": "Run introuvable"}), 404
    S.run_set_baseline(run_id)
    S.log_event(actor(), "run", run_id, "baseline_set")
    return jsonify({"ok": True})


@app.route("/api/runs/<run_id>/rerun", methods=["POST"])
def api_run_rerun(run_id):
    r = S.run_get(run_id)
    if not r:
        return jsonify({"error": "Run introuvable"}), 404
    upload = S.upload_get((r.get("options") or {}).get("upload_id", ""))
    if not upload:
        return jsonify({"error": "Le fichier source n'est plus disponible (conservé 24 h). Réimportez-le."}), 410
    body = request.get_json(silent=True) or {}
    try:
        options = _clean_options(body.get("options") or r["options"])
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    return jsonify({"job_id": _start_job(upload, r["mapping"], options)}), 202


def _alert_public(a):
    a = dict(a)
    a["scenario_labels"] = [E.MODELS[k]["label"] for k in a["scenarios"]]
    a["rule_details"] = [{"key": r, **E.RULES[r]} for r in a["rules"] if r in E.RULES]
    a["feature_labels"] = E.FEATURE_LABELS
    return a


@both("/runs/<run_id>/alerts")
def api_run_alerts(run_id):
    if not S.run_get(run_id):
        return jsonify({"error": "Run introuvable"}), 404
    q = request.args
    total, rows = S.alerts_query(
        run_id, niveau=q.get("risk_level") or q.get("niveau"), scenario=q.get("scenario"), status=q.get("status"),
        search=q.get("search"), min_score=q.get("min_score"), rule=q.get("rule"), sort=q.get("sort", "risque"),
        offset=int(q.get("offset", 0)), limit=min(int(q.get("limit", 50)), 1000),
    )
    for r in rows:
        r["scenario_labels"] = [E.MODELS[k]["label"] for k in r["scenarios"]]
    return jsonify({"total": total, "alerts": rows})


_samples_cache = {}


def _run_samples(run_id):
    if run_id not in _samples_cache:
        if len(_samples_cache) > 4:
            _samples_cache.pop(next(iter(_samples_cache)))
        r = S.run_get(run_id, with_samples=True)
        _samples_cache[run_id] = (r or {}).get("samples") or {}
    return _samples_cache[run_id]


def _feature_percentiles(alert):
    """Position de chaque variable de l'alerte dans la population du fichier scoré (echantillon
    conserve avec le run) : 'ce compte depasse 97 % des autres comptes' - lecture directe pour l'analyste."""
    samples, out = _run_samples(alert["run_id"]), {}
    for key, feats in (alert.get("features") or {}).items():
        pop = (samples.get(key) or {}).get("features") or {}
        out[key] = {}
        for f, v in feats.items():
            arr = pop.get(f)
            if arr:
                out[key][f] = round(100.0 * float(np.mean(np.asarray(arr) <= v)), 1)
    return out


@app.route("/api/alerts/<alert_id>")
def api_alert(alert_id):
    a = S.alert_get(alert_id)
    if not a:
        return jsonify({"error": "Alerte introuvable"}), 404
    out = _alert_public(a)
    out["percentiles"] = _feature_percentiles(a)
    out["events"] = S.list_events("alert", alert_id, 50)
    # historique du meme compte sur les autres runs
    hist = [
        {"alert_id": r["alert_id"], "run_id": r["run_id"], "niveau": r["niveau"], "status": r["status"], "score_max": r["score_max"]}
        for r in S.conn().execute("SELECT alert_id, run_id, niveau, status, score_max FROM alerts WHERE compte=? AND alert_id<>? ORDER BY updated_at DESC LIMIT 10", (a["compte"], alert_id))
    ]
    out["other_runs"] = hist
    return jsonify(out)


@app.route("/api/alerts/<alert_id>", methods=["PATCH"])
def api_alert_update(alert_id):
    a = S.alert_get(alert_id)
    if not a:
        return jsonify({"error": "Alerte introuvable"}), 404
    body = request.get_json(silent=True) or {}
    status = body.get("status")
    if status is not None and status not in STATUSES:
        return jsonify({"error": f"Statut invalide : {status}"}), 400
    S.alert_update(alert_id, status=status, assignee=body.get("assignee"), note=body.get("note"))
    detail = {k: body[k] for k in ("status", "assignee", "note") if k in body}
    if status and status != a["status"]:
        detail["from"] = a["status"]
    S.log_event(actor(), "alert", alert_id, "update", detail)
    return jsonify(_alert_public(S.alert_get(alert_id)))


@app.route("/api/alerts/bulk", methods=["POST"])
def api_alert_bulk():
    body = request.get_json(silent=True) or {}
    ids, status, assignee = body.get("ids") or [], body.get("status"), body.get("assignee")
    if status is not None and status not in STATUSES:
        return jsonify({"error": f"Statut invalide : {status}"}), 400
    for aid in ids:
        S.alert_update(aid, status=status, assignee=assignee)
        S.log_event(actor(), "alert", aid, "update", {"status": status, "assignee": assignee, "bulk": True})
    return jsonify({"updated": len(ids)})


@app.route("/api/runs/<a>/compare/<b>")
def api_compare(a, b):
    ra, rb = S.run_get(a), S.run_get(b)
    if not ra or not rb:
        return jsonify({"error": "Run introuvable"}), 404
    A = {x["compte"]: x for x in S.alerts_all(a)}
    B = {x["compte"]: x for x in S.alerts_all(b)}

    def brief(x):
        return {"alert_id": x["alert_id"], "compte": x["compte"], "niveau": x["niveau"], "score_max": x["score_max"], "scenarios": [E.MODELS[k]["label"] for k in x["scenarios"]]}
    return jsonify({
        "a": _run_public(ra, True), "b": _run_public(rb, True),
        "new": [brief(B[c]) for c in B if c not in A][:300],
        "resolved": [brief(A[c]) for c in A if c not in B][:300],
        "persistent": [{**brief(B[c]), "niveau_avant": A[c]["niveau"], "score_avant": A[c]["score_max"]} for c in B if c in A][:300],
        "counts": {"new": len([c for c in B if c not in A]), "resolved": len([c for c in A if c not in B]), "persistent": len([c for c in B if c in A])},
    })


# ---------------------------------------------------------------------------
# Exports (pret pour ingestion)
# ---------------------------------------------------------------------------
@both("/runs/<run_id>/export")
def api_export(run_id):
    run = S.run_get(run_id)
    if not run:
        return jsonify({"error": "Run introuvable"}), 404
    fmt = request.args.get("format", "package")
    alerts = S.alerts_all(run_id)
    if request.args.get("min_level") == "eleve":
        alerts = [a for a in alerts if a["niveau"] == "eleve"]
    S.log_event(actor(), "run", run_id, "export", {"format": fmt, "n_alerts": len(alerts)})
    a_rows, s_rows, f_rows = X.build_tables(run, alerts)
    base = f"aml_{run_id}"

    def attach(data, name, mime):
        return Response(data, mimetype=mime, headers={"Content-Disposition": f'attachment; filename="{name}"'})

    if fmt == "package":
        return attach(X.build_package(run, alerts), f"{base}_ingestion_package.zip", "application/zip")
    if fmt == "csv":
        return attach(X.to_csv(a_rows, X.ALERT_COLS), f"{base}_alerts.csv", "text/csv; charset=utf-8")
    if fmt == "csv_scenarios":
        return attach(X.to_csv(s_rows, X.SCENARIO_COLS), f"{base}_alert_scenarios.csv", "text/csv; charset=utf-8")
    if fmt == "csv_features":
        return attach(X.to_csv(f_rows, X.FEATURE_COLS), f"{base}_alert_features.csv", "text/csv; charset=utf-8")
    if fmt == "ndjson":
        return attach(X.to_ndjson(X.nested_records(run, alerts)), f"{base}_alerts.ndjson", "application/x-ndjson")
    if fmt == "json":
        return attach(json.dumps({"schema_version": X.SCHEMA_VERSION, "run_id": run_id, "alerts": X.nested_records(run, alerts)}, ensure_ascii=False, indent=2),
                      f"{base}_alerts.json", "application/json")
    if fmt == "parquet":
        try:
            return attach(X.to_parquet_bytes(a_rows, X.ALERT_COLS), f"{base}_alerts.parquet", "application/octet-stream")
        except ImportError:
            return jsonify({"error": "Parquet indisponible : installez pyarrow."}), 501
    return jsonify({"error": f"Format inconnu : {fmt}"}), 400


@both("/schema/alert")
def api_schema_alert():
    return jsonify(X.ALERT_JSON_SCHEMA)


@both("/schema/transaction")
def api_schema_tx():
    return jsonify({"schema_version": X.SCHEMA_VERSION, "input": X.INPUT_DICTIONARY,
                    "output": {t: [{"field": a, "type": b, "description": c} for a, b, c in cols] for t, cols in X.OUTPUT_DICTIONARY.items()}})


@both("/schema/ddl")
def api_schema_ddl():
    return Response(X.DDL_POSTGRESQL, mimetype="text/plain; charset=utf-8")


@both("/templates/transactions.csv")
def api_template():
    return Response(X.transaction_template_csv(), mimetype="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="transactions_template.csv"'})


@app.route("/api/v1/openapi.json")
def api_openapi():
    return jsonify(X.openapi_spec(request.host_url.rstrip("/")))


# --- profils de mapping ------------------------------------------------------
@app.route("/api/profiles", methods=["GET"])
def api_profiles():
    return jsonify({"profiles": S.profile_list()})


@app.route("/api/profiles", methods=["POST"])
def api_profile_save():
    body = request.get_json(silent=True) or {}
    name, mapping = (body.get("name") or "").strip(), body.get("mapping")
    if not name or not mapping:
        return jsonify({"error": "Nom et mapping requis."}), 400
    S.profile_save(name, mapping, actor())
    S.log_event(actor(), "mapping", name, "profile_saved")
    return jsonify({"ok": True})


@app.route("/api/profiles/<name>", methods=["DELETE"])
def api_profile_delete(name):
    require_manager()
    S.profile_delete(name)
    S.log_event(actor(), "mapping", name, "profile_deleted")
    return jsonify({"ok": True})


# ---------------------------------------------------------------------------
# API v1 : scoring direct (fichier ou JSON) pour l'integration systeme
# ---------------------------------------------------------------------------
@app.route("/api/v1/score", methods=["POST"])
def api_v1_score():
    wait = request.args.get("wait", "true").lower() != "false"
    try:
        if request.files.get("file") is not None:
            f = request.files["file"]
            uid = S.new_id("U")
            path = os.path.join(S.UPLOAD_DIR, uid + (os.path.splitext(f.filename)[1].lower() or ".csv"))
            f.save(path)
            filename = f.filename
            mapping = json.loads(request.form.get("mapping") or "null")
            options = _clean_options(json.loads(request.form.get("options") or "null"))
        else:
            body = request.get_json(silent=True) or {}
            txs = body.get("transactions")
            if not txs:
                return jsonify({"error": "Fournir un fichier (champ 'file') ou {\"transactions\": [...]}."}), 400
            uid = S.new_id("U")
            path = os.path.join(S.UPLOAD_DIR, uid + ".csv")
            pd.DataFrame(txs).to_csv(path, index=False)
            filename = body.get("filename", "api_payload.json")
            mapping = body.get("mapping")
            options = _clean_options(body.get("options"))
        meta = E.sniff_file(path)
        df_head = E.read_table(path, meta, nrows=5000)
        profile = request.args.get("profile")
        if profile:
            p = S.profile_get(profile)
            if not p:
                return jsonify({"error": f"Profil de mapping inconnu : {profile}"}), 404
            mapping = p["mapping"]
        if not mapping:
            mapping = E.default_mapping_from_detection(E.detect_mapping(df_head))
        S.upload_save(uid, filename, path, os.path.getsize(path), meta)
        upload = S.upload_get(uid)
    except (ValueError, json.JSONDecodeError) as e:
        return jsonify({"error": f"Requête invalide : {e}"}), 400
    jid = _start_job(upload, mapping, options, source="api")
    if not wait:
        return jsonify({"job_id": jid, "status_url": f"/api/v1/jobs/{jid}"}), 202
    while True:
        j = S.job_get(jid)
        if j["status"] in ("done", "error"):
            break
        time.sleep(0.2)
    if j["status"] == "error":
        return jsonify({"error": j["error"], "job_id": jid}), 422
    run = S.run_get(j["run_id"])
    return jsonify({"run_id": run["id"], "n_rows": run["n_rows"], "n_accounts": run["n_accounts"], "n_alerts": run["n_alerts"],
                    "n_high_risk": run["n_high"], "duration_s": run["duration_s"], "quality_score": (run["quality"] or {}).get("quality_score"),
                    "links": {"alerts": f"/api/v1/runs/{run['id']}/alerts", "export_package": f"/api/v1/runs/{run['id']}/export?format=package"}})


# ---------------------------------------------------------------------------
# Surveillance des modeles
# ---------------------------------------------------------------------------
def _drift_between(base_run, cur_run):
    b, c = S.run_get(base_run["id"], with_samples=True), S.run_get(cur_run["id"], with_samples=True)
    out = {}
    for key, cs in (c.get("samples") or {}).items():
        bs = (b.get("samples") or {}).get(key)
        if not bs:
            continue
        feats = []
        for f, vals in cs["features"].items():
            v = E.psi(bs["features"].get(f, []), vals)
            if v is not None:
                feats.append({"feature": f, "label": E.FEATURE_LABELS.get(f, f), "psi": round(v, 4)})
        feats.sort(key=lambda x: -x["psi"])
        out[key] = {"score_psi": (round(E.psi(bs["scores"], cs["scores"]), 4) if E.psi(bs["scores"], cs["scores"]) is not None else None), "features": feats}
    return out


def _psi_status(v):
    if v is None:
        return "na"
    return "alerte" if v >= 0.25 else "surveillance" if v >= 0.1 else "stable"


@app.route("/api/monitoring")
def api_monitoring():
    runs = [r for r in S.run_list(60) if r["status"] == "done"]
    series = []
    for r in reversed(runs[:30]):
        sm = (r.get("summary") or {})
        series.append({
            "id": r["id"], "created_at": r["created_at"], "n_rows": r["n_rows_valid"], "n_accounts": r["n_accounts"],
            "n_alerts": r["n_alerts"], "n_high": r["n_high"], "duration_s": r["duration_s"],
            "alert_rate_pct": sm.get("alert_rate_pct"), "rows_per_s": (r.get("timings") or {}).get("rows_per_s"),
            "by_scenario": sm.get("by_scenario"), "quality_score": (r.get("quality") or {}).get("quality_score"),
            "models": {k: {"n_alerts": v["n_alerts"], "score_mean": v["score_mean"], "score_p95": v["score_p95"]} for k, v in (sm.get("models") or {}).items()},
        })
    reference = {m["key"]: {"label": m["label"], "precision": m["precision"], "recall": m["recall"], "threshold": m["threshold"],
                            "model_version": m["model_version"], "trained_at": m["trained_at"]} for m in E.model_info_public()}
    fb = S.feedback_by_scenario()
    feedback = {}
    for k, m in E.MODELS.items():
        d = fb.get(k, {"vrai": 0, "faux": 0})
        n = d["vrai"] + d["faux"]
        prec = round(d["vrai"] / n, 3) if n else None
        ref_p = reference[k]["precision"]
        feedback[k] = {"label": m["label"], "vrai": d["vrai"], "faux": d["faux"], "n_reviewed": n, "precision_live": prec,
                       "precision_reference": ref_p, "delta": round(prec - ref_p, 3) if (prec is not None and ref_p is not None) else None}
    # performance mesuree sur les runs etiquetes
    labelled = []
    for r in reversed(runs[:30]):
        ev = r.get("evaluation")
        if ev:
            labelled.append({"id": r["id"], "created_at": r["created_at"], "system": ev.get("system"),
                             "models": {k: {"precision": v.get("precision"), "recall": v.get("recall"), "roc_auc": v.get("roc_auc"), "average_precision": v.get("average_precision")} for k, v in ev["models"].items()}})
    # derive
    drift, drift_ref = None, None
    if len(runs) >= 2:
        base = S.run_baseline()
        cur = runs[0]
        if base and base["id"] != cur["id"]:
            drift_ref = {"kind": "baseline", "run_id": base["id"]}
        else:
            base = runs[1]
            drift_ref = {"kind": "previous", "run_id": base["id"]}
        drift = _drift_between(base, cur)
        for k, d in drift.items():
            d["status"] = _psi_status(d["score_psi"])
            d["n_features_alert"] = sum(1 for f in d["features"] if f["psi"] >= 0.25)
            d["n_features_watch"] = sum(1 for f in d["features"] if 0.1 <= f["psi"] < 0.25)
    # statut global
    level = "stable"
    if drift:
        stats = [d["status"] for d in drift.values()] + ["alerte" if d["n_features_alert"] >= 3 else "stable" for d in drift.values()]
        level = "alerte" if "alerte" in stats else ("surveillance" if "surveillance" in stats else "stable")
    durations = [r["duration_s"] for r in runs[:10] if r["duration_s"]]
    system = {
        "uptime_s": round(time.time() - START_TIME), "n_runs": len(runs), "n_alerts_total": S.conn().execute("SELECT COUNT(*) FROM alerts").fetchone()[0],
        "last_run_at": runs[0]["created_at"] if runs else None,
        "avg_duration_s": round(sum(durations) / len(durations), 2) if durations else None,
        "avg_rows_per_s": round(float(np.mean([s["rows_per_s"] for s in series[-10:] if s["rows_per_s"]])), 1) if any(s["rows_per_s"] for s in series) else None,
        "db_size_mb": round(os.path.getsize(S.DB_PATH) / 1e6, 2) if os.path.exists(S.DB_PATH) else 0,
        "models_loaded": {k: os.path.exists(os.path.join(BASE_DIR, m["model_path"])) for k, m in E.MODELS.items()},
    }
    return jsonify({
        "health": level, "system": system, "series": series, "reference": reference, "feedback": feedback,
        "labelled": labelled, "drift": drift, "drift_reference": drift_ref,
        "workflow": S.alerts_status_counts(), "events": S.list_events(limit=15),
    })


@app.route("/api/events")
def api_events():
    return jsonify({"events": S.list_events(request.args.get("entity_type"), request.args.get("entity_id"), int(request.args.get("limit", 100)))})


@app.route("/api/overview")
def api_overview():
    latest = S.run_latest()
    runs = [r for r in S.run_list(20) if r["status"] == "done"]
    return jsonify({
        "latest": _run_public(latest) if latest else None,
        "trend": [{"id": r["id"], "created_at": r["created_at"], "n_alerts": r["n_alerts"], "n_high": r["n_high"], "n_accounts": r["n_accounts"]} for r in reversed(runs)],
        "workflow": S.alerts_status_counts(latest["id"]) if latest else {},
        "business_value": E._load_json("business_value.json"),
        "models": [{"key": m["key"], "label": m["label"], "precision": m["precision"], "recall": m["recall"], "threshold": m["threshold"]} for m in E.model_info_public()],
    })


@app.route("/api/demo", methods=["POST"])
def api_demo():
    """Lance un run sur le jeu de demonstration embarque (fichier multi-scenarios de test)."""
    src = os.path.join(BASE_DIR, "test_files", "test_full_scenarios.csv")
    if not os.path.exists(src):
        return jsonify({"error": "Jeu de démonstration introuvable."}), 404
    uid = S.new_id("U")
    path = os.path.join(S.UPLOAD_DIR, uid + ".csv")
    shutil.copyfile(src, path)
    meta = E.sniff_file(path)
    df = E.read_table(path, meta, nrows=5000)
    S.upload_save(uid, "demo_multi_scenarios.csv", path, os.path.getsize(path), meta)
    mapping = E.default_mapping_from_detection(E.detect_mapping(df))
    return jsonify({"job_id": _start_job(S.upload_get(uid), mapping, _clean_options({}))}), 202


# ---------------------------------------------------------------------------
# Compatibilite : ancien endpoint /api/score (une requete, reponse synchrone)
# ---------------------------------------------------------------------------
@app.route("/api/score", methods=["POST"])
def api_score_legacy():
    file = request.files.get("file")
    if file is None:
        return jsonify({"error": "Aucun fichier reçu"}), 400
    uid = S.new_id("U")
    path = os.path.join(S.UPLOAD_DIR, uid + (os.path.splitext(file.filename)[1].lower() or ".csv"))
    file.save(path)
    try:
        meta = E.sniff_file(path)
        df = E.read_table(path, meta)
        mapping = E.default_mapping_from_detection(E.detect_mapping(df.head(5000)))
        result, alerts = E.run_scoring(df, mapping, {}, run_id="R-direct")
    except Exception as e:
        return jsonify({"error": str(e)}), 400
    finally:
        try:
            os.remove(path)
        except OSError:
            pass
    out = []
    for a in alerts[:100]:
        out.append({
            "compte": a["compte"], "scores": a["scores"], "scenarios_declenches": [E.MODELS[k]["label"] for k in a["scenarios"]],
            "motifs": {E.MODELS[k]["label"]: v for k, v in a["motifs"].items()},
            "features": {E.MODELS[k]["label"]: {E.FEATURE_LABELS.get(f, f): v for f, v in fs.items()} for k, fs in a["features"].items()},
            "nb_modeles_alertes": a["nb_modeles"], "score_max": a["score_max"], "marge_severite_max": a["marge"], "niveau_risque": a["niveau"],
        })
    return jsonify({
        "model": "all", "model_label": "Les 3 modèles (orchestration)", "n_lignes": result["n_rows"], "n_comptes_total": result["n_accounts"],
        "n_alertes_total": result["n_alerts"], "n_comptes_haut_risque": result["n_high"],
        "seuils": {k: v["threshold"] for k, v in result["summary"]["models"].items()},
        "repartition_scenarios": [{"scenario": E.MODELS[k]["label"], "n": n, "pct": round(100 * n / result["n_alerts"], 1) if result["n_alerts"] else 0}
                                  for k, n in result["summary"]["by_scenario"].items()],
        "alertes": out,
    })


if __name__ == "__main__":
    # debug=True exposerait la console Werkzeug (execution de code arbitraire) - desactive par
    # defaut ; FLASK_DEBUG=1 le reactive explicitement en local.
    debug_mode = os.environ.get("FLASK_DEBUG") == "1"
    port = int(os.environ.get("PORT", 5000))
    print(f"Plateforme AML : http://127.0.0.1:{port}")
    app.run(debug=debug_mode, host="0.0.0.0", port=port, threaded=True)
