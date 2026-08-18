"""
Dashboard AML unifie - explication des alertes par LLM + visualisation
==========================================================================

Ce script :
  1. Charge metrics.json/alerts.json (structuring/smurfing) ET
     metrics_cash_intensif.json/alerts_cash_intensif.json (cash-intensif)
  2. Appelle l'API Gemini pour expliquer chaque alerte en francais
  3. Genere un dashboard.html autonome avec un onglet par typologie

PREREQUIS :
  pip install google-genai --break-system-packages
  export GEMINI_API_KEY="ta_cle_api"   (gratuite sur aistudio.google.com/app/apikey)

Si la cle n'est pas configuree, le script continue quand meme et genere
des explications de secours (templates), pour que le dashboard reste
utilisable meme sans API.
"""

import json
import os
import sys
import time

OUTPUT_PATH = "dashboard.html"
CACHE_PATH = "explanations_cache.json"

LLM_PROVIDER = "gemini"
MODEL = "claude-sonnet-4-6" if LLM_PROVIDER == "anthropic" else "gemini-flash-latest"

TYPOLOGY_GROUPS = [
    {
        "key": "structuring", "label": "Structuring & Smurfing",
        "metrics_path": "metrics.json", "alerts_path": "alerts.json",
        "typology_context": "structuring/smurfing (fractionnement de virements pour eviter un seuil de detection)",
        "note": "Ratio cash/virement nul sur la plupart des alertes : sur ce jeu de donnees, le "
                "structuring transite par virement, carte ou cheque, jamais par du cash.",
    },
    {
        "key": "cash_intensif", "label": "Cash-intensif",
        "metrics_path": "metrics_cash_intensif.json", "alerts_path": "alerts_cash_intensif.json",
        "typology_context": "cash-intensif (retraits cash fractionnes, ou depot cash suivi d'un envoi differe - "
                             "seuils calibres sur le Code General des Impots marocain : Art. 11-II/106/193)",
        "note": "Seuils calibres sur le Code General des Impots marocain (Art. 11-II/106/193). "
                "SAML-D n'etant pas libelle en dirhams, seuils appliques a titre indicatif.",
    },
    {
        "key": "reseau", "label": "Reseau / Graphe",
        "metrics_path": "metrics_reseau.json", "alerts_path": "alerts_reseau.json",
        "typology_context": "structure de reseau (cycle, fan-in, fan-out, bipartite, gather-scatter - "
                             "position du compte dans le graphe des transactions, pas son comportement isole)",
        "note": "Graphe construit uniquement sur les transactions avant la coupure temporelle "
                "(fuite initiale detectee et corrigee).",
    },
]

FEATURE_LABELS = {
    # structuring / smurfing
    "nb_trans_sous_seuil_7j": "Nb trans. sous seuil (7j)",
    "montant_cumule_7j": "Montant cumule (7j)",
    "montant_cumule_30j": "Montant cumule (30j)",
    "ratio_montant_vs_seuil": "Ratio montant / seuil",
    "nb_contreparties_distinctes_7j": "Contreparties distinctes (7j)",
    "ecart_type_montants_7j": "Ecart-type montants (7j)",
    "delai_moyen_entre_trans_7j": "Delai moyen entre trans. (h)",
    "ratio_cash_vs_virement_30j": "Ratio cash / virement (30j)",
    "deviation_vs_historique": "Deviation vs historique (z)",
    "nb_emetteurs_distincts_vers_beneficiaire_7j": "Emetteurs distincts -> 1 benef. (7j)",
    "montant_cumule_recu_7j": "Montant cumule recu (7j)",
    "nb_transactions_recues_7j": "Nb transactions recues (7j)",
    "ecart_type_montants_recus_7j": "Ecart-type montants recus (7j)",
    "delai_moyen_entre_receptions_7j": "Delai moyen entre receptions (h)",
    # cash-intensif
    "nb_retraits_cash_7j": "Nb retraits cash (7j)",
    "montant_cash_cumule_24h": "Montant cash cumule (24h)",
    "montant_cash_cumule_30j": "Montant cash cumule (30j)",
    "ratio_cash_total_30j": "Ratio cash / total (30j)",
    "nb_operations_cash_30j": "Nb operations cash (30j)",
    "montant_cash_moyen_30j": "Montant cash moyen (30j)",
    "ecart_type_cash_montant_7j": "Ecart-type montants cash (7j)",
    "nb_depassements_facture_30j": "Depassements seuil facture (30j)",
    "nb_contreparties_cash_distinctes_30j": "Contreparties cash distinctes (30j)",
    # reseau / graphe
    "in_degree": "Degre entrant",
    "out_degree": "Degre sortant",
    "in_out_ratio": "Ratio entrant / total",
    "pagerank": "PageRank",
    "scc_size": "Taille composante (cycle)",
    "in_cycle": "Dans un cycle",
    "reciprocite_locale": "Reciprocite locale",
    "n_trans_in": "Nb trans. recues",
    "n_trans_out": "Nb trans. envoyees",
    "in_degree_beneficiaire": "Degre entrant beneficiaire",
}


def get_client():
    if LLM_PROVIDER == "gemini":
        try:
            from google import genai
        except ImportError:
            print("Le package 'google-genai' n'est pas installe.")
            print("Lance : pip install google-genai --break-system-packages")
            return None
        key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
        if not key:
            print("ATTENTION : variable GEMINI_API_KEY non definie.")
            print("Les explications seront des templates de secours, pas de vraies reponses du LLM.")
            print("Pour l'activer : cle gratuite sur aistudio.google.com/app/apikey, puis")
            print('export GEMINI_API_KEY="ta_cle"\n')
            return None
        return genai.Client(api_key=key)

    try:
        import anthropic
    except ImportError:
        print("Le package 'anthropic' n'est pas installe.")
        print("Lance : pip install anthropic --break-system-packages")
        return None
    if not os.environ.get("ANTHROPIC_API_KEY"):
        print("ATTENTION : variable ANTHROPIC_API_KEY non definie.")
        print("Les explications seront des templates de secours, pas de vraies reponses du LLM.")
        print("Pour l'activer : export ANTHROPIC_API_KEY=\"ta_cle\" (console.anthropic.com)\n")
        return None
    return anthropic.Anthropic()


def build_prompt(alert, typology_context):
    lignes = "\n".join(f"- {FEATURE_LABELS.get(k, k)} : {v}" for k, v in alert["features"].items())
    return (
        "Tu es un analyste conformite AML dans une banque marocaine. "
        f"Voici les indicateurs calcules pour un compte flague par un modele de detection de {typology_context} :\n\n"
        f"{lignes}\n\n"
        f"Le moteur de regles a lui-meme declenche une alerte : {'oui' if alert['alerte_regles'] else 'non'}.\n\n"
        "En UNE SEULE phrase courte (20 mots maximum), factuelle et actionnable, explique le motif precis "
        "de suspicion pour cette alerte - le type d'analyste presse qui doit decider vite. "
        "Pas d'introduction, pas de reformulation des chiffres un par un : va directement au motif."
    )


def fallback_explanation(alert):
    top2 = sorted(alert["features"].items(), key=lambda kv: kv[1], reverse=True)[:2]
    parts = [f"{FEATURE_LABELS.get(k, k)} : {v}" for k, v in top2]
    return f"[Secours] {', '.join(parts)} - score {alert['score_modele']:.2f}."


def load_cache():
    if os.path.exists(CACHE_PATH):
        with open(CACHE_PATH, encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_cache(cache):
    with open(CACHE_PATH, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False, indent=2)


def explain_alerts(client, alerts, group_key, typology_context, cache):
    # Niveau gratuit Gemini : quota journalier limite (pas juste par minute). On cache
    # les explications deja obtenues (cle prefixee par groupe pour ne jamais reutiliser
    # une explication structuring sur une alerte cash-intensif ou inversement).
    delay_seconds = 13 if LLM_PROVIDER == "gemini" else 0
    api_calls_made = 0
    reused = 0

    for alert in alerts:
        key = f"{group_key}:{alert['compte']}"
        cached = cache.get(key)
        if cached and cached.get("score_modele") == alert["score_modele"]:
            alert["explication"] = cached["explication"]
            reused += 1
            print(f"  Cache : {alert['compte']} (score {alert['score_modele']:.2f})")
            continue
        if client is None:
            alert["explication"] = fallback_explanation(alert)
            continue
        if api_calls_made > 0 and delay_seconds:
            time.sleep(delay_seconds)
        explication = call_llm_with_retry(client, alert, typology_context)
        api_calls_made += 1
        alert["explication"] = explication
        if not explication.startswith("[Secours]"):
            cache[key] = {"score_modele": alert["score_modele"], "explication": explication}
        print(f"  Explique : {alert['compte']} (score {alert['score_modele']:.2f})")

    if reused:
        print(f"{reused} explication(s) reutilisee(s) du cache (quota API economise).")
    return alerts


def call_llm_with_retry(client, alert, typology_context, max_retries=1):
    for attempt in range(max_retries + 1):
        try:
            if LLM_PROVIDER == "gemini":
                response = client.models.generate_content(
                    model=MODEL, contents=build_prompt(alert, typology_context)
                )
                return response.text.strip()
            else:
                message = client.messages.create(
                    model=MODEL, max_tokens=300,
                    messages=[{"role": "user", "content": build_prompt(alert, typology_context)}],
                )
                return message.content[0].text.strip()
        except Exception as e:
            is_rate_limit = "429" in str(e) or "RESOURCE_EXHAUSTED" in str(e)
            if is_rate_limit and attempt < max_retries:
                print(f"  Limite atteinte pour {alert['compte']}, attente 20s avant nouvel essai...")
                time.sleep(20)
                continue
            print(f"Erreur API pour le compte {alert['compte']} : {e}")
            return fallback_explanation(alert)


PAGE_TEMPLATE = """<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>AML Console - Adria Business & Technology</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.js"></script>
<style>
  :root {{
    --navy: #1B2A56; --steel: #3E6B96; --amber: #E8A33D;
    --bg: #F4F5F7; --surface: #FFFFFF; --border: #E3E6EA; --muted: #6B7280;
    --text: #14171F; --green: #4C8C5B; --red: #C0152F;
    --mono: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
    --sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
  }}
  * {{ box-sizing: border-box; }}
  body {{ font-family: var(--sans); background: var(--bg); margin: 0; color: var(--text); font-size: 14px; }}
  .app {{ max-width: 1180px; margin: 0 auto; padding: 20px 24px 48px; }}
  header.top {{ display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 18px; flex-wrap: wrap; gap: 10px; }}
  header.top h1 {{ font-size: 17px; font-weight: 700; margin: 0; letter-spacing: -0.2px; }}
  header.top .brand-sub {{ font-size: 11px; color: var(--muted); }}

  .tabs {{ display: inline-flex; background: var(--surface); border: 1px solid var(--border); border-radius: 9px; padding: 3px; gap: 2px; }}
  .tab-btn {{ border: none; background: none; padding: 7px 14px; font-size: 13px; font-weight: 600; color: var(--muted); border-radius: 7px; cursor: pointer; font-family: var(--sans); }}
  .tab-btn.active {{ background: var(--navy); color: #fff; }}
  .tab-content {{ display: none; }}
  .tab-content.active {{ display: block; }}

  .kpi-row {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; margin-bottom: 16px; }}
  .kpi {{ background: var(--surface); border: 1px solid var(--border); border-radius: 9px; padding: 12px 14px; }}
  .kpi .value {{ font-family: var(--mono); font-size: 22px; font-weight: 700; color: var(--navy); line-height: 1.1; }}
  .kpi .value.risk {{ color: var(--red); }}
  .kpi .label {{ font-size: 10.5px; color: var(--muted); margin-top: 3px; text-transform: uppercase; letter-spacing: .03em; }}

  .panel {{ background: var(--surface); border: 1px solid var(--border); border-radius: 10px; margin-bottom: 14px; overflow: hidden; }}
  .panel-head {{ padding: 10px 16px; border-bottom: 1px solid var(--border); font-size: 12px; font-weight: 700; color: var(--navy); text-transform: uppercase; letter-spacing: .03em; display: flex; justify-content: space-between; align-items: center; gap: 8px; }}
  .panel-head .count {{ color: var(--muted); font-weight: 500; text-transform: none; font-family: var(--mono); font-size: 11.5px; }}
  .info-ico {{ color: var(--muted); font-size: 12px; cursor: help; font-weight: 400; text-transform: none; }}
  .chart-wrap {{ position: relative; height: 200px; padding: 14px 16px; }}

  table.alert-table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
  table.alert-table th {{ text-align: left; font-size: 10.5px; text-transform: uppercase; letter-spacing: .03em; color: var(--muted); font-weight: 600; padding: 8px 16px; border-bottom: 1px solid var(--border); }}
  table.alert-table td {{ padding: 9px 16px; border-bottom: 1px solid var(--border); vertical-align: middle; }}
  table.alert-table tbody tr.data-row:hover {{ background: #FAFBFC; cursor: pointer; }}
  table.alert-table tbody tr:last-child td {{ border-bottom: none; }}
  .acct {{ font-family: var(--mono); font-weight: 600; }}
  .score {{ font-family: var(--mono); }}
  .pill {{ display: inline-block; font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 10px; color: #fff; text-transform: uppercase; letter-spacing: .02em; }}
  .pill.eleve, .pill.elevee {{ background: var(--red); }}
  .pill.moyen, .pill.moyenne {{ background: var(--amber); color: #3d2c00; }}
  .pill.faible {{ background: var(--green); }}
  .dot {{ width: 7px; height: 7px; border-radius: 50%; display: inline-block; margin-right: 6px; }}
  .dot.eleve, .dot.elevee {{ background: var(--red); }}
  .dot.moyen, .dot.moyenne {{ background: var(--amber); }}
  .dot.faible {{ background: var(--green); }}
  .check {{ color: var(--green); font-weight: 700; }}
  .dash {{ color: var(--border); }}
  .motif {{ color: var(--text); }}
  .chevron {{ color: var(--muted); font-size: 11px; width: 14px; }}
  .detail-row td {{ background: #FAFBFC; padding: 10px 16px 14px 40px; border-bottom: 1px solid var(--border); }}
  .chips {{ display: flex; flex-wrap: wrap; gap: 6px; }}
  .chip {{ background: #fff; border: 1px solid var(--border); border-radius: 6px; padding: 3px 8px; font-size: 11px; }}
  .chip b {{ font-family: var(--mono); color: var(--navy); }}

  .empty {{ padding: 26px 16px; text-align: center; color: var(--muted); font-size: 13px; }}

  .upload-zone {{ border: 1.5px dashed var(--border); border-radius: 10px; padding: 20px; text-align: center; margin-bottom: 14px; background: var(--surface); transition: border-color .15s; }}
  .upload-zone label {{ cursor: pointer; font-weight: 600; color: var(--navy); font-size: 13.5px; }}
  .upload-zone .hint {{ color: var(--muted); font-size: 12px; }}
  #fileName {{ margin-top: 6px; font-family: var(--mono); font-size: 12px; color: var(--text); min-height: 16px; }}
  .upload-zone button {{ margin-top: 10px; font-size: 13px; font-weight: 600; padding: 8px 20px; border: none; border-radius: 7px; background: var(--navy); color: #fff; cursor: pointer; }}
  .upload-zone button:disabled {{ background: var(--muted); cursor: not-allowed; }}
  .upload-status {{ font-size: 12px; color: var(--muted); margin-top: 8px; }}
  .upload-status.error {{ color: var(--red); }}

  .export-btn {{ border: 1px solid var(--border); background: var(--surface); color: var(--navy); font-size: 13px; font-weight: 600; padding: 7px 14px; border-radius: 7px; cursor: pointer; font-family: var(--sans); }}
  .export-btn:hover {{ border-color: var(--steel); }}

  .print-header {{ display: none; }}
  @media print {{
    .print-header {{ display: block; font-size: 13px; font-weight: 700; margin-bottom: 14px; border-bottom: 2px solid #000; padding-bottom: 8px; }}
    .tabs, .export-btn, .upload-zone, .upload-status {{ display: none !important; }}
    tr.detail-row {{ display: table-row !important; }}
    .chevron, table.alert-table th:last-child {{ display: none !important; }}
    .kpi, .panel, .pill, .dot {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
    .panel {{ break-inside: avoid; border: 1px solid #ccc; }}
    body {{ background: #fff; }}
  }}
</style>
</head>
<body>
<div class="app">
  <div class="print-header" id="printHeader"></div>
  <header class="top">
    <div>
      <h1>Detection AML</h1>
      <div class="brand-sub">Adria Business & Technology</div>
    </div>
    <div class="tabs">
      {tab_buttons}
      <button class="tab-btn" id="btn-import" onclick="showTab('import')">Scorer un fichier</button>
    </div>
    <button class="export-btn" onclick="exportPdf()">Exporter en PDF</button>
  </header>

  {tab_contents}

  <div class="tab-content" id="tab-import">
    <div class="upload-zone" id="dropZone">
      <input type="file" id="csvFile" accept=".csv" onchange="updateSizeWarning()" style="display:none">
      <label for="csvFile">Choisir un fichier CSV</label>
      <span class="hint"> ou glisser-deposer ici</span>
      <div id="fileName"></div>
      <div><button id="scoreBtn" onclick="scoreFile()">Analyser</button></div>
      <div class="upload-status" id="sizeWarning"></div>
    </div>
    <div class="upload-status" id="uploadStatus"></div>
    <div id="importKpis"></div>
    <div id="importResults"></div>
  </div>
</div>

<script>
const FEATURE_LABELS = {feature_labels_json};

function showTab(key) {{
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-' + key).classList.add('active');
  document.getElementById('btn-' + key).classList.add('active');
}}

function toggleRow(id) {{
  const el = document.getElementById(id);
  el.style.display = el.style.display === 'none' ? 'table-row' : 'none';
}}

function escapeHtml(v) {{
  return String(v).replace(/[&<>"']/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}})[c]);
}}

function exportPdf() {{
  const activeBtn = document.querySelector('.tab-btn.active');
  const label = activeBtn ? activeBtn.textContent : 'Export';
  const now = new Date().toLocaleString('fr-FR');
  document.getElementById('printHeader').textContent =
    `Detection AML - Adria Business & Technology - ${{label}} - genere le ${{now}}`;
  window.print();
}}
{group_scripts}

const dropZone = document.getElementById('dropZone');
['dragenter', 'dragover'].forEach(evt => dropZone.addEventListener(evt, e => {{
  e.preventDefault(); dropZone.style.borderColor = 'var(--steel)';
}}));
['dragleave', 'drop'].forEach(evt => dropZone.addEventListener(evt, e => {{
  e.preventDefault(); dropZone.style.borderColor = 'var(--border)';
}}));
dropZone.addEventListener('drop', e => {{
  const files = e.dataTransfer.files;
  if (files.length) {{ document.getElementById('csvFile').files = files; updateSizeWarning(); }}
}});

function updateSizeWarning() {{
  const fileInput = document.getElementById('csvFile');
  const warning = document.getElementById('sizeWarning');
  const fname = document.getElementById('fileName');
  if (!fileInput.files.length) {{ warning.textContent = ''; warning.className = 'upload-status'; fname.textContent = ''; return; }}
  const f = fileInput.files[0];
  const sizeMB = f.size / (1024 * 1024);
  fname.textContent = `${{f.name}} (${{sizeMB.toFixed(1)}} Mo)`;
  if (sizeMB > 20) {{
    warning.textContent = 'Fichier volumineux : traitement possible sur 15 a 40 min.';
    warning.className = 'upload-status error';
  }} else if (sizeMB > 2) {{
    warning.textContent = 'Traitement de quelques minutes.';
    warning.className = 'upload-status';
  }} else {{
    warning.textContent = '';
    warning.className = 'upload-status';
  }}
}}

function kpiTile(value, label, risk) {{
  return `<div class="kpi"><div class="value${{risk ? ' risk' : ''}}">${{value}}</div><div class="label">${{label}}</div></div>`;
}}

const SCENARIOS = [
  {{ key: 'structuring', label: 'Structuring & Smurfing' }},
  {{ key: 'cash_intensif', label: 'Cash-intensif' }},
  {{ key: 'reseau', label: 'Reseau / Graphe' }},
];

function renderScorerAlerts(alertes) {{
  const results = document.getElementById('importResults');
  if (alertes.length === 0) {{
    results.innerHTML = '<div class="panel"><div class="empty">Aucune alerte sur ce fichier.</div></div>';
    return;
  }}
  let html = '';
  SCENARIOS.forEach(sc => {{
    const groupAlerts = alertes
      .filter(a => a.scenarios_declenches.includes(sc.label))
      .sort((a, b) => (b.niveau_risque === 'eleve') - (a.niveau_risque === 'eleve') || (b.scores[sc.key] - a.scores[sc.key]));
    if (groupAlerts.length === 0) return;

    let rows = '';
    groupAlerts.forEach((a, i) => {{
      const niveau = a.niveau_risque;
      const label = niveau === 'eleve' ? 'Eleve' : 'Moyen';
      const autres = a.scenarios_declenches.filter(s => s !== sc.label);
      const motif = (a.motifs && a.motifs[sc.label]) || '';
      const feats = (a.features && a.features[sc.label]) || {{}};
      const chips = Object.entries(feats).map(([k, v]) => `<div class="chip">${{k}} <b>${{v}}</b></div>`).join('');
      const rowId = `sc-${{sc.key}}-${{i}}`;
      rows += `
        <tr class="data-row" onclick="toggleRow('${{rowId}}')">
          <td><span class="dot ${{niveau}}"></span><span class="pill ${{niveau}}">${{label}}</span></td>
          <td class="acct">${{escapeHtml(a.compte)}}</td>
          <td class="score">${{a.scores[sc.key].toFixed(3)}}</td>
          <td class="motif">${{motif}}</td>
          <td>${{autres.length ? autres.join(', ') : '<span class="dash">&mdash;</span>'}}</td>
          <td class="chevron">&#9662;</td>
        </tr>
        <tr class="detail-row" id="${{rowId}}" style="display:none"><td colspan="6"><div class="chips">${{chips}}</div></td></tr>
      `;
    }});

    html += `
      <div class="panel">
        <div class="panel-head">${{sc.label}} <span class="count">${{groupAlerts.length}}</span></div>
        <table class="alert-table">
          <thead><tr><th>Niveau</th><th>Compte</th><th>Score</th><th>Motif</th><th>Autre(s) scenario(s)</th><th></th></tr></thead>
          <tbody>${{rows}}</tbody>
        </table>
      </div>
    `;
  }});
  results.innerHTML = html;
}}

async function scoreFile() {{
  const fileInput = document.getElementById('csvFile');
  const status = document.getElementById('uploadStatus');
  const kpis = document.getElementById('importKpis');
  const results = document.getElementById('importResults');
  const btn = document.getElementById('scoreBtn');
  results.innerHTML = '';
  kpis.innerHTML = '';
  status.className = 'upload-status';

  if (!fileInput.files.length) {{
    status.textContent = 'Choisis un fichier CSV d\\'abord.';
    status.className = 'upload-status error';
    return;
  }}

  const formData = new FormData();
  formData.append('file', fileInput.files[0]);

  btn.disabled = true;
  status.textContent = 'Analyse en cours...';

  try {{
    const resp = await fetch('/api/score', {{ method: 'POST', body: formData }});
    const data = await resp.json();
    if (!resp.ok) {{
      status.textContent = 'Erreur : ' + data.error;
      status.className = 'upload-status error';
      btn.disabled = false;
      return;
    }}
    status.textContent = '';

    let kpiHtml = '<div class="kpi-row">'
      + kpiTile(data.n_comptes_total, 'Comptes')
      + kpiTile(data.n_alertes_total, 'Alertes')
      + kpiTile(data.n_comptes_haut_risque, 'Haut risque', true);
    data.repartition_scenarios.forEach(s => {{
      kpiHtml += kpiTile(`${{s.n}} (${{s.pct}}%)`, s.scenario);
    }});
    kpiHtml += '</div>';
    kpis.innerHTML = kpiHtml;

    renderScorerAlerts(data.alertes);
  }} catch (e) {{
    status.textContent = 'Erreur reseau : ' + e + ' (le serveur app.py tourne-t-il ?)';
    status.className = 'upload-status error';
  }}
  btn.disabled = false;
}}
</script>
</body>
</html>
"""

TAB_CONTENT_TEMPLATE = """
  <div class="tab-content{active_class}" id="tab-{key}">
    <div class="kpi-row">
      <div class="kpi"><div class="value">{precision:.0%}</div><div class="label">Precision</div></div>
      <div class="kpi"><div class="value">{recall:.0%}</div><div class="label">Rappel</div></div>
      <div class="kpi"><div class="value">{fpr:.1%}</div><div class="label">Faux positifs</div></div>
      {typology_kpis}
      <div class="kpi"><div class="value">{n_alerts}</div><div class="label">Alertes</div></div>
    </div>

    <div class="panel">
      <div class="panel-head">
        Alertes prioritaires
        <span>
          <span class="info-ico" title="Split temporel : entraine avant le {split_date}, teste du {test_debut} au {test_fin}. {note}">&#9432;</span>
          <span class="count">{n_shown}/{n_alerts}</span>
        </span>
      </div>
      <table class="alert-table">
        <thead><tr><th>Priorite</th><th>Compte</th><th>Score</th><th>Regle</th><th>Motif</th><th></th></tr></thead>
        <tbody id="alertsList-{key}"></tbody>
      </table>
    </div>

    <div class="panel">
      <div class="panel-head">Variables les plus discriminantes</div>
      <div class="chart-wrap"><canvas id="featChart-{key}"></canvas></div>
    </div>
  </div>
"""

GROUP_SCRIPT_TEMPLATE = """
(function() {{
  const featureData = {feature_json};
  const alertsData = {alerts_json};

  let rows = '';
  alertsData.forEach((a, i) => {{
    const priorite = a.priorite || 'moyenne';
    const label = priorite === 'elevee' ? 'Eleve' : (priorite === 'moyenne' ? 'Moyen' : 'Faible');
    const chips = Object.entries(a.features).map(([k, v]) => `<div class="chip">${{FEATURE_LABELS[k] || k}} <b>${{v}}</b></div>`).join('');
    rows += `
      <tr class="data-row" onclick="toggleRow('{key}-${{i}}')">
        <td><span class="dot ${{priorite}}"></span><span class="pill ${{priorite}}">${{label}}</span></td>
        <td class="acct">${{escapeHtml(a.compte)}}</td>
        <td class="score">${{a.score_modele.toFixed(3)}}</td>
        <td>${{a.alerte_regles ? '<span class="check">&#10003;</span>' : '<span class="dash">&mdash;</span>'}}</td>
        <td class="motif">${{escapeHtml(a.explication)}}</td>
        <td class="chevron">&#9662;</td>
      </tr>
      <tr class="detail-row" id="{key}-${{i}}" style="display:none"><td colspan="6"><div class="chips">${{chips}}</div></td></tr>
    `;
  }});
  document.getElementById('alertsList-{key}').innerHTML = rows;

  try {{
    new Chart(document.getElementById('featChart-{key}'), {{
      type: 'bar',
      data: {{
        labels: featureData.map(f => f.label),
        datasets: [{{ data: featureData.map(f => f.value), backgroundColor: '#3E6B96', borderRadius: 4 }}]
      }},
      options: {{
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {{ legend: {{ display: false }} }},
        scales: {{
          x: {{ grid: {{ color: '#EDEFF2' }}, ticks: {{ font: {{ size: 10 }} }} }},
          y: {{ grid: {{ display: false }}, ticks: {{ font: {{ size: 10.5 }} }} }}
        }}
      }}
    }});
  }} catch (e) {{
    document.querySelector('#tab-{key} .chart-wrap').innerHTML =
      '<p style="color:#6B7280;font-size:12px;padding:16px;">Graphique indisponible.</p>';
  }}
}})();
"""


def generate_html(group_results):
    tab_buttons, tab_contents, group_scripts = [], [], []

    for i, gr in enumerate(group_results):
        metrics, alerts, group = gr["metrics"], gr["alerts"], gr["group"]
        key = group["key"]
        active = i == 0

        tab_buttons.append(
            f'<button class="tab-btn{" active" if active else ""}" id="btn-{key}" '
            f'onclick="showTab(\'{key}\')">{group["label"]}</button>'
        )

        typologies = metrics.get("repartition_typologies", {}).get("rappel_par_typologie", {})
        typology_kpis = "".join(
            f'<div class="kpi"><div class="value">{data.get("recall", 0):.0%}</div>'
            f'<div class="label">Rappel {typ}</div></div>'
            for typ, data in typologies.items() if data.get("n_cas", 0) > 0
        )

        tab_contents.append(TAB_CONTENT_TEMPLATE.format(
            active_class=" active" if active else "", key=key,
            split_date=metrics.get("split_date_coupure", "?"),
            test_debut=metrics.get("test_date_debut", "?"), test_fin=metrics.get("test_date_fin", "?"),
            note=group.get("note", ""),
            precision=metrics["precision"], recall=metrics["recall"],
            fpr=metrics["false_positive_rate_model"], n_alerts=metrics["n_alerts_model"],
            typology_kpis=typology_kpis, n_shown=len(alerts),
        ))

        feature_data = [
            {"label": FEATURE_LABELS.get(k, k), "value": v}
            for k, v in metrics["feature_importances"].items()
        ]
        group_scripts.append(GROUP_SCRIPT_TEMPLATE.format(
            key=key,
            feature_json=json.dumps(feature_data, ensure_ascii=False),
            alerts_json=json.dumps(alerts, ensure_ascii=False),
        ))

    html = PAGE_TEMPLATE.format(
        tab_buttons="\n    ".join(tab_buttons),
        tab_contents="\n".join(tab_contents),
        feature_labels_json=json.dumps(FEATURE_LABELS, ensure_ascii=False),
        group_scripts="\n".join(group_scripts),
    )
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"\nDashboard genere : {OUTPUT_PATH} ({len(group_results)} onglet(s))")
    print("Ouvre ce fichier directement dans un navigateur (double-clic).")


if __name__ == "__main__":
    client = get_client()
    cache = load_cache()
    group_results = []

    for group in TYPOLOGY_GROUPS:
        if not os.path.exists(group["metrics_path"]) or not os.path.exists(group["alerts_path"]):
            print(f"ATTENTION : {group['label']} ignore ({group['metrics_path']}/{group['alerts_path']} introuvables).")
            continue
        with open(group["metrics_path"], encoding="utf-8") as f:
            metrics = json.load(f)
        with open(group["alerts_path"], encoding="utf-8") as f:
            alerts = json.load(f)

        print(f"\n=== {group['label']} : generation des explications pour {len(alerts)} alertes ===")
        alerts = explain_alerts(client, alerts, group["key"], group["typology_context"], cache)
        group_results.append({"metrics": metrics, "alerts": alerts, "group": group})

    save_cache(cache)

    if not group_results:
        sys.exit("Aucune typologie disponible - lance d'abord detect_structuring.py et/ou detect_cash_intensif.py")

    generate_html(group_results)
