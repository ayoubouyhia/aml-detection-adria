/* Pages : Vue d'ensemble + Nouveau scoring (assistant en 4 étapes) */

async function pollJob(jid, onProgress) {
  for (;;) {
    const j = await api('/api/jobs/' + jid);
    if (onProgress) onProgress(j);
    if (j.status === 'done') return j;
    if (j.status === 'error') throw new Error(j.error || j.message || 'Échec du scoring');
    await new Promise((r) => setTimeout(r, 600));
  }
}

async function launchDemo() {
  toast('Lancement du jeu de démonstration…');
  try {
    const { job_id } = await api('/api/demo', { method: 'POST' });
    const j = await pollJob(job_id);
    App.setRun(j.run_id); await App.refreshRuns(); toast('Démonstration terminée', 'ok'); location.hash = '#/overview'; App.route();
  } catch (e) { toast(e.message, 'err'); }
}

function qualityPanel(q) {
  if (!q) return '';
  const col = q.quality_score >= 95 ? 'var(--green)' : q.quality_score >= 80 ? 'var(--amber)' : 'var(--red)';
  const nulls = Object.entries(q.null_rates || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const pts = Object.entries(q.payment_types || {}).slice(0, 8), maxPt = Math.max(1, ...pts.map((p) => p[1]));
  return `<div class="row" style="gap:18px;align-items:center">
      <div class="ring" style="background:conic-gradient(${col} ${q.quality_score * 3.6}deg, var(--border) 0)"><b>${fmtNum(q.quality_score, 0)}</b></div>
      <div class="grow"><div style="font-weight:650;font-size:15px">Score de qualité des données</div>
        <div class="muted small">${fmtInt(q.n_valid)} lignes exploitables sur ${fmtInt(q.n_rows)} (${fmtInt(q.n_dropped)} écartées)</div></div></div>
    <div class="grid g2 mt16" style="gap:10px">
      ${[['Comptes émetteurs', fmtInt(q.n_accounts_senders)], ['Comptes bénéficiaires', fmtInt(q.n_accounts_receivers)], ['Période', q.date_min ? fmtDay(q.date_min) + ' → ' + fmtDay(q.date_max) : '—'],
        ['Montant médian / max', fmtDh(q.amount_median) + ' / ' + fmtDh(q.amount_max)], ['Auto-virements', fmtInt(q.self_transfers)], ['Lignes dupliquées', q.duplicate_rows == null ? 'non calculé' : fmtInt(q.duplicate_rows)]]
        .map(([a, b]) => `<div style="padding:8px 10px;background:var(--surface-2);border-radius:9px;border:1px solid var(--border)"><div class="small faint">${a}</div><div style="font-weight:650;font-size:13px">${b}</div></div>`).join('')}
    </div>
    ${(q.issues || []).map((m) => callout('err', esc(m))).join('')}${(q.warnings || []).map((m) => callout('warn', esc(m))).join('')}
    ${nulls.length ? `<div class="mt16"><div class="small muted" style="font-weight:600;margin-bottom:6px">Valeurs manquantes par champ mappé</div>${nulls.map(([k, v]) => `<div class="row small" style="margin-bottom:4px"><span style="width:120px">${esc(k)}</span><div class="progress grow" style="height:6px"><i style="width:${Math.min(100, v)}%;background:var(--amber)"></i></div><span style="width:52px;text-align:right">${fmtNum(v, 1)} %</span></div>`).join('')}</div>` : ''}
    ${pts.length ? `<div class="mt16"><div class="small muted" style="font-weight:600;margin-bottom:6px">Types d'opération</div>${pts.map(([k, v]) => `<div class="row small" style="margin-bottom:4px"><span style="width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(k)}">${esc(k)}</span><div class="progress grow" style="height:6px"><i style="width:${v / maxPt * 100}%;background:var(--blue)"></i></div><span style="width:60px;text-align:right">${fmtInt(v)}</span></div>`).join('')}</div>` : ''}`;
}

/* ============================ VUE D'ENSEMBLE ============================ */
Pages.overview = {
  title: "Vue d'ensemble",
  async render(view) {
    const ov = await api('/api/overview');
    const runId = App.runId;
    if (!runId) {
      view.innerHTML = `<div class="page-head"><div><h1>Bienvenue sur AML Platform</h1><p>Détection du blanchiment de capitaux par apprentissage automatique - 3 modèles orchestrés, alertes expliquées, exports prêts pour l'ingestion.</p></div></div>
        <div class="card">${empty('shield', 'Aucun scoring pour le moment', 'Importez un fichier de transactions bancaires (CSV ou Excel, toute taille) ou lancez le jeu de démonstration pour découvrir la plateforme.',
          `<a class="btn primary" href="#/scoring">${icon('upload')} Importer un fichier</a><button class="btn" id="demoBtn">${icon('play')} Lancer la démo</button>`)}</div>
        <div class="grid g3 mt16">${ov.models.map((m) => `<div class="card card-b"><div class="row"><span class="dot" style="background:${SC[m.key].color}"></span><b>${m.label}</b></div><div class="muted small mt8">Validation out-of-time : précision ${fmtPct(m.precision)} · rappel ${fmtPct(m.recall)}</div></div>`).join('')}</div>`;
      $('#demoBtn').onclick = launchDemo; return;
    }
    const run = await api('/api/runs/' + runId);
    const trend = ov.trend, idx = trend.findIndex((t) => t.id === runId), prev = idx > 0 ? trend[idx - 1] : null;
    const dlt = (cur, pv, invert = true) => { if (pv == null) return ''; const d = cur - pv; if (d === 0) return '= run précédent'; return `${d > 0 ? '▲' : '▼'} ${fmtInt(Math.abs(d))} vs run précédent`; };
    const dcls = (cur, pv) => pv == null || cur === pv ? '' : cur > pv ? 'up' : 'down';
    const sm = run.summary || {}, tm = run.timings || {};
    const wf = run.status_counts || {}, wfTotal = Object.values(wf).reduce((a, b) => a + b, 0) || 1;
    const bv = ov.business_value || {};
    const ratio = bv.regles_seules && bv.modele_ml ? Math.round(bv.regles_seules.alertes_par_jour / bv.modele_ml.alertes_par_jour) : null;
    view.innerHTML = `
      <div class="page-head"><div><h1>Vue d'ensemble</h1><p>Run <b>${esc(run.filename || run.id)}</b> · ${fmtDate(run.created_at)} · période ${sm.date_range?.[0] ? fmtDay(sm.date_range[0]) + ' → ' + fmtDay(sm.date_range[1]) : '—'}</p></div>
        <div class="actions"><a class="btn" href="#/run/${esc(run.id)}">${icon('file')} Détail du run</a><a class="btn primary" href="#/alerts">${icon('alert')} Traiter les alertes</a></div></div>
      <div class="kpis">
        ${kpi('Transactions analysées', fmtInt(run.n_rows_valid), { ico: 'db', delta: run.n_rows !== run.n_rows_valid ? fmtInt(run.n_rows - run.n_rows_valid) + ' écartées' : 'toutes valides' })}
        ${kpi('Comptes scorés', fmtInt(run.n_accounts), { ico: 'users', color: 'var(--teal)', bg: 'var(--teal-bg)' })}
        ${kpi('Alertes générées', fmtInt(run.n_alerts), { ico: 'alert', color: 'var(--amber)', bg: 'var(--amber-bg)', delta: dlt(run.n_alerts, prev?.n_alerts), deltaCls: dcls(run.n_alerts, prev?.n_alerts) })}
        ${kpi('Risque élevé', fmtInt(run.n_high), { ico: 'shield', color: 'var(--red)', bg: 'var(--red-bg)', delta: dlt(run.n_high, prev?.n_high), deltaCls: dcls(run.n_high, prev?.n_high) })}
        ${kpi("Taux d'alerte", fmtNum(sm.alert_rate_pct, 2) + ' %', { ico: 'trend', color: 'var(--purple)', bg: 'var(--purple-bg)', delta: 'alertes / comptes scorés' })}
        ${kpi('Performance', fmtDur(run.duration_s), { ico: 'bolt', color: 'var(--green)', bg: 'var(--green-bg)', delta: fmtInt(tm.rows_per_s) + ' lignes / s' })}
      </div>
      <div class="grid g-21 mb16">
        <div class="card"><div class="card-h"><h3>Alertes par run</h3><span class="sub">risque élevé vs moyen</span></div><div class="card-b"><div class="chart-box"><canvas id="cTrend"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h3>Répartition par scénario</h3></div><div class="card-b"><div class="chart-box"><canvas id="cScen"></canvas></div></div></div>
      </div>
      <div class="grid g-21 mb16">
        <div class="card"><div class="card-h"><h3>File de travail prioritaire</h3><span class="sub">alertes à traiter, classées par risque</span><div class="right"><a class="btn sm" href="#/alerts">Tout voir</a></div></div><div class="tbl-wrap" id="queue"><div class="card-b faint">Chargement…</div></div></div>
        <div class="card"><div class="card-h"><h3>Avancement du traitement</h3></div><div class="card-b">
          <div class="stackbar">${['nouveau', 'en_revue', 'escalade', 'confirme', 'faux_positif'].map((s, i) => `<i style="width:${(wf[s] || 0) / wfTotal * 100}%;background:${['#3E7BFA', '#E9A20B', '#8B5CF6', '#E5484D', '#94A3B8'][i]}"></i>`).join('')}</div>
          <div class="mt16" style="display:grid;gap:8px">${Object.keys(STATUS).map((s, i) => `<div class="row small"><i class="dot" style="background:${['#3E7BFA', '#E9A20B', '#8B5CF6', '#E5484D', '#94A3B8'][i]}"></i><span class="grow">${STATUS[s].label}</span><b>${fmtInt(wf[s] || 0)}</b></div>`).join('')}</div>
          <div class="hint mt16">Précision « terrain » mesurée automatiquement à partir des décisions (confirmé / faux positif) : voir Monitoring.</div></div></div>
      </div>
      <div class="grid g3 mb16">${ov.models.map((m) => { const st = (sm.models || {})[m.key] || {};
        return `<div class="card card-b" style="border-top:3px solid ${SC[m.key].color}"><div class="row"><b>${m.label}</b><span class="badge b-gray" style="margin-left:auto">${fmtInt(st.n_alerts || 0)} alertes</span></div>
          <div class="grid g2 mt8" style="gap:8px"><div><div class="small faint">Précision (validation)</div><div style="font-size:20px;font-weight:700">${fmtPct(m.precision)}</div></div><div><div class="small faint">Rappel (validation)</div><div style="font-size:20px;font-weight:700">${fmtPct(m.recall)}</div></div></div>
          <div class="small muted mt8">Seuil de décision <b>${fmtNum(st.threshold ?? m.threshold, 3)}</b>${st.threshold != null && Math.abs(st.threshold - m.threshold) > 1e-9 ? ' <span class="badge b-amber">modifié</span>' : ''} · score moyen ${fmtNum(st.score_mean, 3)}</div></div>`; }).join('')}</div>
      ${ratio ? `<div class="card"><div class="card-h"><h3>Valeur métier démontrée (validation out-of-time SAML-D)</h3></div><div class="card-b row wrap" style="gap:30px">
        <div><div class="small faint">Moteur de règles seul</div><div style="font-size:26px;font-weight:700;color:var(--red)">${fmtNum(bv.regles_seules.alertes_par_jour, 0)} <span class="small muted">alertes / jour</span></div></div>
        <div style="font-size:24px;color:var(--orange)">→</div>
        <div><div class="small faint">Avec le modèle ML</div><div style="font-size:26px;font-weight:700;color:var(--green)">${fmtNum(bv.modele_ml.alertes_par_jour, 1)} <span class="small muted">alertes / jour</span></div></div>
        <div class="badge b-green" style="font-size:14px;padding:6px 14px">÷ ${fmtInt(ratio)} de charge de travail</div></div></div>` : ''}`;
    // graphiques
    const lbl = (t) => new Date(t.created_at * 1000).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' ' + new Date(t.created_at * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    Charts.make('page', 'cTrend', { type: 'bar', data: { labels: trend.map(lbl), datasets: [
      { label: 'Risque élevé', data: trend.map((t) => t.n_high), backgroundColor: '#E5484D', borderRadius: 4 },
      { label: 'Risque moyen', data: trend.map((t) => t.n_alerts - t.n_high), backgroundColor: '#F5A524', borderRadius: 4 }] },
      options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: 'bottom' } } } });
    const bs = sm.by_scenario || {};
    Charts.make('page', 'cScen', { type: 'doughnut', data: { labels: Object.keys(bs).map((k) => SC[k].label), datasets: [{ data: Object.values(bs), backgroundColor: Object.keys(bs).map((k) => SC[k].color), borderWidth: 0 }] },
      options: { cutout: '64%', plugins: { legend: { position: 'bottom' } } } });
    const q = await api(`/api/runs/${runId}/alerts?limit=8&status=nouveau,en_revue`);
    $('#queue').innerHTML = q.alerts.length ? `<table class="t"><thead><tr><th>Risque</th><th>Compte</th><th>Scénarios</th><th>Score</th><th>Statut</th></tr></thead><tbody>${q.alerts.map((a) => `<tr class="click" data-aid="${esc(a.alert_id)}"><td>${riskBadge(a.niveau)}</td><td class="mono">${esc(a.compte)}</td><td>${a.scenarios.map(scChip).join(' ')}</td><td style="width:110px">${scoreBar(a.score_max, a.niveau === 'eleve' ? 'var(--red)' : 'var(--amber)')}</td><td>${statusBadge(a.status)}</td></tr>`).join('')}</tbody></table>`
      : `<div class="card-b">${empty('check', 'File vide', 'Toutes les alertes de ce run ont été traitées.')}</div>`;
    $$('#queue tr[data-aid]').forEach((tr) => (tr.onclick = () => Alerts.open(tr.dataset.aid)));
  },
};

/* ============================ NOUVEAU SCORING ============================ */
const Wiz = { step: 1, up: null, mapping: null, options: null, inspect: null, running: false };
const DATE_FORMATS = [['', 'Détection automatique'], ['%d/%m/%Y', 'JJ/MM/AAAA'], ['%d/%m/%Y %H:%M', 'JJ/MM/AAAA hh:mm'], ['%m/%d/%Y', 'MM/JJ/AAAA'], ['%Y-%m-%d', 'AAAA-MM-JJ'], ['%Y-%m-%d %H:%M:%S', 'AAAA-MM-JJ hh:mm:ss'], ['%d-%m-%Y', 'JJ-MM-AAAA'], ['%Y%m%d', 'AAAAMMJJ']];
const CASH_RE = /cash|esp[eè]ce|versement|retrait|d[eé]p[oô]t|liquide/i;

Pages.scoring = {
  title: 'Nouveau scoring',
  async render(view) { if (!Wiz.running) Object.assign(Wiz, { step: 1, up: null, mapping: null, options: null, inspect: null }); this.view = view; this.draw(); },
  stepper() {
    const steps = ['Fichier', 'Mapping & qualité', 'Paramètres', 'Exécution'];
    return `<div class="stepper">${steps.map((s, i) => `<div class="step ${Wiz.step === i + 1 ? 'active' : Wiz.step > i + 1 ? 'done' : ''}"><span class="n">${Wiz.step > i + 1 ? '✓' : i + 1}</span>${s}</div>`).join('')}</div>`;
  },
  draw() {
    const head = `<div class="page-head"><div><h1>Nouveau scoring</h1><p>Importez des transactions, contrôlez le mapping et la qualité, ajustez les seuils, puis lancez l'analyse des 3 modèles.</p></div>
      <div class="actions"><a class="btn" href="/api/v1/templates/transactions.csv" download>${icon('download')} Gabarit CSV</a></div></div>`;
    this.view.innerHTML = head + this.stepper() + `<div id="wizBody"></div>`;
    [null, this.s1, this.s2, this.s3, this.s4][Wiz.step].call(this);
  },
  /* ---- étape 1 ---- */
  s1() {
    $('#wizBody').innerHTML = `<div class="drop" id="drop"><input type="file" id="file" accept=".csv,.txt,.xlsx,.xls" hidden>
        <div class="ico">${icon('upload')}</div><h3>Glissez votre fichier de transactions ici</h3>
        <p class="muted">ou cliquez pour parcourir · CSV (séparateur et encodage détectés automatiquement) ou Excel · <b>aucune limite de taille</b></p>
        <div id="upProg" style="max-width:420px;margin:16px auto 0;display:none"><div class="progress"><i id="upBar" style="width:0"></i></div><div class="small muted mt8" id="upTxt"></div></div></div>
      <div class="grid g3 mt16">
        <div class="card card-b"><b>Tout format bancaire</b><p class="muted small" style="margin:6px 0 0">Les colonnes sont reconnues automatiquement (FR/EN, exports core banking). Vous validez ou corrigez le mapping à l'étape suivante et pouvez l'enregistrer en profil réutilisable.</p></div>
        <div class="card card-b"><b>Contrôle qualité intégré</b><p class="muted small" style="margin:6px 0 0">Dates illisibles, montants invalides, comptes vides, doublons, auto-virements : signalés avant l'analyse, avec score de qualité.</p></div>
        <div class="card card-b"><b>Pas de données sous la main ?</b><p class="muted small" style="margin:6px 0 8px">Lancez le jeu de démonstration multi-scénarios (structuring, cash, réseau).</p><button class="btn sm" id="demoBtn2">${icon('play')} Lancer la démo</button></div></div>`;
    const drop = $('#drop'), file = $('#file');
    drop.onclick = () => file.click();
    file.onchange = () => file.files[0] && this.upload(file.files[0]);
    ['dragover', 'dragenter'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (ev) => ev.dataTransfer.files[0] && this.upload(ev.dataTransfer.files[0]));
    $('#demoBtn2').onclick = launchDemo;
  },
  upload(f) {
    $('#upProg').style.display = 'block'; $('#upTxt').textContent = `${f.name} · ${fmtBytes(f.size)}`;
    const x = new XMLHttpRequest(); x.open('POST', '/api/uploads');
    x.upload.onprogress = (e) => { if (e.lengthComputable) { $('#upBar').style.width = (e.loaded / e.total * 100) + '%'; $('#upTxt').textContent = `${f.name} · ${fmtBytes(e.loaded)} / ${fmtBytes(e.total)}`; if (e.loaded === e.total) $('#upTxt').textContent = 'Analyse du fichier (détection du format et du mapping)…'; } };
    x.onload = () => {
      let d = {}; try { d = JSON.parse(x.responseText); } catch { /* */ }
      if (x.status >= 300) { toast(d.error || 'Échec de l\'import', 'err'); $('#upProg').style.display = 'none'; return; }
      Wiz.up = d; Wiz.mapping = d.mapping; Wiz.inspect = d.inspect; Wiz.ptValues = d.payment_type_values || [];
      this.autoCash(); Wiz.step = 2; this.draw();
    };
    x.onerror = () => { toast('Erreur réseau pendant l\'import', 'err'); $('#upProg').style.display = 'none'; };
    const fd = new FormData(); fd.append('file', f); x.send(fd);
  },
  autoCash() {
    const cur = new Set(Wiz.mapping.cash_values || []);
    (Wiz.ptValues || []).forEach((v) => { if (CASH_RE.test(v.value) && !/cash/i.test(v.value)) cur.add(v.value); });
    Wiz.mapping.cash_values = [...cur];
  },
  /* ---- étape 2 ---- */
  s2() {
    const d = Wiz.up, m = Wiz.mapping, cols = d.columns;
    const rows = d.canonical_fields.map((f) => {
      const cur = m.columns[f.key] || '', det = d.detection[f.key], same = det && det.column === cur;
      const conf = !cur ? '' : same ? `<span class="conf ${det.confidence >= .85 ? 'hi' : det.confidence >= .6 ? 'mid' : 'lo'}">auto ${Math.round(det.confidence * 100)} %</span>` : '<span class="conf mid">manuel</span>';
      return `<tr><td style="width:190px"><b>${esc(f.column)}</b> ${f.required ? '<span class="badge b-red" style="font-size:10px">requis</span>' : ''}<div class="small faint">${esc(f.description)}</div></td>
        <td><select data-map="${f.key}"><option value="">— non mappé —</option>${cols.map((c) => `<option value="${esc(c)}" ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></td><td style="width:90px">${conf}</td></tr>`;
    }).join('');
    const mappedSet = new Set(Object.values(m.columns));
    const prev = d.preview;
    $('#wizBody').innerHTML = `
      <div class="card mb16"><div class="card-b row wrap"><div>${icon('file')}</div><div class="grow"><b>${esc(d.filename)}</b><div class="small muted">${fmtBytes(d.size)} · ${fmtInt(d.n_rows)} lignes · ${d.columns.length} colonnes · ${d.meta.kind === 'csv' ? `séparateur « ${d.meta.delimiter === '\t' ? 'tab' : d.meta.delimiter} » · ${d.meta.encoding}` : 'Excel'}</div></div>
        <select id="profSel" style="max-width:220px"><option value="">Appliquer un profil de mapping…</option>${(d.profiles || []).map((p) => `<option>${esc(p.name)}</option>`).join('')}</select>
        <button class="btn sm" id="saveProf">Enregistrer comme profil</button></div></div>
      <div class="grid g-21"><div>
        <div class="card mb16"><div class="card-h"><h3>Correspondance des colonnes</h3><span class="sub">vers le schéma canonique</span></div><div class="tbl-wrap"><table class="t map-table"><tbody>${rows}</tbody></table></div></div>
        <div class="card mb16"><div class="card-h"><h3>Formats & valeurs</h3></div><div class="card-b grid g2" style="gap:14px">
          <div><label class="small muted">Format de date</label><select id="dfmt" style="width:100%">${DATE_FORMATS.map(([v, l]) => `<option value="${v}" ${(m.date_format || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <label class="row small mt8"><input type="checkbox" id="dayfirst" ${m.dayfirst ? 'checked' : ''}> Jour en premier (détection automatique)</label></div>
          <div><label class="small muted">Séparateur décimal des montants</label><select id="dsep" style="width:100%"><option value="auto" ${m.decimal_separator === 'auto' ? 'selected' : ''}>Automatique</option><option value="," ${m.decimal_separator === ',' ? 'selected' : ''}>Virgule (1 234,56)</option><option value="." ${m.decimal_separator === '.' ? 'selected' : ''}>Point (1,234.56)</option></select></div>
          <div style="grid-column:1/-1" id="ptBox"></div></div></div>
        <div class="card"><div class="card-h"><h3>Aperçu du fichier</h3><span class="sub">12 premières lignes · colonnes mappées en vert</span></div><div class="card-b"><div class="preview-wrap"><table class="t"><thead><tr>${d.columns.map((c) => `<th class="${mappedSet.has(c) ? 'mapped' : ''}">${esc(c)}</th>`).join('')}</tr></thead><tbody>${prev.map((r) => `<tr>${d.columns.map((c) => `<td>${esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></div>
      </div>
      <div><div class="card" style="position:sticky;top:76px"><div class="card-h"><h3>Contrôle qualité</h3><span class="sub" id="qNote">échantillon de 100 000 lignes</span></div><div class="card-b" id="qPanel"></div></div></div></div>
      <div class="row mt16" style="justify-content:space-between"><button class="btn" id="back">← Changer de fichier</button><button class="btn primary" id="next">Continuer vers les paramètres →</button></div>`;
    this.ptBox(); this.qual();
    $$('select[data-map]').forEach((s) => (s.onchange = () => { if (s.value) m.columns[s.dataset.map] = s.value; else delete m.columns[s.dataset.map]; this.reinspect(true); }));
    $('#dfmt').onchange = (e) => { m.date_format = e.target.value || null; this.reinspect(); };
    $('#dayfirst').onchange = (e) => { m.dayfirst = e.target.checked; this.reinspect(); };
    $('#dsep').onchange = (e) => { m.decimal_separator = e.target.value; this.reinspect(); };
    $('#profSel').onchange = (e) => { const p = (d.profiles || []).find((x) => x.name === e.target.value); if (p) { const ok = Object.values(p.mapping.columns || {}).every((c) => cols.includes(c)); if (!ok) toast('Ce profil référence des colonnes absentes de ce fichier', 'err'); else { Wiz.mapping = JSON.parse(JSON.stringify(p.mapping)); toast('Profil appliqué', 'ok'); this.reinspect(true, true); } } };
    $('#saveProf').onclick = () => Modal.open(`<h3>Enregistrer le mapping comme profil</h3><p class="muted small">Réutilisable pour les prochains fichiers de la même source (et via l'API : <code>?profile=nom</code>).</p><input type="text" id="pname" style="width:100%;margin:10px 0" placeholder="ex. Core banking - export quotidien"><div class="row" style="justify-content:flex-end"><button class="btn" onclick="Modal.close()">Annuler</button><button class="btn primary" id="pok">Enregistrer</button></div>`) || ($('#pok').onclick = async () => { const n = $('#pname').value.trim(); if (!n) return; await apiSafe('/api/profiles', { method: 'POST', body: { name: n, mapping: Wiz.mapping } }); Modal.close(); toast('Profil enregistré', 'ok'); const r = await api('/api/profiles'); d.profiles = r.profiles; });
    $('#back').onclick = () => { Wiz.step = 1; this.draw(); };
    $('#next').onclick = () => {
      const miss = d.canonical_fields.filter((f) => f.required && !m.columns[f.key]);
      if (miss.length) return toast('Champs requis non mappés : ' + miss.map((f) => f.column).join(', '), 'err');
      if (Wiz.inspect && !Wiz.inspect.ok) return toast(Wiz.inspect.error, 'err');
      Wiz.options = Wiz.options || { models: Object.keys(SC), thresholds: {}, marge_risque_eleve: 0.5 };
      Wiz.step = 3; this.draw();
    };
  },
  ptBox() {
    const box = $('#ptBox'); if (!box) return;
    const vals = Wiz.ptValues || [];
    if (!Wiz.mapping.columns.payment_type || !vals.length) { box.innerHTML = callout('warn', 'Aucune colonne « type d\'opération » mappée : les règles liées aux espèces (R3, R5-R8) ne pourront pas se déclencher.'); return; }
    const cash = new Set(Wiz.mapping.cash_values || []);
    box.innerHTML = `<label class="small muted">Quelles valeurs de « ${esc(Wiz.mapping.columns.payment_type)} » correspondent à des opérations en espèces ?</label>
      <div class="row wrap mt8" style="gap:8px">${vals.map((v) => `<label class="badge ${cash.has(v.value) || /cash/i.test(v.value) ? 'b-amber' : 'b-gray'}" style="cursor:pointer;padding:5px 10px"><input type="checkbox" data-cash="${esc(v.value)}" ${cash.has(v.value) || /cash/i.test(v.value) ? 'checked' : ''} ${/cash/i.test(v.value) ? 'disabled' : ''}> ${esc(v.value)} <span class="faint">(${fmtInt(v.count)})</span></label>`).join('')}</div>`;
    $$('input[data-cash]', box).forEach((c) => (c.onchange = () => { const s = new Set(Wiz.mapping.cash_values || []); c.checked ? s.add(c.dataset.cash) : s.delete(c.dataset.cash); Wiz.mapping.cash_values = [...s]; this.ptBox(); this.reinspect(); }));
  },
  qual() { $('#qPanel').innerHTML = Wiz.inspect?.ok ? qualityPanel(Wiz.inspect.quality) : callout('err', esc(Wiz.inspect?.error || 'Mapping incomplet')); },
  reinspect: debounce(async function (redraw, full) {
    const r = await apiSafe(`/api/uploads/${Wiz.up.upload_id}/inspect`, { method: 'POST', body: { mapping: Wiz.mapping } });
    if (!r) return; Wiz.inspect = r; if (r.payment_type_values) Wiz.ptValues = r.payment_type_values;
    if (redraw || full) Pages.scoring.draw(); else { Pages.scoring.ptBox(); Pages.scoring.qual(); }
  }, 450),
  /* ---- étape 3 ---- */
  s3() {
    const o = Wiz.options, defs = {};
    apiSafe('/api/models').then((r) => { if (!r) return; r.models.forEach((m) => (defs[m.key] = m)); draw(); });
    const self = this;
    function draw() {
      $('#wizBody').innerHTML = `<div class="grid g-21"><div>
        <div class="card mb16"><div class="card-h"><h3>Modèles à exécuter et seuils de décision</h3></div><div class="card-b" style="display:grid;gap:12px">
        ${Object.keys(SC).map((k) => { const m = defs[k]; if (!m) return ''; const on = o.models.includes(k), thr = o.thresholds[k] ?? m.threshold;
          return `<div class="model-card ${on ? '' : 'off'}" style="border-left:4px solid ${SC[k].color}"><div class="row"><label class="switch"><input type="checkbox" data-on="${k}" ${on ? 'checked' : ''}><i></i></label><b>${SC[k].label}</b><span class="faint small" style="margin-left:auto">précision ${fmtPct(m.precision)} · rappel ${fmtPct(m.recall)} (validation)</span></div>
            <div class="row mt8" style="opacity:${on ? 1 : .5}"><span class="small muted" style="width:100px">Seuil de décision</span><input type="range" data-thr="${k}" min="0.5" max="1" step="0.001" value="${thr}" ${on ? '' : 'disabled'}><input type="number" data-thrn="${k}" min="0.5" max="1" step="0.001" value="${thr}" style="width:86px" ${on ? '' : 'disabled'}><button class="btn sm" data-reset="${k}" ${on ? '' : 'disabled'}>Défaut (${fmtNum(m.threshold, 3)})</button></div>
            <div class="hint">Plus le seuil est haut, plus les alertes sont rares et précises (mais le rappel baisse). Le seuil par défaut est celui optimisé sur la validation out-of-time.</div></div>`; }).join('')}
        </div></div>
        <div class="card"><div class="card-h"><h3>Niveau de risque « élevé »</h3></div><div class="card-b"><div class="row"><span class="small muted" style="width:170px">Marge de sévérité ≥</span><input type="range" id="marge" min="0.1" max="0.95" step="0.05" value="${o.marge_risque_eleve}"><b id="margeV" style="width:44px;text-align:right">${o.marge_risque_eleve}</b></div>
          <div class="hint">Un compte est « risque élevé » s'il déclenche <b>au moins 2 scénarios</b> OU si son score dépasse le seuil d'au moins cette marge (0 = juste au-dessus du seuil, 1 = score maximal).</div></div></div>
      </div><div><div class="card" style="position:sticky;top:76px"><div class="card-h"><h3>Récapitulatif</h3></div><div class="card-b">
        <div class="small muted">Fichier</div><div style="font-weight:650">${esc(Wiz.up.filename)}</div>
        <div class="small muted mt8">Volume</div><div style="font-weight:650">${fmtInt(Wiz.up.n_rows)} lignes · ${fmtBytes(Wiz.up.size)}</div>
        <div class="small muted mt8">Qualité</div><div style="font-weight:650">${Wiz.inspect?.ok ? fmtNum(Wiz.inspect.quality.quality_score, 0) + ' / 100' : '—'}</div>
        ${Wiz.up.n_rows > 300000 ? callout('info', 'Fichier volumineux : le traitement peut durer plusieurs minutes. Vous pouvez quitter la page, le run continue et apparaîtra dans l\'historique.') : ''}
        <button class="btn primary mt16" style="width:100%;justify-content:center" id="run">${icon('play')} Lancer l'analyse</button>
        <button class="btn mt8" style="width:100%;justify-content:center" id="back">← Mapping</button></div></div></div></div>`;
      $$('[data-on]').forEach((c) => (c.onchange = () => { const k = c.dataset.on; o.models = c.checked ? [...new Set([...o.models, k])] : o.models.filter((x) => x !== k); draw(); }));
      $$('[data-thr]').forEach((r) => (r.oninput = () => { o.thresholds[r.dataset.thr] = +r.value; $(`[data-thrn="${r.dataset.thr}"]`).value = r.value; }));
      $$('[data-thrn]').forEach((r) => (r.onchange = () => { const v = Math.min(1, Math.max(.5, +r.value || .5)); o.thresholds[r.dataset.thrn] = v; draw(); }));
      $$('[data-reset]').forEach((b) => (b.onclick = () => { delete o.thresholds[b.dataset.reset]; draw(); }));
      $('#marge').oninput = (e) => { o.marge_risque_eleve = +e.target.value; $('#margeV').textContent = e.target.value; };
      $('#back').onclick = () => { Wiz.step = 2; self.draw(); };
      $('#run').onclick = () => { if (!o.models.length) return toast('Sélectionnez au moins un modèle', 'err'); self.start(); };
    }
    draw();
  },
  /* ---- étape 4 ---- */
  s4() { $('#wizBody').innerHTML = '<div class="card card-b"><div class="skeleton" style="height:120px"></div></div>'; },
  async start() {
    let job;
    try { job = await api('/api/runs', { method: 'POST', body: { upload_id: Wiz.up.upload_id, mapping: Wiz.mapping, options: Wiz.options } }); } catch (e) { return toast(e.message, 'err'); }
    Wiz.step = 4; Wiz.running = true; this.draw();
    const stages = [['lecture', 'Lecture du fichier'], ['mapping', 'Normalisation et contrôle qualité'], ...Wiz.options.models.map((k) => [k, 'Scoring : ' + SC[k].label]), ['consolidation', 'Consolidation des alertes par compte'], ['historique', 'Historique des comptes en alerte & évaluation']];
    const paint = (j) => {
      const cur = j.stage === 'evaluation' ? 'historique' : j.stage; const ci = stages.findIndex((s) => s[0] === cur);
      $('#wizBody').innerHTML = `<div class="card"><div class="card-b"><div class="row"><h3>Analyse en cours…</h3><span class="muted small" style="margin-left:auto">${esc(j.message || '')}</span></div>
        <div class="progress mt8" style="height:10px"><i style="width:${(j.progress || 0) * 100}%"></i></div><div class="small muted mt8">${Math.round((j.progress || 0) * 100)} %</div>
        <div class="stage-list mt16">${stages.map((s, i) => { const st = j.status === 'done' || i < ci ? 'ok' : i === ci ? 'run' : ''; return `<div class="stage ${st}"><span class="si">${st === 'ok' ? '✓' : st === 'run' ? '↻' : i + 1}</span>${s[1]}</div>`; }).join('')}</div></div></div>`;
    };
    try {
      const j = await pollJob(job.job_id, paint); Wiz.running = false;
      App.setRun(j.run_id); await App.refreshRuns(); const run = await api('/api/runs/' + j.run_id);
      if (!$('#wizBody')) return;
      $('#wizBody').innerHTML = `<div class="card"><div class="card-b" style="text-align:center;padding:34px"><div class="ico" style="width:60px;height:60px;border-radius:18px;background:var(--green-bg);color:var(--green);display:grid;place-items:center;margin:0 auto 12px">${icon('check')}</div>
        <h2>Analyse terminée en ${fmtDur(run.duration_s)}</h2><p class="muted">${fmtInt(run.n_rows_valid)} transactions · ${fmtInt(run.n_accounts)} comptes scorés</p>
        <div class="row" style="justify-content:center;gap:30px;margin:18px 0"><div><div style="font-size:30px;font-weight:700">${fmtInt(run.n_alerts)}</div><div class="small muted">alertes</div></div><div><div style="font-size:30px;font-weight:700;color:var(--red)">${fmtInt(run.n_high)}</div><div class="small muted">risque élevé</div></div></div>
        <div class="row" style="justify-content:center"><a class="btn primary" href="#/alerts">${icon('alert')} Traiter les alertes</a><a class="btn" href="#/run/${esc(run.id)}">${icon('file')} Détail du run</a><a class="btn" href="#/overview">Vue d'ensemble</a></div></div></div>`;
    } catch (e) {
      Wiz.running = false;
      $('#wizBody').innerHTML = `<div class="card card-b">${callout('err', '<b>Échec du scoring :</b> ' + esc(e.message))}<div class="row"><button class="btn" id="back">← Modifier le mapping</button></div></div>`;
      $('#back').onclick = () => { Wiz.step = 2; this.draw(); };
    }
  },
};
