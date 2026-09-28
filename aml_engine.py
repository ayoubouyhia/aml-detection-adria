"""
Moteur de scoring AML : couche de mapping (donnees banque -> schema canonique), rapport de
qualite des donnees, orchestration des 3 modeles, evaluation (si etiquettes), statistiques
de surveillance (histogrammes, echantillons pour la derive).

Les 3 modeles et leurs regles ne sont PAS modifies : ce module ne fait que les appeler
(detect_structuring / detect_cash_intensif / detect_reseau) sur un DataFrame normalise au
schema canonique (noms de colonnes SAML-D), ce qui rend l'ingestion independante du format
d'export de la banque.
"""

import csv
import hashlib
import io
import json
import os
import re
import time
import unicodedata
import warnings

import joblib
import numpy as np
import pandas as pd

from detect_structuring import (
    add_threshold_flags, add_maroc_flag, compute_emitter_features, compute_receiver_features,
    apply_business_rules as apply_rules_struct, FEATURE_COLUMNS as FEATURES_STRUCT,
    MODEL_PATH as MODEL_PATH_STRUCT,
)
from detect_cash_intensif import (
    engineer_features as engineer_features_cash, apply_business_rules as apply_rules_cash,
    FEATURE_COLUMNS as FEATURES_CASH, MODEL_PATH as MODEL_PATH_CASH,
)
from detect_reseau import (
    build_graph_features, apply_business_rules as apply_rules_reseau,
    FEATURE_COLUMNS as FEATURES_RESEAU, MODEL_PATH as MODEL_PATH_RESEAU,
)
from generate_dashboard import FEATURE_LABELS

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SCHEMA_VERSION = "1.0"

# ---------------------------------------------------------------------------
# Catalogue des modeles et des regles
# ---------------------------------------------------------------------------
def _load_json(path):
    p = os.path.join(BASE_DIR, path)
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    return {}


MODELS = {
    "structuring": {
        "code": "STRUCTURING_SMURFING", "label": "Structuring & Smurfing",
        "model_path": MODEL_PATH_STRUCT, "features": FEATURES_STRUCT, "metrics_path": "metrics.json",
    },
    "cash_intensif": {
        "code": "CASH_INTENSIVE", "label": "Cash-intensif",
        "model_path": MODEL_PATH_CASH, "features": FEATURES_CASH, "metrics_path": "metrics_cash_intensif.json",
    },
    "reseau": {
        "code": "NETWORK", "label": "Réseau / Graphe",
        "model_path": MODEL_PATH_RESEAU, "features": FEATURES_RESEAU, "metrics_path": "metrics_reseau.json",
    },
}
for _k, _m in MODELS.items():
    _m["metrics"] = _load_json(_m["metrics_path"])
    _m["threshold"] = _m["metrics"].get("threshold_proba", 0.5)
LABEL_TO_KEY = {m["label"]: k for k, m in MODELS.items()}

RULES = {
    "R1_fractionnement": {"model": "structuring", "code": "R1", "label": "Fractionnement", "description": "≥ 3 transactions sous le seuil (80-99 %) en 7 jours", "reference": "MENAFATF, Biennial Typologies Report 2014, cas n°22 (Maroc)"},
    "R2_cumul_24h": {"model": "structuring", "code": "R2", "label": "Cumul proche du seuil (24 h)", "description": "Montant cumulé (tout type) supérieur au seuil sur 24 h", "reference": "Seuil de référence générique (non réglementaire marocain)"},
    "R3_hawala": {"model": "structuring", "code": "R3", "label": "Transfert alternatif (hawala)", "description": "Dépôt espèces suivi d'un virement sortant équivalent sous 48 h", "reference": "Typologie GAFI - systèmes de transfert alternatifs"},
    "R4_smurfing": {"model": "structuring", "code": "R4", "label": "Smurfing", "description": "≥ 3 émetteurs distincts vers un même bénéficiaire en 7 jours", "reference": "MENAFATF, Biennial Typologies Report 2014, cas n°22 (Maroc)"},
    "RM1_alt_transfert_maroc": {"model": "structuring", "code": "RM1", "label": "Transfert alternatif lié au Maroc", "description": "R3 restreinte aux opérations liées au Maroc (localisation ou devise)", "reference": "Bank Al-Maghrib, retours d'expérience LBC-FT (mars 2024)"},
    "R5_cash_jour": {"model": "cash_intensif", "code": "R5", "label": "Cumul espèces journalier", "description": "Cumul espèces > 5 000 DH sur 24 h", "reference": "CGI Art. 11-II / 106"},
    "R6_cash_mois": {"model": "cash_intensif", "code": "R6", "label": "Cumul espèces mensuel", "description": "Cumul espèces > 50 000 DH sur 30 jours", "reference": "CGI Art. 11-II / 106"},
    "R7_facture_cash": {"model": "cash_intensif", "code": "R7", "label": "Facture réglée en espèces", "description": "Opération espèces ≥ 20 000 DH (amende de 6 %)", "reference": "CGI Art. 193"},
    "R8_retraits_frequents": {"model": "cash_intensif", "code": "R8", "label": "Retraits espèces fréquents", "description": "≥ 3 retraits espèces en 7 jours", "reference": "Heuristique du prototype"},
    "R9_cycle": {"model": "reseau", "code": "R9", "label": "Cycle de transactions", "description": "Compte impliqué dans un cycle (composante fortement connexe)", "reference": "Heuristique du prototype (typologies GAFI)"},
    "R10_fan_in": {"model": "reseau", "code": "R10", "label": "Concentration de flux (fan-in)", "description": "≥ 10 émetteurs distincts vers ce compte", "reference": "Heuristique du prototype (typologies GAFI)"},
    "R11_reciprocite": {"model": "reseau", "code": "R11", "label": "Flux réciproques", "description": "Aller-retour avec au moins une contrepartie", "reference": "Heuristique du prototype"},
    "R12_ratio_extreme": {"model": "reseau", "code": "R12", "label": "Ratio entrant/sortant extrême", "description": "Ratio ≤ 0,15 ou ≥ 0,85", "reference": "Heuristique du prototype"},
    "RM2_structure_maroc": {"model": "reseau", "code": "RM2", "label": "Structure de réseau liée au Maroc", "description": "R9/R10/R12 avec exposition Maroc", "reference": "Bank Al-Maghrib, retours d'expérience LBC-FT (mars 2024)"},
}
RULES_BY_MODEL = {k: [r for r, v in RULES.items() if v["model"] == k] for k in MODELS}


def model_info_public():
    out = []
    for k, m in MODELS.items():
        mt = m["metrics"]
        path = os.path.join(BASE_DIR, m["model_path"])
        sha = hashlib.sha256(open(path, "rb").read()).hexdigest() if os.path.exists(path) else None
        out.append({
            "key": k, "code": m["code"], "label": m["label"],
            "model_version": f"{m['code'].lower()}-{sha[:8]}" if sha else None,
            "artifact": m["model_path"], "artifact_sha256": sha,
            "trained_at": time.strftime("%Y-%m-%d", time.localtime(os.path.getmtime(path))) if os.path.exists(path) else None,
            "algorithm": mt.get("model_name"),
            "threshold": m["threshold"],
            "validation": mt.get("validation"),
            "split_date": mt.get("split_date_coupure"),
            "test_period": [mt.get("test_date_debut"), mt.get("test_date_fin")],
            "n_test": mt.get("n_test"),
            "precision": mt.get("precision"), "recall": mt.get("recall"),
            "precision_default_05": mt.get("precision_seuil_defaut_0_5"), "recall_default_05": mt.get("recall_seuil_defaut_0_5"),
            "precision_rules": mt.get("precision_rules"), "recall_rules": mt.get("recall_rules"),
            "n_alerts_test": mt.get("n_alerts_model"),
            "features": [{"code": f, "label": FEATURE_LABELS.get(f, f)} for f in m["features"]],
            "rules": [{"key": r, **RULES[r]} for r in RULES_BY_MODEL[k]],
        })
    return out


# ---------------------------------------------------------------------------
# Schema canonique d'entree + detection automatique du mapping
# ---------------------------------------------------------------------------
CANONICAL_FIELDS = [
    # (cle, colonne canonique, requis, description, type)
    ("date", "Date", True, "Date (et heure) de l'opération", "datetime"),
    ("sender", "Sender_account", True, "Identifiant du compte émetteur (donneur d'ordre)", "string"),
    ("receiver", "Receiver_account", True, "Identifiant du compte bénéficiaire", "string"),
    ("amount", "Amount", True, "Montant de l'opération (devise unique, cf. Payment_currency)", "decimal"),
    ("payment_type", "Payment_type", False, "Type/mode d'opération (espèces, virement, carte, chèque…) - requis pour les règles espèces", "string"),
    ("sender_location", "Sender_bank_location", False, "Pays de la banque émettrice (active RM1/RM2)", "string"),
    ("receiver_location", "Receiver_bank_location", False, "Pays de la banque bénéficiaire (active RM1/RM2)", "string"),
    ("payment_currency", "Payment_currency", False, "Devise de l'opération émise", "string"),
    ("received_currency", "Received_currency", False, "Devise reçue", "string"),
    ("transaction_id", "Transaction_id", False, "Identifiant technique de la transaction (traçabilité)", "string"),
    ("label", "Is_laundering", False, "Étiquette 0/1 si disponible : active l'évaluation (ROC, précision, rappel)", "int"),
    ("typology", "Laundering_type", False, "Typologie connue si étiquetée (analyse par typologie)", "string"),
]
FIELD_KEYS = [f[0] for f in CANONICAL_FIELDS]
CANON_COL = {f[0]: f[1] for f in CANONICAL_FIELDS}
REQUIRED = [f[0] for f in CANONICAL_FIELDS if f[2]]

SYNONYMS = {
    "date": ["Date", "Timestamp", "Time", "date_operation", "date_op", "dateop", "date_valeur", "date_transaction", "transaction_date", "booking_date", "value_date", "datetime", "date_heure", "dt"],
    "sender": ["Sender_account", "Sender", "nameOrig", "Sender_Id", "compte_emetteur", "compte_donneur", "compte_debiteur", "compte_debit", "iban_emetteur", "rib_emetteur", "from_account", "account_from", "debit_account", "origin", "orig_account", "payer", "donneur_ordre"],
    "receiver": ["Receiver_account", "Receiver", "nameDest", "Receiver_Id", "compte_beneficiaire", "compte_crediteur", "compte_credit", "iban_beneficiaire", "rib_beneficiaire", "to_account", "account_to", "credit_account", "destination", "dest_account", "payee", "beneficiaire"],
    "amount": ["Amount", "Amount_paid", "montant", "montant_operation", "montant_dh", "mnt", "amount_mad", "value", "sum", "montant_transaction"],
    "payment_type": ["Payment_type", "Type", "type_operation", "type_transaction", "mode_paiement", "canal", "nature_operation", "payment_method", "transaction_type", "type_paiement", "moyen_paiement"],
    "sender_location": ["Sender_bank_location", "pays_emetteur", "pays_banque_emetteur", "sender_country", "origin_country"],
    "receiver_location": ["Receiver_bank_location", "pays_beneficiaire", "pays_banque_beneficiaire", "receiver_country", "destination_country"],
    "payment_currency": ["Payment_currency", "devise", "devise_emise", "currency", "currency_code", "devise_operation"],
    "received_currency": ["Received_currency", "devise_recue", "received_ccy", "devise_beneficiaire"],
    "transaction_id": ["Transaction_id", "transaction_id", "id", "id_transaction", "tx_id", "reference", "ref_operation", "num_operation"],
    "label": ["Is_laundering", "Is_suspicious", "isFraud", "is_fraud", "suspect", "etiquette", "label", "fraud"],
    "typology": ["Laundering_type", "Typology", "typologie", "Type_of_fraud", "fraud_type"],
}


def _norm(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]", "", s.lower())


def _looks_datetime(series):
    s = series.dropna().astype(str).head(200)
    if s.empty:
        return 0.0
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return _looks_datetime_inner(s)


def _looks_datetime_inner(s):
    return float(max(pd.to_datetime(s, errors="coerce").notna().mean(),
                     pd.to_datetime(s, errors="coerce", dayfirst=True).notna().mean()))


def _looks_numeric(series):
    s = series.dropna().astype(str).head(200).str.replace(r"[\s ]", "", regex=True).str.replace(",", ".", regex=False)
    if s.empty:
        return 0.0
    return float(pd.to_numeric(s, errors="coerce").notna().mean())


def detect_mapping(df):
    """Propose un mapping colonne source -> champ canonique avec un niveau de confiance et
    des alternatives (pour l'ecran de mapping). Les verifications de contenu (dates
    parsables, valeurs numeriques) departagent les noms ambigus."""
    cols = list(df.columns)
    lowered = {c.lower(): c for c in cols}
    normed = {}
    for c in cols:
        normed.setdefault(_norm(c), c)
    used, result = set(), {}
    order = ["date", "amount", "sender", "receiver", "payment_type", "sender_location", "receiver_location",
             "payment_currency", "received_currency", "transaction_id", "label", "typology"]
    for key in order:
        cands, best = [], None
        for syn in SYNONYMS[key]:
            for c in cols:
                if c in used:
                    continue
                conf = 0.0
                if c == syn:
                    conf = 1.0
                elif c.lower() == syn.lower():
                    conf = 0.95
                elif _norm(c) == _norm(syn):
                    conf = 0.85
                elif _norm(c).replace("emettrice", "emetteur") == _norm(syn):
                    conf = 0.8
                elif len(_norm(syn)) >= 5 and _norm(syn) in _norm(c):
                    conf = 0.6
                if conf:
                    cands.append((c, conf))
        seen, ranked = set(), []
        for c, conf in sorted(cands, key=lambda x: -x[1]):
            if c not in seen:
                seen.add(c)
                ranked.append((c, conf))
        # controle de contenu
        checked = []
        for c, conf in ranked:
            if (key == "date" and _looks_datetime(df[c]) < 0.6) or (key == "amount" and _looks_numeric(df[c]) < 0.6):
                # contenu douteux : un nom explicite reste propose (confiance faible), le controle qualite tranchera
                conf = max(conf * 0.4, 0.5) if conf >= 0.85 else conf * 0.4
            checked.append((c, conf))
        checked.sort(key=lambda x: -x[1])
        if checked and checked[0][1] >= 0.5:
            best = checked[0]
            used.add(best[0])
        result[key] = {
            "column": best[0] if best else None,
            "confidence": round(best[1], 2) if best else 0.0,
            "alternatives": [c for c, _ in checked[1:4]],
        }
    return result


def default_mapping_from_detection(det):
    return {
        "columns": {k: v["column"] for k, v in det.items() if v["column"]},
        "date_format": None, "dayfirst": False, "decimal_separator": "auto",
        "payment_type_map": {}, "cash_values": [], "default_payment_type": "Unknown",
    }


# ---------------------------------------------------------------------------
# Lecture de fichier (CSV avec delimiteur/encodage detectes, XLSX)
# ---------------------------------------------------------------------------
def sniff_file(path):
    ext = os.path.splitext(path)[1].lower()
    if ext in (".xlsx", ".xls"):
        return {"kind": "excel", "encoding": None, "delimiter": None}
    raw = open(path, "rb").read(65536)
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        enc, text = "latin-1", raw.decode("latin-1", errors="replace")
    try:
        delim = csv.Sniffer().sniff(text.split("\n", 1)[0] + "\n" + "\n".join(text.split("\n")[1:6]), delimiters=",;\t|").delimiter
    except csv.Error:
        head = text.split("\n", 1)[0]
        delim = max(",;\t|", key=head.count)
    return {"kind": "csv", "encoding": enc, "delimiter": delim}


def read_table(path, meta=None, nrows=None):
    meta = meta or sniff_file(path)
    if meta["kind"] == "excel":
        return pd.read_excel(path, dtype=str, nrows=nrows)
    return pd.read_csv(path, sep=meta["delimiter"], encoding=meta["encoding"], dtype=str, nrows=nrows,
                       skipinitialspace=True, on_bad_lines="skip", low_memory=False)


def file_sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


# ---------------------------------------------------------------------------
# Normalisation vers le schema canonique + qualite des donnees
# ---------------------------------------------------------------------------
def parse_amount(series, decimal="auto"):
    s = series.astype(str).str.replace(r"[\s ]", "", regex=True).str.replace(r"[^\d,.\-]", "", regex=True)
    if decimal == ",":
        dec_comma = pd.Series(True, index=s.index)
    elif decimal == ".":
        dec_comma = pd.Series(False, index=s.index)
    else:
        has_c, has_d = s.str.contains(","), s.str.contains(r"\.", regex=True)
        dec_comma = (has_c & ~has_d & s.str.contains(r",\d{1,2}$", regex=True)) | (has_c & has_d & (s.str.rfind(",") > s.str.rfind(".")))
    as_comma = s.str.replace(".", "", regex=False).str.replace(",", ".", regex=False)
    as_dot = s.str.replace(",", "", regex=False)
    return pd.to_numeric(as_comma.where(dec_comma, as_dot), errors="coerce")


def infer_dayfirst(series):
    """(jour_en_premier, ambigu) pour des dates de type 05/03/2026. Si un champ depasse 12 le
    sens est certain ; sinon le format europeen (JJ/MM) est retenu et l'ambiguite signalee."""
    m = series.dropna().astype(str).head(5000).str.extract(r"^\s*(\d{1,2})[/.\-](\d{1,2})[/.\-]\d{2,4}").dropna()
    if m.empty:
        return False, False
    if int(m[0].astype(int).max()) > 12:
        return True, False
    if int(m[1].astype(int).max()) > 12:
        return False, False
    return True, True


def parse_dates(series, fmt=None, dayfirst=False):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return _parse_dates(series, fmt, dayfirst)


def _parse_dates(series, fmt=None, dayfirst=False):
    if fmt:
        return pd.to_datetime(series, format=fmt, errors="coerce")
    out = pd.to_datetime(series, errors="coerce", dayfirst=dayfirst)
    if out.isna().mean() > 0.2 and series.notna().any():
        alt = pd.to_datetime(series, errors="coerce", format="mixed", dayfirst=dayfirst)
        if alt.notna().sum() > out.notna().sum():
            out = alt
    return out


def normalize(df_raw, mapping):
    """DataFrame source -> DataFrame canonique (noms SAML-D) + rapport de qualite.
    Leve ValueError si un champ requis n'est pas mappe."""
    cols_map = {k: v for k, v in (mapping.get("columns") or {}).items() if v}
    missing = [k for k in REQUIRED if k not in cols_map or cols_map[k] not in df_raw.columns]
    if missing:
        raise ValueError(
            "Champs obligatoires non mappés : " + ", ".join(CANON_COL[m] for m in missing)
            + f". Colonnes disponibles : {list(df_raw.columns)}"
        )
    n_raw = len(df_raw)
    out = pd.DataFrame(index=df_raw.index)
    issues, warnings = [], []

    dayfirst = bool(mapping.get("dayfirst", False))
    if not mapping.get("date_format") and not dayfirst:
        dayfirst, ambiguous = infer_dayfirst(df_raw[cols_map["date"]])
        if ambiguous:
            warnings.append("Format de date ambigu (JJ/MM ou MM/JJ) : interprété comme JJ/MM/AAAA. Précisez le format dans le mapping si ce n'est pas le cas.")
    out["Date"] = parse_dates(df_raw[cols_map["date"]], mapping.get("date_format"), dayfirst)
    out["Amount"] = parse_amount(df_raw[cols_map["amount"]], mapping.get("decimal_separator", "auto"))
    for key in ("sender", "receiver"):
        out[CANON_COL[key]] = df_raw[cols_map[key]].astype(str).str.strip()

    # type d'operation
    pt_src = cols_map.get("payment_type")
    if pt_src and pt_src in df_raw.columns:
        pt = df_raw[pt_src].astype(str).str.strip()
        ptm = mapping.get("payment_type_map") or {}
        if ptm:
            pt = pt.map(lambda v: ptm.get(v, v))
        cash_vals = set(mapping.get("cash_values") or [])
        if cash_vals:
            is_cash_src = df_raw[pt_src].astype(str).str.strip().isin(cash_vals)
            pt = pt.where(~(is_cash_src & ~pt.str.lower().str.contains("cash", na=False)), "Cash " + pt)
        out["Payment_type"] = pt
    else:
        out["Payment_type"] = mapping.get("default_payment_type", "Unknown")
        warnings.append("Aucune colonne « type d'opération » : les règles espèces (R5-R8, R3) ne pourront pas se déclencher.")
    for key in ("sender_location", "receiver_location", "payment_currency", "received_currency", "transaction_id", "typology"):
        src = cols_map.get(key)
        if src and src in df_raw.columns:
            out[CANON_COL[key]] = df_raw[src].astype(str).str.strip()
    if not (cols_map.get("sender_location") or cols_map.get("receiver_location") or cols_map.get("payment_currency") or cols_map.get("received_currency")):
        warnings.append("Aucune colonne pays/devise : les règles marocaines RM1/RM2 seront inactives.")
    if cols_map.get("label") and cols_map["label"] in df_raw.columns:
        out["Is_laundering"] = pd.to_numeric(df_raw[cols_map["label"]], errors="coerce").fillna(0).clip(0, 1).astype(int)
    out["Source_row"] = np.arange(2, n_raw + 2)

    # --- qualite
    bad_date = int(out["Date"].isna().sum())
    bad_amount = int(out["Amount"].isna().sum())
    empty_id = int(((out["Sender_account"].isin(["", "nan", "None"])) | (out["Receiver_account"].isin(["", "nan", "None"]))).sum())
    neg = int((out["Amount"] < 0).sum())
    zero = int((out["Amount"] == 0).sum())
    self_tx = int((out["Sender_account"] == out["Receiver_account"]).sum())
    dup = int(df_raw.duplicated().sum()) if n_raw <= 3_000_000 else None
    valid = out["Date"].notna() & out["Amount"].notna() & ~out["Sender_account"].isin(["", "nan", "None"]) & ~out["Receiver_account"].isin(["", "nan", "None"])
    out = out[valid].copy()
    out["Amount"] = out["Amount"].abs()
    out = out[out["Amount"] > 0]
    n_valid = len(out)
    if neg:
        warnings.append(f"{neg:,} montants négatifs convertis en valeur absolue.".replace(",", " "))
    if bad_date:
        issues.append(f"{bad_date:,} lignes avec date illisible écartées.".replace(",", " "))
    if bad_amount:
        issues.append(f"{bad_amount:,} lignes avec montant illisible écartées.".replace(",", " "))
    if empty_id:
        issues.append(f"{empty_id:,} lignes sans compte émetteur/bénéficiaire écartées.".replace(",", " "))
    if bad_date > 0.3 * n_raw:
        warnings.append("Plus de 30 % des dates sont illisibles : vérifiez le format de date dans le mapping.")

    null_rates = {}
    for key, src in cols_map.items():
        if src in df_raw.columns:
            null_rates[key] = round(float(df_raw[src].isna().mean()) * 100, 2)
    score = 100.0 * n_valid / n_raw if n_raw else 0.0
    if not pt_src:
        score -= 5
    quality = {
        "n_rows": n_raw, "n_valid": n_valid, "n_dropped": n_raw - n_valid,
        "bad_dates": bad_date, "bad_amounts": bad_amount, "empty_ids": empty_id,
        "negative_amounts": neg, "zero_amounts": zero, "self_transfers": self_tx, "duplicate_rows": dup,
        "n_accounts_senders": int(out["Sender_account"].nunique()) if n_valid else 0,
        "n_accounts_receivers": int(out["Receiver_account"].nunique()) if n_valid else 0,
        "date_min": out["Date"].min().isoformat() if n_valid else None,
        "date_max": out["Date"].max().isoformat() if n_valid else None,
        "amount_min": float(out["Amount"].min()) if n_valid else None,
        "amount_median": float(out["Amount"].median()) if n_valid else None,
        "amount_max": float(out["Amount"].max()) if n_valid else None,
        "payment_types": out["Payment_type"].value_counts().head(15).to_dict() if n_valid else {},
        "null_rates": null_rates, "issues": issues, "warnings": warnings,
        "quality_score": round(max(0.0, min(100.0, score)), 1),
        "has_labels": "Is_laundering" in out.columns,
        "mapped_fields": sorted(cols_map.keys()),
    }
    if n_valid == 0:
        raise ValueError("Aucune ligne exploitable après nettoyage : vérifiez le mapping (dates, montants, comptes).")
    return out.reset_index(drop=True), quality


# ---------------------------------------------------------------------------
# Scoring des 3 modeles
# ---------------------------------------------------------------------------
CANON_COLS = {"amount": "Amount", "date": "Date", "sender": "Sender_account", "receiver": "Receiver_account", "payment_type": "Payment_type"}


def _score_structuring(df, cols):
    df = add_threshold_flags(df, cols)
    df = add_maroc_flag(df, cols)
    frames = [compute_emitter_features(g, cols) for _, g in df.groupby(cols["sender"])]
    out = pd.concat(frames, ignore_index=True) if frames else df
    out = out.sort_values(cols["receiver"])
    frames = [compute_receiver_features(g, cols) for _, g in out.groupby(cols["receiver"])]
    out = pd.concat(frames, ignore_index=True) if frames else out
    out[FEATURES_STRUCT] = out[FEATURES_STRUCT].fillna(0)
    return apply_rules_struct(out)


def _score_cash(df, cols):
    return apply_rules_cash(engineer_features_cash(df, cols))


def _score_reseau(df, cols):
    df = add_maroc_flag(df, cols)
    return apply_rules_reseau(build_graph_features(df, cols, df))


FEATURIZERS = {"structuring": _score_structuring, "cash_intensif": _score_cash, "reseau": _score_reseau}


def _fmt_dh(v):
    try:
        return f"{float(v):,.0f}".replace(",", " ")
    except (TypeError, ValueError):
        return str(v)


def motif_structuring(row):
    if row.get("R4_smurfing", 0) == 1:
        return f"Smurfing : {row.get('nb_emetteurs_distincts_vers_beneficiaire_7j', 0):.0f} émetteurs distincts vers ce bénéficiaire en 7 jours."
    if row.get("R1_fractionnement", 0) == 1:
        return f"Fractionnement : {row.get('nb_trans_sous_seuil_7j', 0):.0f} transactions sous le seuil de détection en 7 jours."
    if row.get("R2_cumul_24h", 0) == 1:
        return f"Cumul proche du seuil sur 24 h ({_fmt_dh(row.get('montant_cumule_7j', 0))})."
    if row.get("R3_hawala", 0) == 1:
        return "Signature de transfert alternatif : dépôt espèces suivi d'un virement sortant de montant équivalent sous 48 h."
    if row.get("RM1_alt_transfert_maroc", 0) == 1:
        return "Signature de transfert alternatif liée au Maroc (priorité BAM sur les systèmes financiers alternatifs)."
    return f"Signal du modèle sans règle explicite déclenchée (déviation vs historique : {row.get('deviation_vs_historique', 0):.1f})."


def motif_cash(row):
    if row.get("R6_cash_mois", 0) == 1:
        return f"Cumul espèces mensuel de {_fmt_dh(row.get('montant_cash_cumule_30j', 0))} (seuil CGI Art. 11-II/106 : 50 000/mois)."
    if row.get("R5_cash_jour", 0) == 1:
        return f"Cumul espèces journalier de {_fmt_dh(row.get('montant_cash_cumule_24h', 0))} (seuil CGI Art. 11-II/106 : 5 000/jour)."
    if row.get("R7_facture_cash", 0) == 1:
        return "Facture réglée en espèces ≥ 20 000 (CGI Art. 193, amende de 6 %)."
    if row.get("R8_retraits_frequents", 0) == 1:
        return f"{row.get('nb_retraits_cash_7j', 0):.0f} retraits espèces en 7 jours."
    return f"Signal du modèle sans règle explicite déclenchée (ratio espèces/total 30 j : {row.get('ratio_cash_total_30j', 0):.0%})."


def motif_reseau(row):
    if row.get("R9_cycle", 0) == 1:
        return f"Compte impliqué dans un cycle de transactions (taille {row.get('scc_size', 0):.0f})."
    if row.get("R10_fan_in", 0) == 1:
        return f"Bénéficiaire d'une concentration de flux : {row.get('in_degree_beneficiaire', 0):.0f} émetteurs distincts."
    if row.get("R12_ratio_extreme", 0) == 1:
        return f"Ratio entrant/sortant extrême ({row.get('in_out_ratio', 0):.2f})."
    if row.get("R11_reciprocite", 0) == 1:
        return "Flux réciproques détectés avec au moins une contrepartie (aller-retour)."
    if row.get("RM2_structure_maroc", 0) == 1:
        return "Structure de réseau suspecte avec exposition Maroc (priorité BAM sur les systèmes financiers alternatifs)."
    return f"Signal du modèle sans règle explicite déclenchée (PageRank : {row.get('pagerank', 0):.4f})."


MOTIFS = {"structuring": motif_structuring, "cash_intensif": motif_cash, "reseau": motif_reseau}
_model_cache = {}


def _load_model(key):
    path = os.path.join(BASE_DIR, MODELS[key]["model_path"])
    mt = os.path.getmtime(path)
    hit = _model_cache.get(key)
    if hit is None or hit[0] != mt:
        _model_cache[key] = (mt, joblib.load(path))
    return _model_cache[key][1]


def score_one_model(key, canon, cols):
    info = MODELS[key]
    if not os.path.exists(os.path.join(BASE_DIR, info["model_path"])):
        raise FileNotFoundError(f"{info['model_path']} introuvable - lance d'abord le pipeline correspondant.")
    featured = FEATURIZERS[key](canon.copy(), cols).copy()
    X = featured[info["features"]].fillna(0)
    featured["score_modele"] = _load_model(key).predict_proba(X)[:, 1]
    featured["compte"] = featured[cols["sender"]].astype(str)
    per_account = featured.sort_values("score_modele", ascending=False).drop_duplicates("compte").copy()
    return per_account


def marge_severite(score, threshold):
    if threshold >= 1:
        return 0.0
    return max(0.0, (score - threshold) / (1 - threshold))


# ---------------------------------------------------------------------------
# Statistiques de surveillance
# ---------------------------------------------------------------------------
def psi(base, cur, bins=10):
    base, cur = np.asarray(base, float), np.asarray(cur, float)
    if len(base) < 30 or len(cur) < 30:
        return None
    edges = np.unique(np.quantile(base, np.linspace(0, 1, bins + 1)))
    if len(edges) < 5:
        # distribution tres concentree (ex. surtout des zeros) : les quantiles s'effondrent,
        # on decoupe alors la plage commune en classes de largeur egale
        lo, hi = float(min(base.min(), cur.min())), float(max(base.max(), cur.max()))
        if hi - lo < 1e-12:
            return 0.0
        edges = np.linspace(lo, hi, bins + 1)
    edges = edges.copy()
    edges[0], edges[-1] = -np.inf, np.inf
    b = np.histogram(base, edges)[0] / len(base)
    c = np.histogram(cur, edges)[0] / len(cur)
    b, c = np.clip(b, 1e-4, None), np.clip(c, 1e-4, None)
    return float(np.sum((c - b) * np.log(c / b)))


def _subsample(a, n=2000, seed=7):
    a = np.asarray(a)
    if len(a) <= n:
        return a
    return a[np.random.default_rng(seed).choice(len(a), n, replace=False)]


def _curve_points(x, y, n=60):
    if len(x) <= n:
        return [[round(float(a), 4), round(float(b), 4)] for a, b in zip(x, y)]
    idx = np.unique(np.linspace(0, len(x) - 1, n).astype(int))
    return [[round(float(x[i]), 4), round(float(y[i]), 4)] for i in idx]


def evaluate(scores_by_model, thresholds, labels, typology=None):
    """Evaluation sur les comptes etiquetes (si le fichier contient une colonne label)."""
    from sklearn.metrics import roc_auc_score, average_precision_score, roc_curve, precision_recall_curve
    ev = {"n_positive": int(labels.sum()), "n_accounts": int(len(labels)), "models": {}}
    any_pred = pd.Series(False, index=labels.index)
    for key, sc in scores_by_model.items():
        s = sc.reindex(labels.index).fillna(0.0)
        y = labels.values
        thr = thresholds[key]
        pred = (s.values >= thr)
        any_pred |= pd.Series(pred, index=labels.index)
        tp, fp = int(((pred == 1) & (y == 1)).sum()), int(((pred == 1) & (y == 0)).sum())
        fn, tn = int(((pred == 0) & (y == 1)).sum()), int(((pred == 0) & (y == 0)).sum())
        m = {"threshold": thr, "tp": tp, "fp": fp, "fn": fn, "tn": tn,
             "precision": round(tp / (tp + fp), 4) if tp + fp else None,
             "recall": round(tp / (tp + fn), 4) if tp + fn else None}
        if m["precision"] and m["recall"]:
            m["f1"] = round(2 * m["precision"] * m["recall"] / (m["precision"] + m["recall"]), 4)
        if len(np.unique(y)) == 2:
            m["roc_auc"] = round(float(roc_auc_score(y, s.values)), 4)
            m["average_precision"] = round(float(average_precision_score(y, s.values)), 4)
            fpr, tpr, _ = roc_curve(y, s.values)
            p, r, _ = precision_recall_curve(y, s.values)
            m["roc"] = _curve_points(fpr, tpr)
            m["pr"] = _curve_points(r, p)
        ev["models"][key] = m
    y = labels.values
    pred = any_pred.values
    tp, fp = int(((pred == 1) & (y == 1)).sum()), int(((pred == 1) & (y == 0)).sum())
    fn = int(((pred == 0) & (y == 1)).sum())
    ev["system"] = {"tp": tp, "fp": fp, "fn": fn,
                    "precision": round(tp / (tp + fp), 4) if tp + fp else None,
                    "recall": round(tp / (tp + fn), 4) if tp + fn else None}
    if typology is not None:
        rows = []
        pos = labels[labels == 1].index
        for t, grp in typology.reindex(pos).dropna().groupby(typology.reindex(pos).dropna()):
            n = len(grp)
            det = int(any_pred.reindex(grp.index).sum())
            rows.append({"typology": t, "n": n, "detected": det, "recall": round(det / n, 3)})
        ev["by_typology"] = sorted(rows, key=lambda r: -r["n"])
    return ev


# ---------------------------------------------------------------------------
# Orchestration complete d'un run
# ---------------------------------------------------------------------------
def run_scoring(df_raw, mapping, options=None, progress=None, run_id="R-local"):
    """Retourne (result, alerts). result : resume, qualite, timings, evaluation, histogrammes,
    echantillons (derive). alerts : liste prete a etre persistee."""
    options = options or {}
    progress = progress or (lambda stage, pct, msg="": None)
    t_all = time.time()
    timings = {}
    active = [k for k in MODELS if k in (options.get("models") or list(MODELS))]
    if not active:
        raise ValueError("Aucun modèle sélectionné.")
    thresholds = {k: float((options.get("thresholds") or {}).get(k, MODELS[k]["threshold"])) for k in active}
    margin_high = float(options.get("marge_risque_eleve", 0.5))

    progress("mapping", 0.05, "Normalisation et contrôle qualité des données")
    t = time.time()
    canon, quality = normalize(df_raw, mapping)
    timings["normalisation_s"] = round(time.time() - t, 3)
    cols = dict(CANON_COLS)

    per_model, samples, hist, model_stats = {}, {}, {}, {}
    n_active = len(active)
    for i, key in enumerate(active):
        progress(key, 0.1 + 0.7 * i / n_active, f"Scoring : {MODELS[key]['label']}")
        t = time.time()
        acc = score_one_model(key, canon, cols)
        timings[f"{key}_s"] = round(time.time() - t, 3)
        per_model[key] = acc.set_index("compte")
        sc = acc["score_modele"].values
        hist[key] = {"coarse": np.histogram(sc, bins=50, range=(0, 1))[0].astype(int).tolist(),
                     "fine": np.histogram(sc, bins=100, range=(0.9, 1))[0].astype(int).tolist()}
        feats = {f: np.round(_subsample(acc[f].fillna(0).values), 4).tolist() for f in MODELS[key]["features"]}
        samples[key] = {"scores": np.round(_subsample(sc), 5).tolist(), "features": feats}
        rules_count = {r: int(acc[r].sum()) for r in RULES_BY_MODEL[key] if r in acc.columns}
        model_stats[key] = {
            "label": MODELS[key]["label"], "threshold": thresholds[key], "default_threshold": MODELS[key]["threshold"],
            "n_accounts": int(len(acc)), "n_alerts": int((sc >= thresholds[key]).sum()),
            "score_mean": round(float(sc.mean()), 5), "score_p95": round(float(np.quantile(sc, 0.95)), 5),
            "score_max": round(float(sc.max()), 5), "rules_count": rules_count,
        }

    progress("consolidation", 0.85, "Consolidation des alertes par compte")
    t = time.time()
    all_comptes = sorted(set().union(*[a.index for a in per_model.values()]))
    alerts = []
    for compte in all_comptes:
        scores, margins, triggered, motifs, feats_out, rules = {}, {}, [], {}, {}, []
        for key, acc in per_model.items():
            row = acc.loc[compte] if compte in acc.index else None
            s = float(row["score_modele"]) if row is not None else 0.0
            scores[key] = round(s, 5)
            if s >= thresholds[key]:
                triggered.append(key)
                margins[key] = round(marge_severite(s, thresholds[key]), 3)
                motifs[key] = MOTIFS[key](row)
                feats_out[key] = {f: round(float(row[f]), 3) for f in MODELS[key]["features"]}
                rules += [r for r in RULES_BY_MODEL[key] if r in row.index and row[r] == 1]
        if not triggered:
            continue
        marge = max(margins.values())
        alerts.append({
            "compte": compte, "scores": scores, "scenarios": triggered, "motifs": motifs, "features": feats_out,
            "rules": rules, "nb_modeles": len(triggered), "score_max": max(scores.values()), "marge": marge,
            "niveau": "eleve" if (len(triggered) >= 2 or marge >= margin_high) else "moyen",
            "thresholds": {k: thresholds[k] for k in triggered},
        })
    alerts.sort(key=lambda a: (a["niveau"] == "eleve", a["nb_modeles"], a["marge"]), reverse=True)
    for n, a in enumerate(alerts, 1):
        a["alert_id"] = f"{run_id}-A{n:05d}"
    timings["consolidation_s"] = round(time.time() - t, 3)

    # historique transactionnel des comptes alertes (frise, contreparties)
    progress("historique", 0.92, "Extraction de l'historique des comptes en alerte")
    if alerts:
        accts = {a["compte"] for a in alerts}
        c_out = canon[canon["Sender_account"].isin(accts)].assign(compte=lambda d: d["Sender_account"], direction="out")
        c_in = canon[canon["Receiver_account"].isin(accts)].assign(compte=lambda d: d["Receiver_account"], direction="in")
        both = pd.concat([c_out, c_in]).sort_values("Date", ascending=False)
        both = both.groupby("compte", sort=False).head(150)
        by_acc = {}
        for r in both.itertuples(index=False):
            by_acc.setdefault(r.compte, []).append({
                "date": r.Date.isoformat(), "sender": r.Sender_account, "receiver": r.Receiver_account,
                "amount": round(float(r.Amount), 2), "type": r.Payment_type, "dir": r.direction, "row": int(r.Source_row),
            })
        for a in alerts:
            a["tx"] = by_acc.get(a["compte"], [])

    # evaluation si etiquettes
    evaluation = None
    if "Is_laundering" in canon.columns:
        progress("evaluation", 0.96, "Évaluation sur les étiquettes fournies")
        lab = canon.groupby("Sender_account")["Is_laundering"].max()
        lab.index = lab.index.astype(str)
        typ = None
        if "Laundering_type" in canon.columns:
            pos_t = canon[canon["Is_laundering"] == 1].groupby("Sender_account")["Laundering_type"].agg(lambda s: s.mode().iat[0] if len(s.mode()) else None)
            pos_t.index = pos_t.index.astype(str)
            typ = pos_t
        if lab.sum() > 0:
            evaluation = evaluate({k: per_model[k]["score_modele"] for k in active}, thresholds, lab, typ)
            for a in alerts:
                a["label"] = int(lab.get(a["compte"], 0))

    n_high = sum(1 for a in alerts if a["niveau"] == "eleve")
    timings["total_s"] = round(time.time() - t_all, 3)
    timings["rows_per_s"] = round(quality["n_valid"] / max(timings["total_s"], 1e-6), 1)
    result = {
        "n_rows": quality["n_rows"], "n_rows_valid": quality["n_valid"], "n_accounts": len(all_comptes),
        "n_alerts": len(alerts), "n_high": n_high, "duration_s": timings["total_s"],
        "quality": quality, "timings": timings, "evaluation": evaluation, "hist": hist, "samples": samples,
        "options": {"models": active, "thresholds": thresholds, "marge_risque_eleve": margin_high},
        "summary": {
            "models": model_stats,
            "by_scenario": {k: sum(1 for a in alerts if k in a["scenarios"]) for k in active},
            "by_level": {"eleve": n_high, "moyen": len(alerts) - n_high},
            "alert_rate_pct": round(100 * len(alerts) / max(len(all_comptes), 1), 3),
            "date_range": [quality["date_min"], quality["date_max"]],
        },
    }
    progress("done", 1.0, "Terminé")
    return result, alerts
