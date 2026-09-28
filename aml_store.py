"""
Persistance SQLite du systeme AML : runs de scoring, alertes, journal d'audit, jobs
asynchrones, profils de mapping, parametres.

Choix delibere : SQLite (module standard, zero dependance, un seul fichier) plutot qu'un
SGBD externe - suffisant pour le prototype et multi-process (gunicorn) grace au mode WAL.
Le schema est volontairement proche de ce qu'une banque ingererait (cf aml_export.DDL).
"""

import json
import os
import sqlite3
import threading
import time
import uuid
import zlib
from contextlib import contextmanager

DATA_DIR = os.environ.get("AML_DATA_DIR", os.path.join(os.path.dirname(os.path.abspath(__file__)), "data"))
UPLOAD_DIR = os.path.join(DATA_DIR, "uploads")
DB_PATH = os.path.join(DATA_DIR, "aml.db")
os.makedirs(UPLOAD_DIR, exist_ok=True)

_local = threading.local()

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    created_at REAL NOT NULL,
    finished_at REAL,
    filename TEXT,
    input_sha256 TEXT,
    source TEXT,
    created_by TEXT,
    status TEXT,
    n_rows INTEGER, n_rows_valid INTEGER, n_accounts INTEGER,
    n_alerts INTEGER, n_high INTEGER,
    duration_s REAL,
    is_baseline INTEGER DEFAULT 0,
    options TEXT, mapping TEXT, quality TEXT, summary TEXT, timings TEXT,
    evaluation TEXT, hist TEXT, samples BLOB
);
CREATE TABLE IF NOT EXISTS alerts (
    alert_id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    compte TEXT NOT NULL,
    niveau TEXT, nb_modeles INTEGER, score_max REAL, marge REAL,
    scenarios TEXT, scores TEXT, motifs TEXT, features TEXT, rules TEXT, thresholds TEXT,
    tx TEXT,
    status TEXT DEFAULT 'nouveau',
    assignee TEXT,
    note TEXT,
    updated_at REAL,
    label INTEGER
);
CREATE INDEX IF NOT EXISTS ix_alerts_run ON alerts(run_id);
CREATE INDEX IF NOT EXISTS ix_alerts_compte ON alerts(compte);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts REAL NOT NULL,
    user TEXT,
    entity_type TEXT,
    entity_id TEXT,
    action TEXT,
    detail TEXT
);
CREATE INDEX IF NOT EXISTS ix_events_entity ON events(entity_type, entity_id);
CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    created_at REAL, updated_at REAL,
    status TEXT, stage TEXT, progress REAL, message TEXT,
    run_id TEXT, error TEXT
);
CREATE TABLE IF NOT EXISTS mapping_profiles (
    name TEXT PRIMARY KEY,
    created_at REAL, created_by TEXT,
    mapping TEXT
);
CREATE TABLE IF NOT EXISTS uploads (
    id TEXT PRIMARY KEY,
    created_at REAL,
    filename TEXT,
    path TEXT,
    size INTEGER,
    meta TEXT
);
"""


def conn():
    c = getattr(_local, "conn", None)
    if c is None:
        c = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA journal_mode=WAL")
        c.execute("PRAGMA synchronous=NORMAL")
        c.executescript(SCHEMA)
        _local.conn = c
    return c


@contextmanager
def tx():
    c = conn()
    try:
        yield c
        c.commit()
    except Exception:
        c.rollback()
        raise


def _j(v):
    return json.dumps(v, ensure_ascii=False, default=str)


def _uj(s, default=None):
    if s is None:
        return default
    try:
        return json.loads(s)
    except (TypeError, ValueError):
        return default


def new_id(prefix):
    return f"{prefix}-{time.strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:4]}"


# --------------------------------------------------------------------------- audit
def log_event(user, entity_type, entity_id, action, detail=None):
    with tx() as c:
        c.execute(
            "INSERT INTO events (ts, user, entity_type, entity_id, action, detail) VALUES (?,?,?,?,?,?)",
            (time.time(), user, entity_type, entity_id, action, _j(detail or {})),
        )


def list_events(entity_type=None, entity_id=None, limit=100):
    q, args = "SELECT * FROM events", []
    conds = []
    if entity_type:
        conds.append("entity_type=?"); args.append(entity_type)
    if entity_id:
        conds.append("entity_id=?"); args.append(entity_id)
    if conds:
        q += " WHERE " + " AND ".join(conds)
    q += " ORDER BY id DESC LIMIT ?"
    args.append(limit)
    return [
        {"id": r["id"], "ts": r["ts"], "user": r["user"], "entity_type": r["entity_type"],
         "entity_id": r["entity_id"], "action": r["action"], "detail": _uj(r["detail"], {})}
        for r in conn().execute(q, args)
    ]


# --------------------------------------------------------------------------- jobs
def job_create():
    jid = new_id("J")
    now = time.time()
    with tx() as c:
        c.execute("INSERT INTO jobs (id, created_at, updated_at, status, stage, progress, message) VALUES (?,?,?,?,?,?,?)",
                  (jid, now, now, "queued", "queued", 0.0, "En file d'attente"))
    return jid


def job_update(jid, **kw):
    kw["updated_at"] = time.time()
    cols = ", ".join(f"{k}=?" for k in kw)
    with tx() as c:
        c.execute(f"UPDATE jobs SET {cols} WHERE id=?", [*kw.values(), jid])


def job_get(jid):
    r = conn().execute("SELECT * FROM jobs WHERE id=?", (jid,)).fetchone()
    return dict(r) if r else None


# --------------------------------------------------------------------------- uploads
def upload_save(upload_id, filename, path, size, meta):
    with tx() as c:
        c.execute("INSERT OR REPLACE INTO uploads (id, created_at, filename, path, size, meta) VALUES (?,?,?,?,?,?)",
                  (upload_id, time.time(), filename, path, size, _j(meta)))


def upload_get(upload_id):
    r = conn().execute("SELECT * FROM uploads WHERE id=?", (upload_id,)).fetchone()
    if not r:
        return None
    d = dict(r)
    d["meta"] = _uj(d["meta"], {})
    return d


def upload_delete(upload_id):
    u = upload_get(upload_id)
    if u:
        try:
            os.remove(u["path"])
        except OSError:
            pass
        with tx() as c:
            c.execute("DELETE FROM uploads WHERE id=?", (upload_id,))


def cleanup_uploads(max_age_h=24):
    cutoff = time.time() - max_age_h * 3600
    for r in conn().execute("SELECT id FROM uploads WHERE created_at<?", (cutoff,)).fetchall():
        upload_delete(r["id"])


# --------------------------------------------------------------------------- runs
def run_insert(run):
    """run : dict avec les champs de la table ; les blocs JSON sont serialises ici."""
    r = dict(run)
    for k in ("options", "mapping", "quality", "summary", "timings", "evaluation", "hist"):
        r[k] = _j(r.get(k)) if r.get(k) is not None else None
    if r.get("samples") is not None:
        r["samples"] = zlib.compress(_j(r["samples"]).encode("utf-8"), 6)
    cols = ", ".join(r)
    marks = ", ".join("?" for _ in r)
    with tx() as c:
        c.execute(f"INSERT OR REPLACE INTO runs ({cols}) VALUES ({marks})", list(r.values()))


def _run_row(r, with_heavy=False):
    if r is None:
        return None
    d = dict(r)
    for k in ("options", "mapping", "quality", "summary", "timings", "evaluation", "hist"):
        d[k] = _uj(d.get(k))
    if with_heavy and d.get("samples"):
        d["samples"] = _uj(zlib.decompress(d["samples"]).decode("utf-8"))
    else:
        d.pop("samples", None)
    return d


def run_get(run_id, with_samples=False):
    return _run_row(conn().execute("SELECT * FROM runs WHERE id=?", (run_id,)).fetchone(), with_samples)


def run_list(limit=100):
    rows = conn().execute("SELECT * FROM runs ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
    return [_run_row(r) for r in rows]


def run_latest():
    r = conn().execute("SELECT * FROM runs WHERE status='done' ORDER BY created_at DESC LIMIT 1").fetchone()
    return _run_row(r)


def run_baseline():
    r = conn().execute("SELECT * FROM runs WHERE is_baseline=1 AND status='done' ORDER BY created_at DESC LIMIT 1").fetchone()
    return _run_row(r)


def run_set_baseline(run_id):
    with tx() as c:
        c.execute("UPDATE runs SET is_baseline=0")
        c.execute("UPDATE runs SET is_baseline=1 WHERE id=?", (run_id,))


def run_delete(run_id):
    with tx() as c:
        c.execute("DELETE FROM alerts WHERE run_id=?", (run_id,))
        c.execute("DELETE FROM runs WHERE id=?", (run_id,))


# --------------------------------------------------------------------------- alerts
ALERT_JSON = ("scenarios", "scores", "motifs", "features", "rules", "thresholds", "tx")


def alerts_insert_many(run_id, alerts):
    rows = []
    for i, a in enumerate(alerts, 1):
        rows.append((
            a["alert_id"], run_id, a["compte"], a["niveau"], a["nb_modeles"], a["score_max"], a["marge"],
            _j(a["scenarios"]), _j(a["scores"]), _j(a["motifs"]), _j(a["features"]), _j(a["rules"]),
            _j(a["thresholds"]), _j(a.get("tx", [])), "nouveau", None, None, time.time(), a.get("label"),
        ))
    with tx() as c:
        c.executemany(
            "INSERT OR REPLACE INTO alerts (alert_id, run_id, compte, niveau, nb_modeles, score_max, marge, scenarios,"
            " scores, motifs, features, rules, thresholds, tx, status, assignee, note, updated_at, label)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", rows)


def _alert_row(r, with_tx=False):
    d = dict(r)
    for k in ALERT_JSON:
        d[k] = _uj(d.get(k), [] if k in ("scenarios", "rules", "tx") else {})
    if not with_tx:
        d.pop("tx", None)
    return d


SORTS = {
    "risque": "(niveau='eleve') DESC, nb_modeles DESC, marge DESC",
    "score": "score_max DESC",
    "marge": "marge DESC",
    "compte": "compte ASC",
    "recent": "updated_at DESC",
}


def alerts_query(run_id, niveau=None, scenario=None, status=None, search=None, min_score=None,
                 rule=None, sort="risque", offset=0, limit=50, with_tx=False):
    conds, args = ["run_id=?"], [run_id]
    if niveau:
        conds.append("niveau=?"); args.append(niveau)
    if status:
        sts = status.split(",")
        conds.append("status IN (%s)" % ",".join("?" * len(sts))); args.extend(sts)
    if scenario:
        conds.append("scenarios LIKE ?"); args.append(f'%"{scenario}"%')
    if rule:
        conds.append("rules LIKE ?"); args.append(f'%"{rule}"%')
    if search:
        conds.append("compte LIKE ?"); args.append(f"%{search}%")
    if min_score is not None:
        conds.append("score_max>=?"); args.append(float(min_score))
    where = " AND ".join(conds)
    total = conn().execute(f"SELECT COUNT(*) FROM alerts WHERE {where}", args).fetchone()[0]
    order = SORTS.get(sort, SORTS["risque"])
    rows = conn().execute(f"SELECT * FROM alerts WHERE {where} ORDER BY {order} LIMIT ? OFFSET ?", [*args, limit, offset]).fetchall()
    return total, [_alert_row(r, with_tx) for r in rows]


def alerts_all(run_id):
    rows = conn().execute("SELECT * FROM alerts WHERE run_id=? ORDER BY (niveau='eleve') DESC, nb_modeles DESC, marge DESC", (run_id,)).fetchall()
    return [_alert_row(r) for r in rows]


def alert_get(alert_id):
    r = conn().execute("SELECT * FROM alerts WHERE alert_id=?", (alert_id,)).fetchone()
    return _alert_row(r, with_tx=True) if r else None


def alert_update(alert_id, status=None, assignee=None, note=None):
    sets, args = [], []
    if status is not None:
        sets.append("status=?"); args.append(status)
    if assignee is not None:
        sets.append("assignee=?"); args.append(assignee or None)
    if note is not None:
        sets.append("note=?"); args.append(note)
    if not sets:
        return
    sets.append("updated_at=?"); args.append(time.time())
    with tx() as c:
        c.execute(f"UPDATE alerts SET {', '.join(sets)} WHERE alert_id=?", [*args, alert_id])


def alerts_status_counts(run_id=None):
    if run_id:
        rows = conn().execute("SELECT status, COUNT(*) n FROM alerts WHERE run_id=? GROUP BY status", (run_id,))
    else:
        rows = conn().execute("SELECT status, COUNT(*) n FROM alerts GROUP BY status")
    return {r["status"]: r["n"] for r in rows}


def feedback_by_scenario():
    """Decisions analystes agregees par scenario : base de la precision 'vivante' du modele
    (confirme/escalade vs faux positif), le seul retour terrain disponible sans etiquettes."""
    out = {}
    for r in conn().execute("SELECT scenarios, status FROM alerts WHERE status IN ('confirme','escalade','faux_positif')"):
        for sc in _uj(r["scenarios"], []):
            d = out.setdefault(sc, {"vrai": 0, "faux": 0})
            if r["status"] == "faux_positif":
                d["faux"] += 1
            else:
                d["vrai"] += 1
    return out


# --------------------------------------------------------------------------- mapping profiles
def profile_save(name, mapping, user):
    with tx() as c:
        c.execute("INSERT OR REPLACE INTO mapping_profiles (name, created_at, created_by, mapping) VALUES (?,?,?,?)",
                  (name, time.time(), user, _j(mapping)))


def profile_list():
    return [{"name": r["name"], "created_at": r["created_at"], "created_by": r["created_by"], "mapping": _uj(r["mapping"], {})}
            for r in conn().execute("SELECT * FROM mapping_profiles ORDER BY created_at DESC")]


def profile_get(name):
    r = conn().execute("SELECT * FROM mapping_profiles WHERE name=?", (name,)).fetchone()
    return {"name": r["name"], "mapping": _uj(r["mapping"], {})} if r else None


def profile_delete(name):
    with tx() as c:
        c.execute("DELETE FROM mapping_profiles WHERE name=?", (name,))
