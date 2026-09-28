/* Pages : Monitoring des modèles, Modèles & règles, Intégration & API */

/* ============================ MONITORING ============================ */
const MON = { live: true, sig: '', at: 0 };
Pages.monitoring = {
  title: 'Monitoring des modèles',
  async render(view) {
    this.view = view; MON.sig = ''; MON.live = true;
    await this.refresh(true);
    App.every(() => { if (MON.live) this.refresh(false); this.tick(); }, 5000);
    App.every(() => this.tick(), 1000);
  },
  tick() { const e = $('#monAgo'); if (e) e.textContent = 'actualisé il y a ' + Math.max(0, Math.round(Date.now() / 1000 - MON.at)) + ' s'; },
  async refresh(first) {
    let d; try { d = await api('/api/monitoring'); } catch (e) { return; }
    MON.at = Date.now() / 1000;
    const sig = JSON.stringify([d.series, d.events, d.feedback, d.workflow, d.health]);
    if (sig === MON.sig && !first) return this.tick();
    MON.sig = sig; this.paint(d);
  },
  paint(d) {
    Charts.destroy('page');
    const s = d.system, H = { stable: ['b-green', 'Modèles stables', 'Aucune dérive significative détectée par rapport à la référence.'], surveillance: ['b-amber', 'À surveiller', 'Une dérive modérée (PSI 0,10 – 0,25) est observée sur au moins un modèle.'], alerte: ['b-red', 'Dérive détectée', 'Dérive forte (PSI ≥ 0,25) : vérifier la qualité des données et envisager un ré-entraînement.'] }[d.health];
    const ser = d.series;
    if (!ser.length) { this.view.innerHTML = `<div class="page-head"><div><h1>Monitoring des modèles</h1></div></div><div class="card">${empty('activity', 'Pas encore de données de surveillance', 'Chaque scoring alimente automatiquement ces indicateurs (volumes, taux d\'alerte, dérive, latence).', `<a class="btn primary" href="#/scoring">Nouveau scoring</a><button class="btn" onclick="launchDemo()">Lancer la démo</button>`)}</div>`; return; }
    const wf = d.workflow, wfTot = Object.values(wf).reduce((a, b) => a + b, 0) || 1, wcol = ['#3E7BFA', '#E9A20B', '#8B5CF6', '#E5484D', '#94A3B8'];
    this.view.innerHTML = `
      <div class="page-head"><div><h1>Monitoring des modèles</h1><p>Performance, dérive des données et charge opérationnelle, mesurées en continu à chaque scoring.</p></div>
        <div class="actions"><span class="pill-live ${MON.live ? '' : 'off'}" id="livePill"><i></i><span id="monAgo">actualisé à l'instant</span></span><button class="btn sm" id="liveBtn">${MON.live ? 'Pause' : 'Reprendre'}</button></div></div>
      <div class="card mb16"><div class="card-b row wrap" style="gap:18px"><span class="badge ${H[0]}" style="font-size:14px;padding:7px 16px">${H[1]}</span><div class="grow"><div>${H[2]}</div><div class="small muted">Référence de comparaison : ${d.drift_reference ? (d.drift_reference.kind === 'baseline' ? 'run de référence' : 'run précédent') + ' <span class="mono">' + esc(d.drift_reference.run_id) + '</span>' : 'aucune (au moins 2 runs nécessaires)'} · seuils PSI : &lt; 0,10 stable · 0,10–0,25 surveillance · ≥ 0,25 alerte</div></div></div></div>
      <div class="kpis">${kpi('Runs exécutés', fmtInt(s.n_runs), { ico: 'history' })}${kpi('Dernier run', ago(s.last_run_at), { ico: 'clock', color: 'var(--teal)', bg: 'var(--teal-bg)' })}${kpi('Latence moyenne', fmtDur(s.avg_duration_s), { ico: 'bolt', color: 'var(--amber)', bg: 'var(--amber-bg)', delta: '10 derniers runs' })}${kpi('Débit', fmtInt(s.avg_rows_per_s) + ' l/s', { ico: 'trend', color: 'var(--purple)', bg: 'var(--purple-bg)', delta: 'lignes traitées par seconde' })}${kpi('Alertes en base', fmtInt(s.n_alerts_total), { ico: 'alert', color: 'var(--red)', bg: 'var(--red-bg)' })}${kpi('Disponibilité', uptime(s.uptime_s), { ico: 'shield', color: 'var(--green)', bg: 'var(--green-bg)', delta: Object.values(s.models_loaded).every(Boolean) ? '3 modèles chargés' : 'modèle manquant' })}</div>
      <div class="grid g2 mb16"><div class="card"><div class="card-h"><h3>Taux d'alerte par run</h3><span class="sub">alertes / comptes scorés (%)</span></div><div class="card-b"><div class="chart-box"><canvas id="mRate"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h3>Alertes par scénario</h3><span class="sub">évolution par run</span></div><div class="card-b"><div class="chart-box"><canvas id="mScen"></canvas></div></div></div></div>
      <div class="grid g3 mb16"><div class="card"><div class="card-h"><h3>Débit de traitement</h3><span class="sub">lignes / seconde</span></div><div class="card-b"><div class="chart-box short"><canvas id="mThr"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h3>Durée du run</h3><span class="sub">secondes</span></div><div class="card-b"><div class="chart-box short"><canvas id="mDur"></canvas></div></div></div>
        <div class="card"><div class="card-h"><h3>Qualité des données entrantes</h3><span class="sub">score /100</span></div><div class="card-b"><div class="chart-box short"><canvas id="mQ"></canvas></div></div></div></div>
      <div class="card mb16"><div class="card-h"><h3>Performance : référence d'entraînement vs terrain</h3><span class="sub">la précision « terrain » vient des décisions des analystes (confirmé/escaladé vs faux positif)</span></div><div class="tbl-wrap"><table class="t"><thead><tr><th>Modèle</th><th>Version</th><th class="num">Précision (validation)</th><th class="num">Rappel (validation)</th><th class="num">Seuil</th><th class="num">Alertes revues</th><th class="num">Précision terrain</th><th class="num">Écart</th></tr></thead><tbody>
        ${Object.entries(d.reference).map(([k, r]) => { const f = d.feedback[k]; const dl = f.delta; return `<tr><td>${scChip(k)}</td><td class="mono small">${esc(r.model_version || '—')}<div class="faint">${esc(r.trained_at || '')}</div></td><td class="num">${fmtPct(r.precision)}</td><td class="num">${fmtPct(r.recall)}</td><td class="num">${fmtNum(r.threshold, 3)}</td><td class="num">${f.n_reviewed ? `${fmtInt(f.vrai)} ✓ / ${fmtInt(f.faux)} ✗` : '<span class="faint">aucune décision</span>'}</td><td class="num"><b>${fmtPct(f.precision_live)}</b></td><td class="num">${dl == null ? '<span class="faint">—</span>' : `<span class="badge ${dl < -0.15 ? 'b-red' : dl < -0.05 ? 'b-amber' : 'b-green'}">${dl > 0 ? '+' : ''}${fmtNum(dl * 100, 1)} pts</span>`}</td></tr>`; }).join('')}</tbody></table></div>
        <div class="card-b small muted">Traitez les alertes (Confirmer / Faux positif) pour alimenter la précision terrain en temps réel. Avec un fichier étiqueté, la performance mesurée (précision, rappel, ROC) est calculée automatiquement.</div></div>
      ${d.labelled.length ? `<div class="card mb16"><div class="card-h"><h3>Performance mesurée sur fichiers étiquetés</h3><span class="sub">précision / rappel du système par run</span></div><div class="card-b"><div class="chart-box short"><canvas id="mLab"></canvas></div></div></div>` : ''}
      <h3 class="mb16" style="margin-top:8px">Dérive des données</h3>
      ${d.drift ? `<div class="grid g3 mb16">${Object.entries(d.drift).map(([k, dr]) => `<div class="card" style="border-top:3px solid ${SC[k].color}"><div class="card-h"><h3>${SC[k].label}</h3><div class="right"><span class="badge ${{ stable: 'b-green', surveillance: 'b-amber', alerte: 'b-red', na: 'b-gray' }[dr.status]}">${{ stable: 'Stable', surveillance: 'Surveillance', alerte: 'Alerte', na: 'n/a' }[dr.status]}</span></div></div><div class="card-b">
        <div class="row small"><span class="muted">PSI des scores</span><b style="margin-left:auto">${dr.score_psi == null ? 'n/a (échantillon &lt; 30)' : fmtNum(dr.score_psi, 3)}</b></div>
        <div class="small faint mt8" style="font-weight:600">Variables les plus dérivées</div>
        ${dr.features.slice(0, 6).map((f) => `<div class="row small" style="margin-top:6px"><span style="width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(f.label)}">${esc(f.label)}</span><div class="progress grow" style="height:6px"><i style="width:${Math.min(100, f.psi / 0.5 * 100)}%;background:${f.psi >= .25 ? 'var(--red)' : f.psi >= .1 ? 'var(--amber)' : 'var(--green)'}"></i></div><b style="width:44px;text-align:right">${fmtNum(f.psi, 2)}</b></div>`).join('') || '<div class="small faint mt8">Échantillon trop petit pour calculer la dérive.</div>'}
        <div class="small muted mt8">${dr.n_features_alert} variable(s) en alerte · ${dr.n_features_watch} en surveillance</div></div></div>`).join('')}</div>` : callout('info', 'La dérive se calcule dès le 2e run (comparaison au run précédent, ou à un run de référence défini dans le détail d\'un run).')}
      <div class="grid g-12 mb16"><div class="card"><div class="card-h"><h3>Traitement des alertes</h3></div><div class="card-b"><div class="stackbar">${['nouveau', 'en_revue', 'escalade', 'confirme', 'faux_positif'].map((st, i) => `<i style="width:${(wf[st] || 0) / wfTot * 100}%;background:${wcol[i]}"></i>`).join('')}</div>
        <div class="mt16" style="display:grid;gap:8px">${Object.keys(STATUS).map((st, i) => `<div class="row small"><i class="dot" style="background:${wcol[i]}"></i><span class="grow">${STATUS[st].label}</span><b>${fmtInt(wf[st] || 0)}</b></div>`).join('')}</div></div></div>
        <div class="card"><div class="card-h"><h3>Journal d'activité</h3><span class="sub">audit en temps réel</span></div><div class="card-b" style="max-height:290px;overflow:auto">${d.events.map((e) => `<div class="timeline-item"><span class="faint" style="width:112px;flex:none">${fmtDate(e.ts)}</span><span><b>${esc(e.user)}</b> · ${esc(e.entity_type)} <span class="mono small">${esc(String(e.entity_id).slice(0, 30))}</span> · ${esc(e.action)} ${e.detail?.status ? statusBadge(e.detail.status) : ''}</span></div>`).join('') || '<div class="muted small">Aucun événement.</div>'}</div></div></div>`;
    $('#liveBtn').onclick = () => { MON.live = !MON.live; $('#liveBtn').textContent = MON.live ? 'Pause' : 'Reprendre'; $('#livePill').classList.toggle('off', !MON.live); };
    this.tick();
    const lbl = ser.map((x) => new Date(x.created_at * 1000).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
    const line = (id, label, data, color, opts = {}) => Charts.make('page', id, { type: 'line', data: { labels: lbl, datasets: [{ label, data, borderColor: color, backgroundColor: color + '22', fill: true, tension: .3, pointRadius: 3 }] }, options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { maxTicksLimit: 5 }, grid: { display: false } }, y: { beginAtZero: true, ...(opts.y || {}) } } } });
    line('mRate', "Taux d'alerte (%)", ser.map((x) => x.alert_rate_pct), '#E9A20B');
    Charts.make('page', 'mScen', { type: 'bar', data: { labels: lbl, datasets: Object.keys(SC).map((k) => ({ label: SC[k].short, data: ser.map((x) => x.by_scenario?.[k] || 0), backgroundColor: SC[k].color, borderRadius: 3 })) }, options: { plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true, ticks: { maxTicksLimit: 5 }, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } } } });
    line('mThr', 'lignes/s', ser.map((x) => x.rows_per_s), '#8B5CF6'); line('mDur', 's', ser.map((x) => x.duration_s), '#3E7BFA'); line('mQ', 'qualité', ser.map((x) => x.quality_score), '#12A594', { y: { min: 0, max: 100 } });
    if (d.labelled.length) Charts.make('page', 'mLab', { type: 'line', data: { labels: d.labelled.map((x) => new Date(x.created_at * 1000).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })), datasets: [{ label: 'Précision', data: d.labelled.map((x) => x.system.precision), borderColor: '#0E933F', tension: .3 }, { label: 'Rappel', data: d.labelled.map((x) => x.system.recall), borderColor: '#E5484D', tension: .3 }] }, options: { plugins: { legend: { position: 'bottom' } }, scales: { y: { min: 0, max: 1 } } } });
  },
};

/* ============================ MODÈLES & RÈGLES ============================ */
Pages.models = {
  title: 'Modèles & règles',
  async render(view) {
    const d = await api('/api/models'), bv = d.business_value || {};
    view.innerHTML = `<div class="page-head"><div><h1>Modèles & règles métier</h1><p>Trois détecteurs spécialisés orchestrés en parallèle. Le score ML ne connaît pas le droit marocain : la conformité vit dans la couche de règles, évaluée à côté du score.</p></div></div>
      ${d.models.map((m) => `<div class="card mb16" style="border-left:4px solid ${SC[m.key].color}"><div class="card-h"><h3 style="font-size:16px">${m.label}</h3><span class="badge b-gray mono">${esc(m.model_version || 'non chargé')}</span><div class="right"><span class="sub">entraîné le ${esc(m.trained_at || '—')}</span></div></div><div class="card-b">
        <div class="grid g4" style="gap:12px">${[['Précision (seuil optimisé)', fmtPct(m.precision)], ['Rappel', fmtPct(m.recall)], ['Seuil de décision', fmtNum(m.threshold, 3)], ['Alertes (période de test)', fmtInt(m.n_alerts_test)]].map(([a, b]) => `<div style="padding:10px 12px;background:var(--surface-2);border-radius:10px;border:1px solid var(--border)"><div class="small faint">${a}</div><div style="font-size:20px;font-weight:700">${b}</div></div>`).join('')}</div>
        <div class="grid g2 mt16"><div><div class="small muted" style="font-weight:650;margin-bottom:6px">Comparaison des approches (période de test out-of-time)</div>
          ${[['Modèle (seuil optimisé)', m.precision, m.recall, 'var(--green)'], ['Modèle (seuil 0,5 par défaut)', m.precision_default_05, m.recall_default_05, 'var(--blue)'], ['Règles métier seules', m.precision_rules, m.recall_rules, 'var(--red)']].map(([l, p, r, c]) => `<div class="small" style="margin-top:8px"><div class="row"><span class="grow">${l}</span><span class="faint">P ${fmtPct(p, 0)} · R ${fmtPct(r, 0)}</span></div><div class="row" style="gap:6px;margin-top:3px"><span class="faint" style="width:14px">P</span><div class="progress grow" style="height:6px"><i style="width:${(p || 0) * 100}%;background:${c}"></i></div></div><div class="row" style="gap:6px;margin-top:3px"><span class="faint" style="width:14px">R</span><div class="progress grow" style="height:6px"><i style="width:${(r || 0) * 100}%;background:${c};opacity:.55"></i></div></div></div>`).join('')}</div>
          <div><div class="small muted" style="font-weight:650;margin-bottom:6px">Validation & traçabilité</div><div class="small" style="line-height:1.7">Algorithme : ${esc(m.algorithm || '—')}<br>Validation : ${esc(m.validation || '—')}<br>Période de test : ${esc(m.test_period[0] || '—')} → ${esc(m.test_period[1] || '—')} (${fmtInt(m.n_test)} transactions)<br>Artefact : <span class="mono">${esc(m.artifact)}</span><br>SHA-256 : <span class="mono">${esc((m.artifact_sha256 || '').slice(0, 24))}…</span></div></div></div>
        <div class="grid g2 mt16"><div><div class="small muted" style="font-weight:650;margin-bottom:6px">Variables (${m.features.length})</div><div class="row wrap" style="gap:6px">${m.features.map((f) => `<span class="badge b-gray" title="${esc(f.code)}">${esc(f.label)}</span>`).join('')}</div></div>
          <div><div class="small muted" style="font-weight:650;margin-bottom:6px">Règles métier associées</div>${m.rules.map((r) => `<div class="row small" style="margin-bottom:6px;align-items:flex-start">${ruleChip(r.code)}<div><b>${esc(r.label)}</b> - ${esc(r.description)}<div class="faint">${esc(r.reference)}</div></div></div>`).join('')}</div></div></div></div>`).join('')}
      ${bv.regles_seules ? `<div class="card"><div class="card-h"><h3>Valeur métier - réduction de la charge d'alertes</h3><span class="sub">${fmtInt(bv.transactions_testees)} transactions sur ${bv.periode_test_jours} jours</span></div><div class="card-b grid g2"><div><div class="small faint">Règles seules</div><div style="font-size:24px;font-weight:700;color:var(--red)">${fmtNum(bv.regles_seules.alertes_par_jour, 0)} alertes / jour</div><div class="small muted">dont ${fmtNum(bv.regles_seules.dont_vraies_par_jour, 2)} vraies</div></div><div><div class="small faint">Avec le modèle ML</div><div style="font-size:24px;font-weight:700;color:var(--green)">${fmtNum(bv.modele_ml.alertes_par_jour, 1)} alertes / jour</div><div class="small muted">dont ${fmtNum(bv.modele_ml.dont_vraies_par_jour, 2)} vraies</div></div></div></div>` : ''}`;
  },
};

/* ============================ INTÉGRATION & API ============================ */
const INT = { tab: 'flux' };
Pages.integration = {
  title: 'Intégration & API',
  async render(view) {
    this.view = view;
    view.innerHTML = `<div class="page-head"><div><h1>Intégration & API</h1><p>Tout ce qu'il faut à une équipe data / IT bancaire pour brancher la plateforme : mapping, schémas versionnés, exports prêts pour l'ingestion et API.</p></div></div>
      <div class="tabs" id="iTabs">${[['flux', 'Flux d\'ingestion'], ['mapping', 'Profils de mapping'], ['schemas', 'Schémas & dictionnaire'], ['exports', 'Exports'], ['api', 'API REST'], ['webhook', 'Webhook']].map(([k, l]) => `<button data-tab="${k}" class="${k === INT.tab ? 'active' : ''}">${l}</button>`).join('')}</div><div id="iBody"></div>`;
    $$('#iTabs [data-tab]').forEach((b) => (b.onclick = () => { INT.tab = b.dataset.tab; $$('#iTabs button').forEach((x) => x.classList.toggle('active', x === b)); this.body(); }));
    this.body();
  },
  async body() {
    const el = $('#iBody'); el.innerHTML = '<div class="skeleton" style="height:120px"></div>';
    const t = INT.tab;
    if (t === 'flux') el.innerHTML = `<div class="card mb16"><div class="card-b"><div class="flow">
        <div class="node"><div class="small faint">1 · SOURCE</div><b>Export bancaire</b><span class="small muted">CSV / Excel / API JSON<br>core banking, DWH</span></div><div class="arrow">→</div>
        <div class="node"><div class="small faint">2 · MAPPING</div><b>Couche de mapping</b><span class="small muted">colonnes → schéma canonique<br>profils réutilisables</span></div><div class="arrow">→</div>
        <div class="node"><div class="small faint">3 · QUALITÉ</div><b>Contrôle & nettoyage</b><span class="small muted">dates, montants, comptes<br>score de qualité</span></div><div class="arrow">→</div>
        <div class="node" style="border-color:var(--green)"><div class="small faint">4 · SCORING</div><b>3 modèles + règles</b><span class="small muted">seuils réglables<br>motifs & références</span></div><div class="arrow">→</div>
        <div class="node" style="border-color:var(--orange)"><div class="small faint">5 · SORTIE</div><b>Paquet d'ingestion</b><span class="small muted">CSV normalisés + NDJSON<br>manifeste SHA-256, DDL</span></div></div></div></div>
      <div class="grid g3"><div class="card card-b"><b>Entrée</b><p class="small muted">Schéma canonique de 12 champs (4 obligatoires : date, émetteur, bénéficiaire, montant). Toute source se ramène à ce schéma via un profil de mapping.</p><a class="btn sm" href="/api/v1/templates/transactions.csv" download>${icon('download')} Gabarit CSV</a></div>
      <div class="card card-b"><b>Sortie normalisée</b><p class="small muted">Trois tables relationnelles (alerte, scénario, variable) + version JSON imbriquée. Clés stables, horodatage ISO 8601 UTC, versions de modèles tracées.</p><button class="btn sm" data-goto="schemas">Voir les schémas</button></div>
      <div class="card card-b"><b>Traçabilité</b><p class="small muted">Chaque run conserve fichier source (SHA-256), mapping, seuils, version des modèles et journal d'audit des décisions analystes.</p><button class="btn sm" data-goto="exports">Exporter un run</button></div></div>`;
    else if (t === 'mapping') {
      const { profiles } = await api('/api/profiles');
      el.innerHTML = `<div class="grid g-21"><div class="card"><div class="card-h"><h3>Profils enregistrés</h3></div>${profiles.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th>Nom</th><th>Champs mappés</th><th>Créé</th><th></th></tr></thead><tbody>${profiles.map((p) => `<tr><td><b>${esc(p.name)}</b></td><td class="small muted">${Object.entries(p.mapping.columns || {}).map(([k, v]) => `${k}←${esc(v)}`).join(', ')}</td><td class="small">${fmtDate(p.created_at)}<div class="faint">${esc(p.created_by || '')}</div></td><td class="right"><button class="btn sm" data-view="${esc(p.name)}">JSON</button> <button class="btn sm danger" data-del="${esc(p.name)}">${icon('trash')}</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="card-b">${empty('plug', 'Aucun profil', 'Créez un profil à l\'étape « Mapping & qualité » d\'un nouveau scoring, ou importez un JSON ci-contre.')}</div>`}</div>
        <div class="card"><div class="card-h"><h3>Importer un profil (JSON)</h3></div><div class="card-b"><input type="text" id="pn" placeholder="Nom du profil" style="width:100%;margin-bottom:8px"><textarea id="pj" rows="9" placeholder='{"columns": {"date": "date_operation", "sender": "compte_emetteur", "receiver": "compte_beneficiaire", "amount": "montant"}, "date_format": "%d/%m/%Y", "decimal_separator": ","}'></textarea><button class="btn primary mt8" id="pimp">Importer</button></div></div></div>`;
      $$('[data-del]').forEach((b) => (b.onclick = async () => { if (confirm('Supprimer ce profil ?')) { await apiSafe('/api/profiles/' + encodeURIComponent(b.dataset.del), { method: 'DELETE' }); this.body(); } }));
      $$('[data-view]').forEach((b) => (b.onclick = () => { const p = profiles.find((x) => x.name === b.dataset.view); Modal.open(`<h3>${esc(p.name)}</h3><pre class="code mt8">${esc(JSON.stringify(p.mapping, null, 2))}</pre><div class="row mt16" style="justify-content:flex-end"><button class="btn" onclick="Modal.close()">Fermer</button></div>`); }));
      $('#pimp').onclick = async () => { try { const m = JSON.parse($('#pj').value); if (!m.columns) throw new Error('Le JSON doit contenir un objet "columns".'); await api('/api/profiles', { method: 'POST', body: { name: $('#pn').value, mapping: { date_format: null, dayfirst: false, decimal_separator: 'auto', payment_type_map: {}, cash_values: [], default_payment_type: 'Unknown', ...m } } }); toast('Profil importé', 'ok'); this.body(); } catch (e) { toast(e.message, 'err'); } };
    } else if (t === 'schemas') {
      const [tx, sch, ddl] = await Promise.all([api('/api/v1/schema/transaction'), api('/api/v1/schema/alert'), fetch('/api/v1/schema/ddl').then((r) => r.text())]);
      const dict = (rows) => `<table class="t"><thead><tr><th>Champ</th><th>Type</th><th>Description</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="mono"><b>${esc(r.field)}</b></td><td class="small">${esc(r.type)}${r.required ? ' <span class="badge b-red" style="font-size:10px">requis</span>' : ''}</td><td class="small">${esc(r.description)}</td></tr>`).join('')}</tbody></table>`;
      el.innerHTML = `<div class="card mb16"><div class="card-h"><h3>Schéma d'entrée canonique</h3><span class="sub">version ${esc(tx.schema_version)}</span><div class="right"><a class="btn sm" href="/api/v1/templates/transactions.csv" download>Gabarit CSV</a></div></div><div class="tbl-wrap">${dict(tx.input)}</div></div>
        <div class="card mb16"><div class="card-h"><h3>Schéma de sortie</h3><div class="right"><div class="seg" id="oseg">${Object.keys(tx.output).map((k, i) => `<button data-o="${k}" class="${i ? '' : 'active'}">${k}</button>`).join('')}</div></div></div><div class="tbl-wrap" id="odict">${dict(tx.output.alerts)}</div></div>
        <div class="grid g2"><div class="card"><div class="card-h"><h3>JSON Schema de l'alerte</h3><div class="right"><button class="btn sm" data-copy="js">${icon('copy')} Copier</button></div></div><div class="card-b"><pre class="code" id="js">${esc(JSON.stringify(sch, null, 2))}</pre></div></div>
        <div class="card"><div class="card-h"><h3>DDL PostgreSQL (staging)</h3><div class="right"><button class="btn sm" data-copy="ddl">${icon('copy')} Copier</button><a class="btn sm" href="/api/v1/schema/ddl" download="aml_staging.sql">${icon('download')}</a></div></div><div class="card-b"><pre class="code" id="ddl">${esc(ddl)}</pre></div></div></div>`;
      $$('#oseg [data-o]').forEach((b) => (b.onclick = () => { $$('#oseg button').forEach((x) => x.classList.toggle('active', x === b)); $('#odict').innerHTML = dict(tx.output[b.dataset.o]); }));
      $$('[data-copy]').forEach((b) => (b.onclick = () => copyText($('#' + b.dataset.copy).textContent)));
    } else if (t === 'exports') {
      const runs = App.runs;
      el.innerHTML = runs.length ? `<div class="card mb16"><div class="card-b row wrap"><label class="small muted">Run à exporter</label><select id="xr" style="min-width:320px">${runs.map((r) => `<option value="${esc(r.id)}" ${r.id === App.runId ? 'selected' : ''}>${esc(r.filename || r.id)} · ${fmtDate(r.created_at)} · ${fmtInt(r.n_alerts)} alertes</option>`).join('')}</select>
        <label class="row small" style="gap:6px"><input type="checkbox" id="xh"> Risque élevé uniquement</label></div></div>
        <div class="grid g3">${[['package', 'Paquet d\'ingestion (ZIP)', 'Recommandé : 3 CSV normalisés, NDJSON, JSON Schema, DDL, dictionnaire, manifeste avec SHA-256.', 'db', true], ['csv', 'CSV - alertes', 'Une ligne par alerte (table aml_alert).', 'file'], ['csv_scenarios', 'CSV - scénarios', 'Une ligne par alerte × scénario (score, seuil, motif, règles).', 'file'], ['csv_features', 'CSV - variables', 'Format long : alerte × scénario × variable (pour BI / data science).', 'file'], ['ndjson', 'NDJSON', 'Un objet JSON imbriqué par ligne : bus d\'événements, data lake.', 'layers'], ['json', 'JSON', 'Document unique conforme au JSON Schema.', 'file'], ['parquet', 'Parquet', 'Table des alertes en colonnes compressées (Spark, DWH).', 'db']].map(([f, t2, d2, ic, rec]) => `<div class="card card-b" ${rec ? 'style="border-color:var(--green)"' : ''}><div class="row"><b>${t2}</b>${rec ? '<span class="badge b-green" style="margin-left:auto">recommandé</span>' : ''}</div><p class="small muted" style="margin:6px 0 12px;min-height:38px">${d2}</p><button class="btn sm ${rec ? 'primary' : ''}" data-x="${f}">${icon('download')} Télécharger</button></div>`).join('')}</div>`
        : `<div class="card">${empty('db', 'Aucun run à exporter', 'Lancez un scoring pour générer un paquet d\'ingestion.')}</div>`;
      $$('[data-x]').forEach((b) => (b.onclick = () => download(`/api/runs/${$('#xr').value}/export?format=${b.dataset.x}${$('#xh').checked ? '&min_level=eleve' : ''}`)));
    } else if (t === 'api') {
      const cfg = App.cfg, base = location.origin, key = cfg.api_key_required ? ' -H "X-API-Key: $AML_API_KEY"' : '';
      const sample = JSON.stringify({ transactions: [
        { Date: '2026-03-01 09:12:00', Sender_account: 'MA001', Receiver_account: 'MA900', Amount: '9 500,00', Payment_type: 'Cash Deposit' },
        { Date: '2026-03-01 14:40:00', Sender_account: 'MA002', Receiver_account: 'MA900', Amount: '9 400,00', Payment_type: 'Cash Deposit' },
        { Date: '2026-03-02 10:05:00', Sender_account: 'MA003', Receiver_account: 'MA900', Amount: '9 600,00', Payment_type: 'Cash Deposit' }], options: { models: ['structuring', 'cash_intensif', 'reseau'] } }, null, 2);
      const ep = [['POST', '/api/v1/score', 'Scorer un fichier (multipart) ou un JSON ; wait=false pour un job asynchrone'], ['GET', '/api/v1/jobs/{job_id}', 'Progression d\'un job'], ['GET', '/api/v1/runs', 'Lister les runs'], ['GET', '/api/v1/runs/{run_id}', 'Résumé, qualité, performance'], ['GET', '/api/v1/runs/{run_id}/alerts', 'Alertes (filtres, pagination)'], ['GET', '/api/v1/runs/{run_id}/export?format=package', 'Paquet d\'ingestion'], ['GET', '/api/v1/schema/alert', 'JSON Schema de l\'alerte'], ['GET', '/api/v1/schema/transaction', 'Dictionnaire de données'], ['GET', '/api/v1/schema/ddl', 'DDL PostgreSQL'], ['GET', '/api/v1/health', 'Santé (sans authentification)']];
      el.innerHTML = `<div class="grid g-21"><div>
        <div class="card mb16"><div class="card-h"><h3>Endpoints</h3><span class="sub">${cfg.api_key_required ? 'Clé API requise (en-tête X-API-Key)' : 'Mode ouvert - définissez AML_API_KEY pour exiger une clé'}</span><div class="right"><a class="btn sm" href="/api/v1/openapi.json" target="_blank">OpenAPI</a></div></div><div class="tbl-wrap"><table class="t"><tbody>${ep.map(([m, p, d]) => `<tr><td style="width:60px"><span class="badge ${m === 'POST' ? 'b-green' : 'b-blue'}">${m}</span></td><td class="mono small">${p}</td><td class="small muted">${d}</td></tr>`).join('')}</tbody></table></div></div>
        <div class="card"><div class="card-h"><h3>Exemples (curl)</h3></div><div class="card-b"><pre class="code" id="curl">
# Scorer un fichier CSV/Excel, mapping auto-détecté ou profil enregistré
curl -X POST "${base}/api/v1/score?profile=MonProfil"${key} \\
     -F "file=@transactions.csv" \\
     -F 'options={"thresholds":{"reseau":0.995}}'

# Job asynchrone pour un gros fichier, puis suivi
curl -X POST "${base}/api/v1/score?wait=false"${key} -F "file=@gros_fichier.csv"
curl "${base}/api/v1/jobs/JOB_ID"${key}

# Récupérer le paquet d'ingestion d'un run
curl -OJ "${base}/api/v1/runs/RUN_ID/export?format=package"${key}</pre><button class="btn sm copy" data-copy="curl">${icon('copy')}</button></div></div></div>
        <div class="card"><div class="card-h"><h3>Tester l'API</h3><span class="sub">POST /api/v1/score</span></div><div class="card-b">
          ${cfg.api_key_required ? '<input type="text" id="tk" placeholder="Clé API" style="width:100%;margin-bottom:8px">' : ''}<textarea id="tp" rows="13">${esc(sample)}</textarea>
          <div class="row mt8"><button class="btn primary" id="tgo">${icon('play')} Envoyer</button><span class="small muted" id="tlat"></span></div><pre class="code mt8" id="tout" style="min-height:70px;max-height:260px">Réponse…</pre></div></div></div>`;
      $('[data-copy]').onclick = () => copyText($('#curl').textContent);
      $('#tgo').onclick = async () => {
        const t0 = performance.now(); $('#tout').textContent = 'Envoi…';
        try { const r = await fetch('/api/v1/score', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cfg.api_key_required && $('#tk').value ? { 'X-API-Key': $('#tk').value } : {}) }, body: $('#tp').value }); const j = await r.json(); $('#tlat').textContent = `${r.status} · ${Math.round(performance.now() - t0)} ms`; $('#tout').textContent = JSON.stringify(j, null, 2); if (r.ok) App.refreshRuns(); } catch (e) { $('#tout').textContent = e.message; }
      };
    } else {
      el.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h"><h3>Notification de fin de run</h3><span class="badge ${App.cfg.webhook_configured ? 'b-green' : 'b-gray'}" style="margin-left:8px">${App.cfg.webhook_configured ? 'configuré' : 'non configuré'}</span></div><div class="card-b"><p class="small muted">À la fin de chaque run, la plateforme envoie un <code>POST</code> JSON à l'URL définie par la variable d'environnement <code>AML_WEBHOOK_URL</code>. Pour déclencher côté banque l'ingestion du paquet, ou alimenter un orchestrateur (Airflow, NiFi…).</p>
        <pre class="code">export AML_WEBHOOK_URL="https://bank.example/hooks/aml"
export AML_WEBHOOK_SECRET="…"   # signature HMAC-SHA256</pre></div></div>
        <div class="card"><div class="card-h"><h3>Charge utile & vérification</h3></div><div class="card-b"><pre class="code">POST https://bank.example/hooks/aml
X-AML-Signature: sha256=&lt;hmac(secret, body)&gt;

{"event": "aml.run.completed",
 "run_id": "R-20260928-153012-ab12",
 "n_alerts": 12, "n_high_risk": 3,
 "n_rows": 231, "created_at": "2026-09-28T15:30:12Z"}

# Vérification (Python)
hmac.compare_digest(sig, "sha256=" + hmac.new(secret, body, hashlib.sha256).hexdigest())</pre></div></div></div>`;
    }
    $$('[data-goto]').forEach((b) => (b.onclick = () => { INT.tab = b.dataset.goto; this.render(this.view); }));
  },
};
