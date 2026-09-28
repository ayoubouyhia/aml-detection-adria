/* Pages : Alertes (file de travail + dossier d'investigation), Historique, Détail d'un run */

const AL = { f: { niveau: '', scenario: '', status: '', search: '', rule: '', min_score: '', sort: 'risque' }, offset: 0, limit: 50, sel: new Set(), total: 0, rows: [], ruleList: [] };

/* ============================ ALERTES ============================ */
Pages.alerts = {
  title: 'Alertes',
  async render(view) {
    if (Pages._alertFilter) { Object.assign(AL.f, { niveau: '', scenario: '', status: '', search: '', rule: '', min_score: '' }, Pages._alertFilter); Pages._alertFilter = null; AL.offset = 0; }
    this.view = view;
    const run = App.currentRun();
    if (!run) { view.innerHTML = `<div class="page-head"><div><h1>Alertes</h1></div></div><div class="card">${empty('alert', 'Aucune alerte', 'Lancez un premier scoring pour alimenter la file de travail.', `<a class="btn primary" href="#/scoring">${icon('upload')} Nouveau scoring</a>`)}</div>`; return; }
    if (!AL.ruleList.length) AL.ruleList = (await api('/api/models')).rules;
    AL.sel = new Set(); this.run = await api('/api/runs/' + run.id);
    view.innerHTML = `<div class="page-head"><div><h1>Alertes</h1><p>Run <b>${esc(this.run.filename || this.run.id)}</b> · ${fmtDate(this.run.created_at)}</p></div>
      <div class="actions"><div class="seg"><button data-fmt="package">Paquet ingestion</button><button data-fmt="csv">CSV</button><button data-fmt="ndjson">NDJSON</button><button data-fmt="json">JSON</button></div></div></div>
      <div class="row wrap mb16" id="chips"></div>
      <div class="card mb16"><div class="card-b row wrap" style="gap:10px">
        <input type="search" id="fSearch" placeholder="Compte…" value="${esc(AL.f.search)}" style="width:170px">
        <select id="fNiveau"><option value="">Tous les niveaux</option><option value="eleve">Risque élevé</option><option value="moyen">Risque moyen</option></select>
        <select id="fScen"><option value="">Tous les scénarios</option>${Object.keys(SC).map((k) => `<option value="${k}">${SC[k].label}</option>`).join('')}</select>
        <select id="fRule"><option value="">Toutes les règles</option>${AL.ruleList.map((r) => `<option value="${r.key}">${r.code} · ${esc(r.label)}</option>`).join('')}</select>
        <label class="small muted row" style="gap:6px">Score ≥ <input type="number" id="fScore" min="0" max="1" step="0.01" style="width:74px" value="${esc(AL.f.min_score)}"></label>
        <select id="fSort"><option value="risque">Tri : risque</option><option value="score">Tri : score</option><option value="marge">Tri : marge de sévérité</option><option value="compte">Tri : compte</option><option value="recent">Tri : dernière action</option></select>
        <button class="btn sm" id="fReset">Réinitialiser</button></div></div>
      <div id="bulk" class="card mb16" style="display:none"><div class="card-b row wrap"><b id="bulkN"></b><span class="muted small">Action groupée :</span>
        ${['en_revue', 'escalade', 'confirme', 'faux_positif'].map((s) => `<button class="btn sm" data-bulk="${s}">${STATUS[s].label}</button>`).join('')}<button class="btn sm" id="bulkClear">Désélectionner</button></div></div>
      <div class="card"><div class="tbl-wrap" id="tbl"></div><div class="card-b row" id="pager" style="justify-content:space-between"></div></div>`;
    const set = (id, v) => { const e = $(id); if (e) e.value = v; };
    set('#fNiveau', AL.f.niveau); set('#fScen', AL.f.scenario); set('#fRule', AL.f.rule); set('#fSort', AL.f.sort);
    const bind = (id, key, ev = 'change') => $(id).addEventListener(ev, (e) => { AL.f[key] = e.target.value; AL.offset = 0; this.load(); });
    bind('#fNiveau', 'niveau'); bind('#fScen', 'scenario'); bind('#fRule', 'rule'); bind('#fSort', 'sort'); bind('#fScore', 'min_score');
    $('#fSearch').addEventListener('input', debounce((e) => { AL.f.search = e.target.value; AL.offset = 0; this.load(); }, 300));
    $('#fReset').onclick = () => { Object.assign(AL.f, { niveau: '', scenario: '', status: '', search: '', rule: '', min_score: '', sort: 'risque' }); this.render(view); };
    $$('[data-fmt]').forEach((b) => (b.onclick = () => download(`/api/runs/${this.run.id}/export?format=${b.dataset.fmt}`)));
    $$('[data-bulk]').forEach((b) => (b.onclick = async () => { await apiSafe('/api/alerts/bulk', { method: 'POST', body: { ids: [...AL.sel], status: b.dataset.bulk } }); toast(`${AL.sel.size} alerte(s) mises à jour`, 'ok'); AL.sel.clear(); this.reload(); }));
    $('#bulkClear').onclick = () => { AL.sel.clear(); this.paint(); };
    this.chips(); this.load();
  },
  chips() {
    const c = this.run.status_counts || {}, tot = this.run.n_alerts;
    const one = (label, val, n, cls) => `<button class="btn sm ${AL.f.status === val ? 'primary' : ''}" data-st="${val}">${label} <b>${fmtInt(n)}</b></button>`;
    $('#chips').innerHTML = one('Toutes', '', tot) + one('À traiter', 'nouveau,en_revue', (c.nouveau || 0) + (c.en_revue || 0)) + Object.keys(STATUS).map((s) => one(STATUS[s].label, s, c[s] || 0)).join('');
    $$('#chips [data-st]').forEach((b) => (b.onclick = () => { AL.f.status = b.dataset.st; AL.offset = 0; this.chips(); this.load(); }));
  },
  async reload() { this.run = await api('/api/runs/' + this.run.id); await App.refreshRuns(); this.chips(); await this.load(); },
  async load() {
    const p = new URLSearchParams({ sort: AL.f.sort, offset: AL.offset, limit: AL.limit });
    for (const k of ['niveau', 'scenario', 'status', 'search', 'rule', 'min_score']) if (AL.f[k] !== '') p.set(k, AL.f[k]);
    const d = await api(`/api/runs/${this.run.id}/alerts?` + p);
    AL.rows = d.alerts; AL.total = d.total; this.paint();
  },
  paint() {
    const rows = AL.rows;
    $('#tbl').innerHTML = rows.length ? `<table class="t"><thead><tr><th style="width:34px"><input type="checkbox" id="selAll"></th><th>Risque</th><th>Compte</th><th>Scénarios</th><th>Règles</th><th>Score max</th><th>Marge</th><th>Statut</th><th>Assigné</th></tr></thead><tbody>
      ${rows.map((a) => `<tr class="click" data-aid="${esc(a.alert_id)}"><td onclick="event.stopPropagation()"><input type="checkbox" data-sel="${esc(a.alert_id)}" ${AL.sel.has(a.alert_id) ? 'checked' : ''}></td><td>${riskBadge(a.niveau)}</td><td class="mono">${esc(a.compte)}</td>
      <td>${a.scenarios.map(scChip).join(' ')}</td><td>${a.rules.map((r) => { const d = AL.ruleList.find((x) => x.key === r); return ruleChip(d?.code || r, d?.label); }).join(' ') || '<span class="faint">—</span>'}</td>
      <td style="width:130px"><div class="row" style="gap:8px">${scoreBar(a.score_max, a.niveau === 'eleve' ? 'var(--red)' : 'var(--amber)')}<span class="small">${fmtNum(a.score_max, 3)}</span></div></td><td class="small">${fmtNum(a.marge, 2)}</td><td>${statusBadge(a.status)}</td><td class="small muted">${esc(a.assignee || '—')}</td></tr>`).join('')}</tbody></table>`
      : empty('search', 'Aucune alerte ne correspond', 'Modifiez ou réinitialisez les filtres.');
    $$('#tbl tr[data-aid]').forEach((tr) => (tr.onclick = () => Alerts.open(tr.dataset.aid)));
    $$('#tbl [data-sel]').forEach((c) => (c.onchange = () => { c.checked ? AL.sel.add(c.dataset.sel) : AL.sel.delete(c.dataset.sel); this.paintBulk(); }));
    const sa = $('#selAll'); if (sa) sa.onchange = () => { rows.forEach((a) => (sa.checked ? AL.sel.add(a.alert_id) : AL.sel.delete(a.alert_id))); this.paint(); };
    const from = AL.total ? AL.offset + 1 : 0, to = Math.min(AL.total, AL.offset + AL.limit);
    $('#pager').innerHTML = `<span class="muted small">${fmtInt(from)}–${fmtInt(to)} sur ${fmtInt(AL.total)} alertes</span><div class="row"><button class="btn sm" id="prev" ${AL.offset === 0 ? 'disabled' : ''}>← Précédent</button><button class="btn sm" id="next" ${to >= AL.total ? 'disabled' : ''}>Suivant →</button></div>`;
    $('#prev').onclick = () => { AL.offset = Math.max(0, AL.offset - AL.limit); this.load(); }; $('#next').onclick = () => { AL.offset += AL.limit; this.load(); };
    this.paintBulk();
  },
  paintBulk() { const b = $('#bulk'); if (!b) return; b.style.display = AL.sel.size ? '' : 'none'; $('#bulkN').textContent = AL.sel.size + ' sélectionnée(s)'; },
};

/* ============================ DOSSIER D'ALERTE (tiroir) ============================ */
const Alerts = {
  cur: null, tab: 'synthese',
  async open(id, tab = 'synthese') {
    const a = await apiSafe('/api/alerts/' + id); if (!a) return;
    this.cur = a; this.tab = tab; this.draw(); Drawer.open(this.html());
    this.bind();
  },
  draw() { /* placeholder pour cohérence */ },
  html() {
    const a = this.cur, me = App.cfg.user?.name || '';
    return `<div class="drawer-h"><div class="grow"><div class="small faint mono">${esc(a.alert_id)}</div><div class="row wrap" style="margin-top:2px"><h2 class="mono" style="font-size:20px">${esc(a.compte)}</h2>${riskBadge(a.niveau)}${statusBadge(a.status)}</div>
        <div class="row wrap mt8" style="gap:6px">${a.scenarios.map(scChip).join('')}<span class="small muted">· score max ${fmtNum(a.score_max, 4)} · marge de sévérité ${fmtNum(a.marge, 2)}</span></div></div>
        <button class="btn sm" id="dPrint">${icon('print')} Dossier PDF</button><button class="icon-btn" style="color:var(--text-2)" id="dClose">${icon('x')}</button></div>
      <div class="drawer-b">
        <div class="card mb16"><div class="card-b">
          <div class="row wrap" style="gap:8px">
            <button class="btn sm" data-act="en_revue">${icon('users')} Prendre en charge</button><button class="btn sm" data-act="escalade" style="border-color:var(--purple);color:var(--purple)">${icon('shield')} Escalader (déclaration de soupçon)</button>
            <button class="btn sm" data-act="confirme" style="border-color:var(--red);color:var(--red)">Confirmer</button><button class="btn sm" data-act="faux_positif">Faux positif</button><button class="btn sm" data-act="nouveau">Rouvrir</button></div>
          <div class="row mt8"><input type="text" id="dAssign" placeholder="Assigné à…" value="${esc(a.assignee || '')}" style="width:190px"><button class="btn sm" id="dMe">Me l'assigner</button></div>
          <textarea id="dNote" rows="2" class="mt8" placeholder="Note d'investigation (conservée dans le journal d'audit)…" style="font-family:inherit;font-size:13px">${esc(a.note || '')}</textarea>
          <div class="row mt8" style="justify-content:flex-end"><button class="btn sm primary" id="dSave">Enregistrer note / assignation</button></div></div></div>
        <div class="tabs" id="dTabs">${[['synthese', 'Synthèse'], ['variables', 'Variables'], ['transactions', `Transactions (${a.tx.length})`], ['reseau', 'Réseau'], ['journal', 'Journal']].map(([k, l]) => `<button data-tab="${k}" class="${k === this.tab ? 'active' : ''}">${l}</button>`).join('')}</div>
        <div id="dBody"></div></div>`;
  },
  bind() {
    const a = this.cur;
    $('#dClose').onclick = () => Drawer.close();
    $('#dPrint').onclick = () => this.print();
    $('#dMe').onclick = () => { $('#dAssign').value = App.cfg.user?.name || ''; };
    $$('#drawer [data-act]').forEach((b) => (b.onclick = () => this.update({ status: b.dataset.act, note: $('#dNote').value, assignee: $('#dAssign').value || (b.dataset.act === 'en_revue' ? App.cfg.user?.name : undefined) })));
    $('#dSave').onclick = () => this.update({ note: $('#dNote').value, assignee: $('#dAssign').value });
    $$('#dTabs [data-tab]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.tab; $$('#dTabs button').forEach((x) => x.classList.toggle('active', x === b)); this.body(); }));
    this.body();
  },
  async update(patch) {
    const r = await apiSafe('/api/alerts/' + this.cur.alert_id, { method: 'PATCH', body: patch }); if (!r) return;
    toast('Alerte mise à jour', 'ok'); await this.open(this.cur.alert_id, this.tab);
    if (location.hash.startsWith('#/alerts')) Pages.alerts.reload(); else App.refreshRuns();
  },
  body() {
    Charts.destroy('drawer'); const a = this.cur, el = $('#dBody');
    if (this.tab === 'synthese') el.innerHTML = a.scenarios.map((k) => {
      const sc = a.scores[k], thr = a.thresholds[k], rules = a.rule_details.filter((r) => r.model === k);
      return `<div class="scen-card sc-${k}"><div class="row"><b>${SC[k].label}</b><span class="badge b-gray" style="margin-left:auto">score ${fmtNum(sc, 4)} / seuil ${fmtNum(thr, 3)}</span></div>
        <div class="gauge"><i style="width:${sc * 100}%;background:${SC[k].color}"></i><b style="left:${thr * 100}%" title="Seuil de décision"></b></div>
        <div class="small faint" style="display:flex;justify-content:space-between"><span>0</span><span>seuil ${fmtNum(thr, 3)}</span><span>1</span></div>
        <p style="margin:10px 0 6px;font-weight:550">${esc(a.motifs[k] || '')}</p>
        ${rules.length ? `<div class="small muted" style="font-weight:650;margin-top:8px">Règles métier déclenchées</div>${rules.map((r) => `<div class="row small" style="margin-top:6px;align-items:flex-start">${ruleChip(r.code)}<div><b>${esc(r.label)}</b> - ${esc(r.description)}<div class="faint">Référence : ${esc(r.reference)}</div></div></div>`).join('')}` : '<div class="small faint mt8">Aucune règle explicite déclenchée : signal purement statistique du modèle.</div>'}</div>`;
    }).join('') + (a.other_runs.length ? `<div class="card card-b"><b>Ce compte dans d'autres runs</b>${a.other_runs.map((o) => `<div class="row small mt8">${riskBadge(o.niveau)}${statusBadge(o.status)}<span class="mono faint">${esc(o.run_id)}</span><span class="muted">score ${fmtNum(o.score_max, 3)}</span></div>`).join('')}</div>` : '');
    else if (this.tab === 'variables') el.innerHTML = a.scenarios.map((k) => {
      const feats = a.features[k] || {}, pc = (a.percentiles || {})[k] || {};
      return `<div class="scen-card sc-${k}"><b>${SC[k].label}</b><div class="small faint mb16">Valeur calculée et position du compte dans la population du fichier scoré.</div>${Object.entries(feats).map(([f, v]) => { const p = pc[f]; return `<div class="feat-row"><span>${esc(a.feature_labels[f] || f)}</span><b class="right">${fmtNum(v, 3)}</b><div class="scorebar" title="${p ?? '—'}e centile"><i style="width:${p ?? 0}%;background:${p >= 90 ? 'var(--red)' : p >= 70 ? 'var(--amber)' : 'var(--blue)'}"></i></div><span class="small faint right">${p == null ? '—' : 'P' + Math.round(p)}</span></div>`; }).join('')}</div>`;
    }).join('');
    else if (this.tab === 'transactions') this.tx(el);
    else if (this.tab === 'reseau') this.net(el);
    else el.innerHTML = `<div class="card card-b"><b>Journal d'audit</b>${a.events.length ? a.events.map((e) => `<div class="timeline-item"><span class="faint" style="width:120px">${fmtDate(e.ts)}</span><span><b>${esc(e.user)}</b> - ${esc(e.action)} ${e.detail.status ? `→ ${statusBadge(e.detail.status)}` : ''} ${e.detail.note ? `<i class="muted">« ${esc(e.detail.note)} »</i>` : ''} ${e.detail.assignee ? `<span class="muted">assigné à ${esc(e.detail.assignee)}</span>` : ''}</span></div>`).join('') : '<div class="muted small mt8">Aucune action enregistrée.</div>'}</div>`;
  },
  tx(el) {
    const a = this.cur, tx = a.tx;
    if (!tx.length) { el.innerHTML = empty('file', 'Aucune transaction conservée', 'L\'historique n\'est pas disponible pour cette alerte.'); return; }
    const cps = {}; tx.forEach((t) => { const cp = t.dir === 'out' ? t.receiver : t.sender; const c = (cps[cp] = cps[cp] || { n: 0, out: 0, in: 0 }); c.n++; c[t.dir] += t.amount; });
    const top = Object.entries(cps).sort((x, y) => y[1].out + y[1].in - x[1].out - x[1].in).slice(0, 6);
    el.innerHTML = `<div class="card mb16"><div class="card-h"><h3>Chronologie des opérations</h3><span class="sub">montants sortants (orange) / entrants (vert)</span></div><div class="card-b"><div class="chart-box short"><canvas id="cTx"></canvas></div></div></div>
      <div class="card mb16"><div class="card-b"><b>Principales contreparties</b>${top.map(([cp, v]) => `<div class="row small mt8"><span class="mono grow">${esc(cp)}</span><span class="muted">${v.n} op.</span><span style="color:var(--orange)">↑ ${fmtDh(v.out)}</span><span style="color:var(--green)">↓ ${fmtDh(v.in)}</span></div>`).join('')}</div></div>
      <div class="card"><div class="tbl-wrap" style="max-height:340px"><table class="t"><thead><tr><th>Date</th><th></th><th>Contrepartie</th><th class="num">Montant</th><th>Type</th><th>Ligne</th></tr></thead><tbody>${tx.map((t) => `<tr><td class="small">${esc(t.date.replace('T', ' ').slice(0, 16))}</td><td>${t.dir === 'out' ? '<span style="color:var(--orange)">↑ émis</span>' : '<span style="color:var(--green)">↓ reçu</span>'}</td><td class="mono small">${esc(t.dir === 'out' ? t.receiver : t.sender)}</td><td class="num">${fmtDh(t.amount)}</td><td class="small">${esc(t.type)}</td><td class="faint small">${t.row}</td></tr>`).join('')}</tbody></table></div></div>`;
    const sorted = [...tx].sort((x, y) => x.date.localeCompare(y.date));
    Charts.make('drawer', 'cTx', { type: 'bar', data: { labels: sorted.map((t) => t.date.slice(0, 10)), datasets: [{ label: 'Montant', data: sorted.map((t) => t.amount), backgroundColor: sorted.map((t) => t.dir === 'out' ? '#F75E1F' : '#12B04E'), borderRadius: 3 }] }, options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { maxTicksLimit: 8 }, grid: { display: false } } } } });
  },
  net(el) {
    const a = this.cur, tx = a.tx, cps = {};
    tx.forEach((t) => { const cp = t.dir === 'out' ? t.receiver : t.sender; const c = (cps[cp] = cps[cp] || { out: 0, in: 0, n: 0 }); c[t.dir] += t.amount; c.n++; });
    const nodes = Object.entries(cps).sort((x, y) => y[1].out + y[1].in - x[1].out - x[1].in).slice(0, 14);
    if (!nodes.length) { el.innerHTML = empty('layers', 'Pas de contreparties', ''); return; }
    const W = 700, H = 460, cx = W / 2, cy = H / 2, R = 175, maxV = Math.max(...nodes.map(([, v]) => v.out + v.in));
    const parts = nodes.map(([cp, v], i) => {
      const ang = (i / nodes.length) * Math.PI * 2 - Math.PI / 2, x = cx + R * Math.cos(ang), y = cy + R * 0.82 * Math.sin(ang);
      const w = 1.5 + 7 * Math.sqrt((v.out + v.in) / maxV), col = v.out >= v.in ? '#F75E1F' : '#12B04E', mix = v.out > 0 && v.in > 0;
      const lx = cx + (R + 34) * Math.cos(ang), ly = cy + (R + 34) * 0.82 * Math.sin(ang);
      return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${col}" stroke-width="${w}" opacity=".55" ${mix ? 'stroke-dasharray="7 4"' : ''}/><circle cx="${x}" cy="${y}" r="${7 + 6 * Math.sqrt((v.out + v.in) / maxV)}" fill="${col}"/><text x="${lx}" y="${ly}" font-size="10.5" text-anchor="${Math.cos(ang) > 0.25 ? 'start' : Math.cos(ang) < -0.25 ? 'end' : 'middle'}" fill="currentColor" font-family="monospace">${esc(cp.length > 12 ? cp.slice(0, 11) + '…' : cp)}</text>`;
    }).join('');
    el.innerHTML = `<div class="card"><div class="card-h"><h3>Réseau de contreparties</h3><span class="sub">épaisseur ∝ montant échangé · trait plein orange = surtout émis, vert = surtout reçu, pointillé = aller-retour</span></div><div class="card-b"><svg viewBox="0 0 ${W} ${H}" style="width:100%;color:var(--text)">${parts}<circle cx="${cx}" cy="${cy}" r="26" fill="#041C40"/><text x="${cx}" y="${cy + 4}" font-size="10" text-anchor="middle" fill="#fff" font-weight="700">COMPTE</text></svg></div></div>`;
  },
  print() {
    const a = this.cur, run = App.currentRun();
    $('#printArea').innerHTML = `<div style="font-family:Arial,sans-serif;font-size:12px;line-height:1.5">
      <div style="display:flex;justify-content:space-between;border-bottom:3px solid #0E933F;padding-bottom:8px"><div><h1 style="margin:0;font-size:20px">Dossier d'investigation AML</h1><div>Document interne - confidentiel</div></div><div style="text-align:right">${esc(App.cfg.tenant)}<br>Édité le ${new Date().toLocaleString('fr-FR')}<br>par ${esc(App.cfg.user?.name || '')}</div></div>
      <h2 style="font-size:15px;margin:16px 0 6px">Compte ${esc(a.compte)} - risque ${LEVEL[a.niveau]?.label || a.niveau}</h2>
      <table style="width:100%;border-collapse:collapse" border="1" cellpadding="5"><tr><td>Alerte</td><td>${esc(a.alert_id)}</td><td>Run</td><td>${esc(a.run_id)} (${esc(run?.filename || '')})</td></tr><tr><td>Statut</td><td>${STATUS[a.status]?.label}</td><td>Assigné à</td><td>${esc(a.assignee || '—')}</td></tr><tr><td>Score max</td><td>${fmtNum(a.score_max, 4)}</td><td>Marge de sévérité</td><td>${fmtNum(a.marge, 2)}</td></tr></table>
      ${a.scenarios.map((k) => `<h3 style="font-size:13px;margin:14px 0 4px">${SC[k].label} - score ${fmtNum(a.scores[k], 4)} (seuil ${fmtNum(a.thresholds[k], 3)})</h3><p style="margin:2px 0"><b>Motif :</b> ${esc(a.motifs[k])}</p>${a.rule_details.filter((r) => r.model === k).map((r) => `<div>• <b>${r.code}</b> ${esc(r.label)} - ${esc(r.description)} <i>(${esc(r.reference)})</i></div>`).join('')}
        <table style="width:100%;border-collapse:collapse;margin-top:6px" border="1" cellpadding="3">${Object.entries(a.features[k] || {}).map(([f, v]) => `<tr><td>${esc(a.feature_labels[f] || f)}</td><td style="text-align:right">${fmtNum(v, 3)}</td></tr>`).join('')}</table>`).join('')}
      <h3 style="font-size:13px;margin:14px 0 4px">Dernières transactions (${Math.min(a.tx.length, 25)} sur ${a.tx.length})</h3>
      <table style="width:100%;border-collapse:collapse" border="1" cellpadding="3"><tr><th>Date</th><th>Sens</th><th>Contrepartie</th><th>Montant</th><th>Type</th></tr>${a.tx.slice(0, 25).map((t) => `<tr><td>${esc(t.date.replace('T', ' ').slice(0, 16))}</td><td>${t.dir === 'out' ? 'émis' : 'reçu'}</td><td>${esc(t.dir === 'out' ? t.receiver : t.sender)}</td><td style="text-align:right">${fmtDh(t.amount)}</td><td>${esc(t.type)}</td></tr>`).join('')}</table>
      <h3 style="font-size:13px;margin:14px 0 4px">Note de l'analyste</h3><div style="border:1px solid #999;min-height:50px;padding:6px">${esc(a.note || '')}</div>
      <h3 style="font-size:13px;margin:14px 0 4px">Journal</h3>${a.events.map((e) => `<div>${fmtDate(e.ts)} - ${esc(e.user)} - ${esc(e.action)} ${esc(e.detail.status || '')}</div>`).join('')}
      <div style="margin-top:36px;display:flex;justify-content:space-between"><div>Analyste : ____________________</div><div>Responsable conformité : ____________________</div></div></div>`;
    window.print();
  },
};

/* ============================ HISTORIQUE DES RUNS ============================ */
Pages.runs = {
  title: 'Historique des runs',
  async render(view) {
    const d = await api('/api/runs?limit=200'); const runs = d.runs.filter((r) => r.status === 'done'); const sel = new Set();
    view.innerHTML = `<div class="page-head"><div><h1>Historique des runs</h1><p>Chaque scoring est conservé avec son mapping, ses seuils, sa qualité de données et ses alertes (traçabilité).</p></div>
      <div class="actions"><button class="btn" id="cmp" disabled>Comparer 2 runs</button><a class="btn primary" href="#/scoring">${icon('upload')} Nouveau scoring</a></div></div>
      <div class="card">${runs.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th></th><th>Date</th><th>Fichier</th><th class="num">Lignes</th><th class="num">Comptes</th><th class="num">Alertes</th><th class="num">Élevé</th><th>Traitement</th><th class="num">Durée</th><th>Origine</th></tr></thead><tbody>
        ${runs.map((r) => { const c = r.status_counts || {}, open = (c.nouveau || 0) + (c.en_revue || 0); return `<tr class="click" data-id="${esc(r.id)}"><td onclick="event.stopPropagation()"><input type="checkbox" data-c="${esc(r.id)}"></td><td class="small">${fmtDate(r.created_at)}</td><td><b>${esc(r.filename || r.id)}</b> ${r.is_baseline ? '<span class="badge b-teal">référence</span>' : ''}<div class="mono faint small">${esc(r.id)}</div></td><td class="num">${fmtInt(r.n_rows_valid)}</td><td class="num">${fmtInt(r.n_accounts)}</td><td class="num"><b>${fmtInt(r.n_alerts)}</b></td><td class="num" style="color:var(--red)"><b>${fmtInt(r.n_high)}</b></td><td class="small">${open ? `<span class="badge b-blue">${fmtInt(open)} à traiter</span>` : '<span class="badge b-green">traité</span>'}</td><td class="num">${fmtDur(r.duration_s)}</td><td class="small muted">${esc(r.source === 'api' ? 'API' : 'Interface')} · ${esc(r.created_by || '')}</td></tr>`; }).join('')}</tbody></table></div>`
        : empty('history', 'Aucun run', 'Les scorings apparaîtront ici.', `<a class="btn primary" href="#/scoring">Nouveau scoring</a>`)}</div><div id="cmpOut"></div>`;
    $$('tr[data-id]').forEach((tr) => (tr.onclick = () => (location.hash = '#/run/' + tr.dataset.id)));
    $$('[data-c]').forEach((c) => (c.onchange = () => { c.checked ? sel.add(c.dataset.c) : sel.delete(c.dataset.c); if (sel.size > 2) { const first = [...sel][0]; sel.delete(first); $(`[data-c="${first}"]`).checked = false; } $('#cmp').disabled = sel.size !== 2; }));
    $('#cmp').onclick = async () => {
      const [x, y] = [...sel].map((id) => runs.find((r) => r.id === id)).sort((p, q) => p.created_at - q.created_at);
      const c = await apiSafe(`/api/runs/${x.id}/compare/${y.id}`); if (!c) return;
      const list = (title, arr, cls) => `<div class="card"><div class="card-h"><h3>${title}</h3><span class="badge ${cls}">${arr.length}</span></div><div class="tbl-wrap" style="max-height:300px"><table class="t"><tbody>${arr.map((a) => `<tr class="click" data-aid="${esc(a.alert_id)}"><td>${riskBadge(a.niveau)}</td><td class="mono">${esc(a.compte)}</td><td class="small">${a.scenarios.join(', ')}</td><td class="small">${fmtNum(a.score_max, 3)}</td></tr>`).join('') || '<tr><td class="muted">Aucun</td></tr>'}</tbody></table></div></div>`;
      $('#cmpOut').innerHTML = `<h3 class="mt16 mb16">Comparaison : ${esc(x.filename)} → ${esc(y.filename)}</h3><div class="grid g3">${list('Nouvelles alertes', c.new, 'b-red')}${list('Alertes persistantes', c.persistent, 'b-amber')}${list('Alertes disparues', c.resolved, 'b-green')}</div>`;
      $$('#cmpOut tr[data-aid]').forEach((tr) => (tr.onclick = () => Alerts.open(tr.dataset.aid)));
    };
  },
};

/* ============================ DÉTAIL D'UN RUN ============================ */
const RD = { tab: 'resume' };
Pages.run = {
  title: 'Détail du run',
  async render(view, [id]) {
    const run = await apiSafe('/api/runs/' + id); if (!run) { view.innerHTML = callout('err', 'Run introuvable'); return; }
    this.run = run; this.view = view; App.setRun(id);
    const mgr = App.cfg.user?.role === 'manager';
    view.innerHTML = `<div class="page-head"><div><div class="small faint"><a href="#/runs">← Historique</a></div><h1>${esc(run.filename || run.id)}</h1><p><span class="mono">${esc(run.id)}</span> · ${fmtDate(run.created_at)} · ${esc(run.created_by || '')} ${run.is_baseline ? '<span class="badge b-teal">run de référence (dérive)</span>' : ''}</p></div>
      <div class="actions"><a class="btn" href="#/alerts">${icon('alert')} Alertes</a><button class="btn" data-fmt="package">${icon('download')} Paquet d'ingestion</button>${mgr ? `<button class="btn" id="setBase">Définir comme référence</button><button class="btn danger" id="delRun">${icon('trash')}</button>` : ''}</div></div>
      <div class="kpis">${kpi('Alertes', fmtInt(run.n_alerts), { ico: 'alert', color: 'var(--amber)', bg: 'var(--amber-bg)' })}${kpi('Risque élevé', fmtInt(run.n_high), { ico: 'shield', color: 'var(--red)', bg: 'var(--red-bg)' })}${kpi('Comptes', fmtInt(run.n_accounts), { ico: 'users', color: 'var(--teal)', bg: 'var(--teal-bg)' })}${kpi('Lignes valides', fmtInt(run.n_rows_valid), { ico: 'db', delta: `${fmtInt(run.n_rows)} au total` })}${kpi('Durée', fmtDur(run.duration_s), { ico: 'bolt', color: 'var(--green)', bg: 'var(--green-bg)', delta: fmtInt(run.timings?.rows_per_s) + ' lignes/s' })}</div>
      <div class="tabs" id="rdTabs">${[['resume', 'Résumé'], ['seuils', 'Distribution & seuils'], ['qualite', 'Qualité des données'], ['perf', 'Performance mesurée'], ['config', 'Mapping & options']].map(([k, l]) => `<button data-tab="${k}" class="${k === RD.tab ? 'active' : ''}">${l}</button>`).join('')}</div><div id="rdBody"></div>`;
    $$('[data-fmt]').forEach((b) => (b.onclick = () => download(`/api/runs/${id}/export?format=${b.dataset.fmt}`)));
    if ($('#setBase')) $('#setBase').onclick = async () => { await apiSafe(`/api/runs/${id}/baseline`, { method: 'POST' }); toast('Run de référence défini', 'ok'); App.refreshRuns(); this.render(view, [id]); };
    if ($('#delRun')) $('#delRun').onclick = () => { if (confirm('Supprimer ce run et ses alertes ?')) apiSafe('/api/runs/' + id, { method: 'DELETE' }).then(async () => { await App.refreshRuns(); location.hash = '#/runs'; }); };
    $$('#rdTabs [data-tab]').forEach((b) => (b.onclick = () => { RD.tab = b.dataset.tab; $$('#rdTabs button').forEach((x) => x.classList.toggle('active', x === b)); this.body(); }));
    this.body();
  },
  body() {
    Charts.destroy('page'); const r = this.run, el = $('#rdBody'), sm = r.summary || {};
    if (RD.tab === 'resume') {
      el.innerHTML = `<div class="card mb16"><div class="tbl-wrap"><table class="t"><thead><tr><th>Modèle</th><th class="num">Comptes scorés</th><th class="num">Alertes</th><th class="num">Seuil appliqué</th><th class="num">Seuil défaut</th><th class="num">Score moyen</th><th class="num">P95</th><th>Règles déclenchées</th><th class="num">Temps</th></tr></thead><tbody>
        ${Object.entries(sm.models || {}).map(([k, m]) => `<tr><td>${scChip(k)}</td><td class="num">${fmtInt(m.n_accounts)}</td><td class="num"><b>${fmtInt(m.n_alerts)}</b></td><td class="num">${fmtNum(m.threshold, 3)} ${Math.abs(m.threshold - m.default_threshold) > 1e-9 ? '<span class="badge b-amber">modifié</span>' : ''}</td><td class="num faint">${fmtNum(m.default_threshold, 3)}</td><td class="num">${fmtNum(m.score_mean, 4)}</td><td class="num">${fmtNum(m.score_p95, 4)}</td><td class="small">${Object.entries(m.rules_count || {}).filter(([, n]) => n > 0).map(([rk, n]) => `${ruleChip(rk.split('_')[0])} ${fmtInt(n)}`).join(' · ') || '—'}</td><td class="num">${fmtDur(r.timings?.[k + '_s'])}</td></tr>`).join('')}</tbody></table></div></div>
        <div class="grid g2"><div class="card"><div class="card-h"><h3>Alertes par scénario</h3></div><div class="card-b"><div class="chart-box"><canvas id="cS"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h3>Temps de traitement par étape</h3></div><div class="card-b"><div class="chart-box"><canvas id="cT"></canvas></div></div></div></div>`;
      const bs = sm.by_scenario || {};
      Charts.make('page', 'cS', { type: 'bar', data: { labels: Object.keys(bs).map((k) => SC[k].short), datasets: [{ data: Object.values(bs), backgroundColor: Object.keys(bs).map((k) => SC[k].color), borderRadius: 6 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { grid: { display: false } } } } });
      const tm = Object.entries(r.timings || {}).filter(([k]) => k.endsWith('_s') && k !== 'total_s');
      Charts.make('page', 'cT', { type: 'bar', data: { labels: tm.map(([k]) => k.replace('_s', '')), datasets: [{ data: tm.map(([, v]) => v), backgroundColor: '#3E7BFA', borderRadius: 6 }] }, indexAxis: 'y', options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { title: { display: true, text: 'secondes' } } } } });
    } else if (RD.tab === 'seuils') this.thresholds(el);
    else if (RD.tab === 'qualite') el.innerHTML = `<div class="card"><div class="card-b" style="max-width:760px">${qualityPanel(r.quality)}</div></div>`;
    else if (RD.tab === 'perf') this.perf(el);
    else el.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h"><h3>Mapping utilisé</h3><div class="right"><button class="btn sm" id="dlMap">${icon('download')} JSON</button></div></div><div class="card-b"><pre class="code">${esc(JSON.stringify(r.mapping, null, 2))}</pre></div></div><div class="card"><div class="card-h"><h3>Options & traçabilité</h3></div><div class="card-b"><pre class="code">${esc(JSON.stringify({ options: r.options, input_sha256: r.input_sha256, source: r.source, created_by: r.created_by }, null, 2))}</pre></div></div></div>`;
    if ($('#dlMap')) $('#dlMap').onclick = () => { const b = new Blob([JSON.stringify(r.mapping, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'mapping_' + r.id + '.json'; a.click(); };
  },
  thresholds(el) {
    const r = this.run, keys = Object.keys(r.hist || {}), sm = r.summary.models, cur = {};
    keys.forEach((k) => (cur[k] = sm[k].threshold));
    el.innerHTML = `${callout('info', 'Le graphique montre la distribution des scores des comptes. Déplacez le curseur pour <b>simuler l\'effet d\'un autre seuil</b> sur le volume d\'alertes du modèle, puis relancez le scoring avec ces seuils.')}
      <div class="grid g3">${keys.map((k) => `<div class="card"><div class="card-h"><h3>${SC[k].label}</h3></div><div class="card-b"><div class="chart-box short"><canvas id="h_${k}"></canvas></div>
        <div class="row mt8"><span class="small muted">Seuil</span><input type="range" min="0.5" max="1" step="0.001" value="${cur[k]}" data-k="${k}"><b id="tv_${k}" style="width:52px;text-align:right">${fmtNum(cur[k], 3)}</b></div>
        <div class="small muted" id="tc_${k}"></div></div></div>`).join('')}</div>
      <div class="row mt16"><button class="btn primary" id="rerun" ${r.can_rerun ? '' : 'disabled'}>${icon('refresh')} Relancer avec ces seuils</button>${r.can_rerun ? '' : '<span class="small muted">Fichier source expiré (conservé 24 h) - réimportez-le pour relancer.</span>'}</div>`;
    const above = (k, t) => { const h = r.hist[k]; let n = 0; if (t >= 0.9) { const i0 = Math.ceil((t - 0.9) / 0.001 - 1e-9); for (let i = i0; i < 100; i++) n += h.fine[i]; } else { const i0 = Math.ceil(t / 0.02 - 1e-9); for (let i = i0; i < 50; i++) n += h.coarse[i]; } return n; };
    const charts = {};
    keys.forEach((k) => {
      const thrLine = { id: 'thr' + k, afterDraw(c) { const x = c.scales.x.getPixelForValue(cur[k] * 50 - 0.5), { top, bottom } = c.chartArea, g = c.ctx; g.save(); g.strokeStyle = '#E5484D'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(x, top); g.lineTo(x, bottom); g.stroke(); g.restore(); } };
      charts[k] = Charts.make('page', 'h_' + k, { type: 'bar', data: { labels: r.hist[k].coarse.map((_, i) => (i / 50).toFixed(2)), datasets: [{ data: r.hist[k].coarse, backgroundColor: SC[k].color, borderRadius: 2 }] }, plugins: [thrLine], options: { plugins: { legend: { display: false }, tooltip: { callbacks: { title: (i) => 'Score ≥ ' + i[0].label } } }, scales: { y: { type: 'logarithmic', min: 0.8, ticks: { callback: (v) => (Number.isInteger(Math.log10(v)) ? v : '') } }, x: { ticks: { maxTicksLimit: 6 }, grid: { display: false } } } } });
      const upd = () => { $('#tv_' + k).textContent = fmtNum(cur[k], 3); $('#tc_' + k).innerHTML = `≈ <b>${fmtInt(above(k, cur[k]))}</b> compte(s) au-dessus du seuil <span class="faint">(run : ${fmtInt(sm[k].n_alerts)} au seuil ${fmtNum(sm[k].threshold, 3)})</span>`; charts[k] && charts[k].draw(); };
      $(`input[data-k="${k}"]`).oninput = (e) => { cur[k] = +e.target.value; upd(); }; upd();
    });
    $('#rerun').onclick = async () => {
      const d = await apiSafe(`/api/runs/${r.id}/rerun`, { method: 'POST', body: { options: { ...r.options, thresholds: cur } } }); if (!d) return;
      toast('Nouveau scoring lancé…'); try { const j = await pollJob(d.job_id); await App.refreshRuns(); location.hash = '#/run/' + j.run_id; } catch (e) { toast(e.message, 'err'); }
    };
  },
  perf(el) {
    const ev = this.run.evaluation;
    if (!ev) { el.innerHTML = callout('info', `<div><b>Aucune étiquette dans ce fichier.</b> Pour mesurer la précision, le rappel et la courbe ROC sur vos propres données, ajoutez une colonne 0/1 (ex. <code>Is_laundering</code>) et mappez-la au champ « Is_laundering » à l'import. Sans étiquettes, la précision « terrain » est estimée à partir des décisions des analystes (voir Monitoring).</div>`); return; }
    const ms = Object.entries(ev.models);
    el.innerHTML = `<div class="kpis">${kpi('Précision système', fmtPct(ev.system.precision), { ico: 'shield', delta: 'au moins un modèle alerte' })}${kpi('Rappel système', fmtPct(ev.system.recall), { ico: 'activity', color: 'var(--teal)', bg: 'var(--teal-bg)' })}${kpi('Comptes positifs', fmtInt(ev.n_positive), { ico: 'alert', color: 'var(--red)', bg: 'var(--red-bg)', delta: 'sur ' + fmtInt(ev.n_accounts) })}${kpi('Détectés / manqués', fmtInt(ev.system.tp) + ' / ' + fmtInt(ev.system.fn), { ico: 'check', color: 'var(--green)', bg: 'var(--green-bg)' })}</div>
      <div class="card mb16"><div class="tbl-wrap"><table class="t"><thead><tr><th>Modèle</th><th class="num">Précision</th><th class="num">Rappel</th><th class="num">F1</th><th class="num">ROC AUC</th><th class="num">AP</th><th class="num">TP</th><th class="num">FP</th><th class="num">FN</th><th class="num">TN</th></tr></thead><tbody>${ms.map(([k, m]) => `<tr><td>${scChip(k)}</td><td class="num">${fmtPct(m.precision)}</td><td class="num">${fmtPct(m.recall)}</td><td class="num">${fmtNum(m.f1, 3)}</td><td class="num">${fmtNum(m.roc_auc, 3)}</td><td class="num">${fmtNum(m.average_precision, 3)}</td><td class="num">${fmtInt(m.tp)}</td><td class="num">${fmtInt(m.fp)}</td><td class="num">${fmtInt(m.fn)}</td><td class="num">${fmtInt(m.tn)}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="grid g2"><div class="card"><div class="card-h"><h3>Courbe ROC</h3></div><div class="card-b"><div class="chart-box"><canvas id="cRoc"></canvas></div></div></div><div class="card"><div class="card-h"><h3>Courbe précision / rappel</h3></div><div class="card-b"><div class="chart-box"><canvas id="cPr"></canvas></div></div></div></div>
      ${ev.by_typology?.length ? `<div class="card mt16"><div class="card-h"><h3>Détection par typologie</h3></div><div class="tbl-wrap"><table class="t"><thead><tr><th>Typologie</th><th class="num">Comptes</th><th class="num">Détectés</th><th>Rappel</th></tr></thead><tbody>${ev.by_typology.map((t) => `<tr><td>${esc(t.typology)}</td><td class="num">${fmtInt(t.n)}</td><td class="num">${fmtInt(t.detected)}</td><td style="width:220px"><div class="row" style="gap:8px">${scoreBar(t.recall, 'var(--green)')}<span class="small">${fmtPct(t.recall, 0)}</span></div></td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
    const ds = (key, xy) => ms.filter(([, m]) => m[key]).map(([k, m]) => ({ label: SC[k].short, data: m[key].map((p) => ({ x: p[0], y: p[1] })), borderColor: SC[k].color, backgroundColor: SC[k].color, showLine: true, pointRadius: 0, tension: 0 }));
    Charts.make('page', 'cRoc', { type: 'scatter', data: { datasets: [...ds('roc'), { label: 'Hasard', data: [{ x: 0, y: 0 }, { x: 1, y: 1 }], borderColor: '#94A3B8', borderDash: [5, 5], showLine: true, pointRadius: 0 }] }, options: { scales: { x: { min: 0, max: 1, title: { display: true, text: 'Taux de faux positifs' } }, y: { min: 0, max: 1, title: { display: true, text: 'Taux de vrais positifs' } } }, plugins: { legend: { position: 'bottom' } } } });
    Charts.make('page', 'cPr', { type: 'scatter', data: { datasets: ds('pr') }, options: { scales: { x: { min: 0, max: 1, title: { display: true, text: 'Rappel' } }, y: { min: 0, max: 1.02, title: { display: true, text: 'Précision' } } }, plugins: { legend: { position: 'bottom' } } } });
  },
};
