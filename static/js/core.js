/* AML Platform - noyau : utilitaires, API, routeur, coque de l'application */
const ICON = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/>',
  upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  alert: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
  activity: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v5l3 2"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  plug: '<path d="M9 2v6M15 2v6"/><path d="M6 8h12v4a6 6 0 0 1-12 0V8Z"/><path d="M12 18v4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  download: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5A6.5 6.5 0 0 1 21.5 20"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
  play: '<path d="m7 4 13 8-13 8V4Z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  db: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
};
const icon = (n, cls = '') => `<svg class="${cls}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICON[n] || ''}</svg>`;

const SC = {
  structuring: { label: 'Structuring & Smurfing', short: 'Structuring', color: '#3E7BFA' },
  cash_intensif: { label: 'Cash-intensif', short: 'Cash-intensif', color: '#E9A20B' },
  reseau: { label: 'Réseau / Graphe', short: 'Réseau', color: '#8B5CF6' },
};
const STATUS = {
  nouveau: { label: 'Nouveau', cls: 'b-blue' },
  en_revue: { label: 'En revue', cls: 'b-amber' },
  escalade: { label: 'Escaladé (DS)', cls: 'b-purple' },
  confirme: { label: 'Confirmé', cls: 'b-red' },
  faux_positif: { label: 'Faux positif', cls: 'b-gray' },
};
const LEVEL = { eleve: { label: 'Élevé', cls: 'b-red' }, moyen: { label: 'Moyen', cls: 'b-amber' } };

/* ---------- utilitaires ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const fmtInt = (n) => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('fr-FR');
const fmtNum = (n, d = 2) => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const fmtPct = (n, d = 1) => (n == null || isNaN(n)) ? '—' : (Number(n) * 100).toLocaleString('fr-FR', { maximumFractionDigits: d }) + ' %';
const fmtDh = (n) => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const fmtDate = (ts) => ts ? new Date(ts * 1000).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const fmtDay = (iso) => iso ? new Date(iso).toLocaleDateString('fr-FR') : '—';
const fmtDur = (s) => s == null ? '—' : s < 1 ? Math.round(s * 1000) + ' ms' : s < 90 ? s.toFixed(1).replace('.', ',') + ' s' : Math.floor(s / 60) + ' min ' + Math.round(s % 60) + ' s';
const fmtBytes = (b) => b < 1024 ? b + ' o' : b < 1048576 ? (b / 1024).toFixed(1) + ' Ko' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' Mo' : (b / 1073741824).toFixed(2) + ' Go';
const ago = (ts) => { if (!ts) return '—'; const s = Math.max(0, Date.now() / 1000 - ts); return s < 60 ? 'il y a ' + Math.round(s) + ' s' : s < 3600 ? 'il y a ' + Math.round(s / 60) + ' min' : s < 86400 ? 'il y a ' + Math.round(s / 3600) + ' h' : 'il y a ' + Math.round(s / 86400) + ' j'; };
const uptime = (s) => s < 3600 ? Math.round(s / 60) + ' min' : s < 86400 ? (s / 3600).toFixed(1) + ' h' : (s / 86400).toFixed(1) + ' j';
const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const download = (url) => { const a = document.createElement('a'); a.href = url; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); };
const copyText = async (t) => { try { await navigator.clipboard.writeText(t); toast('Copié dans le presse-papiers', 'ok'); } catch { toast('Copie impossible', 'err'); } };

const riskBadge = (n) => `<span class="badge ${LEVEL[n]?.cls || 'b-gray'}"><i class="dot" style="background:currentColor"></i>${LEVEL[n]?.label || esc(n)}</span>`;
const statusBadge = (s) => `<span class="badge ${STATUS[s]?.cls || 'b-gray'}">${STATUS[s]?.label || esc(s)}</span>`;
const scChip = (k) => `<span class="chip sc-${k}">${SC[k]?.short || esc(k)}</span>`;
const ruleChip = (code, title = '') => `<span class="rulechip" title="${esc(title)}">${esc(code)}</span>`;
const scoreBar = (v, color = 'var(--green)') => `<div class="scorebar"><i style="width:${Math.min(100, v * 100)}%;background:${color}"></i></div>`;
const kpi = (label, value, { delta = '', deltaCls = '', ico = 'activity', color = 'var(--blue)', bg = 'var(--blue-bg)', title = '' } = {}) =>
  `<div class="card kpi" title="${esc(title)}"><div class="ico" style="background:${bg};color:${color}">${icon(ico)}</div><div class="lbl">${label}</div><div class="val">${value}</div><div class="delta ${deltaCls}">${delta || '&nbsp;'}</div></div>`;
const empty = (ic, title, text, actions = '') => `<div class="empty"><div class="ico">${icon(ic)}</div><h3>${title}</h3><p>${text}</p><div class="row" style="justify-content:center;margin-top:14px">${actions}</div></div>`;
const callout = (kind, html) => `<div class="callout ${kind}"><div>${html}</div></div>`;

/* ---------- API ---------- */
async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', headers: {} };
  if (opts.body !== undefined && !(opts.body instanceof FormData)) { init.body = JSON.stringify(opts.body); init.headers['Content-Type'] = 'application/json'; }
  else if (opts.body) init.body = opts.body;
  const r = await fetch(path, init);
  if (r.status === 401 && !opts.noAuthRedirect) { App.showLogin(); throw new Error('Authentification requise'); }
  let data = null;
  try { data = await r.json(); } catch { /* non JSON */ }
  if (!r.ok) throw new Error((data && data.error) || `Erreur ${r.status}`);
  return data;
}
const apiSafe = async (path, opts) => { try { return await api(path, opts); } catch (e) { toast(e.message, 'err'); return null; } };

/* ---------- toasts / drawer / modal ---------- */
function toast(msg, kind = '') {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = msg;
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), 4200);
}
const Drawer = {
  open(html) { $('#drawer').innerHTML = html; $('#drawer').classList.add('open'); $('#overlay').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); },
  close() { $('#drawer').classList.remove('open'); $('#overlay').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); Charts.destroy('drawer'); },
};
const Modal = {
  open(html) { $('#modal').innerHTML = html; $('#modal').classList.add('open'); $('#overlay').classList.add('open'); },
  close() { $('#modal').classList.remove('open'); if (!$('#drawer').classList.contains('open')) $('#overlay').classList.remove('open'); },
};
document.addEventListener('DOMContentLoaded', () => {
  $('#overlay').addEventListener('click', () => { Modal.close(); Drawer.close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { Modal.close(); Drawer.close(); } });
});

/* ---------- graphiques (Chart.js) ---------- */
const Charts = {
  reg: {},
  make(scope, id, cfg) {
    const el = document.getElementById(id); if (!el || !window.Chart) return null;
    this.reg[scope] = this.reg[scope] || [];
    const dark = document.documentElement.dataset.theme === 'dark';
    Chart.defaults.color = dark ? '#A5B3CC' : '#4A5A72';
    Chart.defaults.borderColor = dark ? '#223050' : '#E3E8EF';
    Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
    cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false }, cfg.options || {});
    const c = new Chart(el, cfg); this.reg[scope].push(c); return c;
  },
  destroy(scope) { (this.reg[scope] || []).forEach((c) => c.destroy()); this.reg[scope] = []; },
};

/* ---------- application ---------- */
const Pages = {};
const App = {
  cfg: null, runs: [], runId: localStorage.getItem('aml.run') || null, timers: [],
  async start() {
    const th = localStorage.getItem('aml.theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = th;
    try { this.cfg = await api('/api/config', { noAuthRedirect: true }); } catch (e) { $('#root').innerHTML = `<div class="page">${callout('err', 'Serveur injoignable : ' + esc(e.message))}</div>`; return; }
    if (this.cfg.auth_enabled && !this.cfg.user) return this.showLogin();
    await this.boot();
  },
  showLogin() {
    $('#root').innerHTML = `<div class="login-wrap"><form class="login" id="loginForm">
      <div class="brand" style="padding:0 0 18px"><div class="brand-logo">A</div><div><div class="brand-name" style="color:var(--navy)">AML Platform</div><div class="brand-sub">${esc(this.cfg?.tenant || '')}</div></div></div>
      <h2 style="margin-bottom:14px">Connexion</h2>
      <div class="mb16"><label class="small muted">Identifiant</label><input type="text" id="lu" style="width:100%" autofocus></div>
      <div class="mb16"><label class="small muted">Mot de passe</label><input type="text" id="lp" style="width:100%" autocomplete="current-password"></div>
      <div id="lerr" class="small" style="color:var(--red);min-height:18px"></div>
      <button class="btn primary" style="width:100%;justify-content:center;margin-top:6px">Se connecter</button></form></div>`;
    $('#lp').type = 'password';
    $('#loginForm').onsubmit = async (e) => {
      e.preventDefault();
      try { await api('/api/auth/login', { method: 'POST', body: { username: $('#lu').value, password: $('#lp').value }, noAuthRedirect: true }); this.cfg = await api('/api/config'); await this.boot(); }
      catch (err) { $('#lerr').textContent = err.message; }
    };
  },
  async boot() {
    this.shell();
    await this.refreshRuns();
    window.addEventListener('hashchange', () => this.route());
    this.route();
  },
  shell() {
    const u = this.cfg.user || {};
    const nav = (id, ic, label) => `<a data-nav="${id}" href="#/${id}">${icon(ic)}<span>${label}</span>${id === 'alerts' ? '<span class="count" id="navCount" style="display:none"></span>' : ''}</a>`;
    $('#root').innerHTML = `<div class="app">
      <aside class="sidebar">
        <div class="brand"><div class="brand-logo">A</div><div><div class="brand-name">AML Platform</div><div class="brand-sub">Détection du blanchiment</div></div></div>
        <div class="tenant"><span>Organisation</span><b>${esc(this.cfg.tenant)}</b></div>
        <nav class="nav">
          <div class="nav-group">Analyse</div>
          ${nav('overview', 'home', "Vue d'ensemble")}${nav('scoring', 'upload', 'Nouveau scoring')}${nav('alerts', 'alert', 'Alertes')}
          <div class="nav-group">Pilotage</div>
          ${nav('monitoring', 'activity', 'Monitoring modèles')}${nav('runs', 'history', 'Historique des runs')}${nav('models', 'cpu', 'Modèles & règles')}
          <div class="nav-group">Intégration</div>
          ${nav('integration', 'plug', 'Intégration & API')}
        </nav>
        <div class="side-foot"><div class="avatar">${esc((u.name || '?')[0].toUpperCase())}</div><div class="who"><b>${esc(u.name || '')}</b><span>${u.role === 'manager' ? 'Manager conformité' : 'Analyste'}</span></div>
          <button class="icon-btn" id="themeBtn" title="Thème clair/sombre"></button>${this.cfg.auth_enabled ? `<button class="icon-btn" id="logoutBtn" title="Déconnexion">${icon('logout')}</button>` : ''}</div>
      </aside>
      <div class="main">
        <div class="topbar"><div class="crumbs" id="crumbs"></div><div class="spacer"></div>
          <select class="run-select" id="runSel" title="Run affiché"></select>
          <div class="searchbox">${icon('search')}<input type="search" id="gsearch" placeholder="Rechercher un compte…"></div>
          <a class="btn primary" href="#/scoring">${icon('upload')} Nouveau scoring</a></div>
        <div class="page" id="view"></div>
      </div></div>`;
    const setTheme = () => { const d = document.documentElement.dataset.theme === 'dark'; $('#themeBtn').innerHTML = icon(d ? 'sun' : 'moon'); };
    setTheme();
    $('#themeBtn').onclick = () => { const d = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = d; localStorage.setItem('aml.theme', d); setTheme(); this.route(); };
    if ($('#logoutBtn')) $('#logoutBtn').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.reload(); };
    $('#runSel').onchange = (e) => { this.setRun(e.target.value); this.route(); };
    $('#gsearch').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.value.trim()) { Pages._alertFilter = { search: e.target.value.trim() }; location.hash = '#/alerts'; this.route(); } });
  },
  async refreshRuns() {
    const d = await apiSafe('/api/runs?limit=200'); this.runs = (d?.runs || []).filter((r) => r.status === 'done');
    if (!this.runs.find((r) => r.id === this.runId)) this.setRun(this.runs[0]?.id || null);
    const sel = $('#runSel'); if (!sel) return;
    sel.innerHTML = this.runs.length ? this.runs.map((r) => `<option value="${esc(r.id)}" ${r.id === this.runId ? 'selected' : ''}>${esc(r.filename || r.id)} · ${fmtDate(r.created_at)}</option>`).join('') : '<option>Aucun run</option>';
    const cur = this.runs.find((r) => r.id === this.runId);
    const open = cur ? (cur.status_counts?.nouveau || 0) + (cur.status_counts?.en_revue || 0) : 0;
    const nc = $('#navCount'); if (nc) { nc.style.display = open ? '' : 'none'; nc.textContent = open; }
  },
  setRun(id) { this.runId = id; if (id) localStorage.setItem('aml.run', id); else localStorage.removeItem('aml.run'); },
  currentRun() { return this.runs.find((r) => r.id === this.runId) || null; },
  clearTimers() { this.timers.forEach(clearInterval); this.timers = []; },
  every(fn, ms) { const t = setInterval(fn, ms); this.timers.push(t); return t; },
  async route() {
    this.clearTimers(); Drawer.close(); Modal.close(); Object.keys(Charts.reg).forEach((k) => Charts.destroy(k));
    const parts = (location.hash.replace(/^#\/?/, '') || 'overview').split('/');
    const name = Pages[parts[0]] ? parts[0] : 'overview';
    const page = Pages[name];
    $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === (name === 'run' ? 'runs' : name)));
    $('#crumbs').innerHTML = `<b>${esc(page.title)}</b>`;
    const rs = $('#runSel'); if (rs && this.runId) rs.value = this.runId;
    const view = $('#view'); view.innerHTML = '<div class="grid g4"><div class="skeleton" style="height:90px"></div><div class="skeleton" style="height:90px"></div><div class="skeleton" style="height:90px"></div><div class="skeleton" style="height:90px"></div></div>';
    window.scrollTo(0, 0);
    try { await page.render(view, parts.slice(1)); } catch (e) { console.error(e); view.innerHTML = callout('err', 'Erreur d\'affichage : ' + esc(e.message)); }
  },
};
