'use strict';
// Schmiede: Krafttraining (PPL schwer/moderat). Daten in sm_plans / sm_sessions / sm_sets über et_api.
// Jeder Satz wird sofort gespeichert; ohne Netz landen die Aufrufe in einer Warteschlange und werden nachgeschickt.
const SB_URL = 'https://reithvwizkydktydpwni.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlaXRodndpemt5ZGt0eWRwd25pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MjgyNTQsImV4cCI6MjExMDAwNDI1NH0.qZb4pyBQHPK488Y7YwlhrGdfEDGOIHH_IjQKeF12T0w';
const LS_KEY = 'et_login';
const Q_KEY = 'sm_queue';
const T_KEY = 'sm_open';
const NET_ERR = 'Keine Verbindung zum Server. Bist du online?';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kg = (v) => (v == null || v === '' ? '' : String(Math.round(Number(v) * 100) / 100).replace('.', ','));
const num = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const BLOCK = { s: 'Schwerer Block', m: 'Moderater Block' };
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

const S = { login: null, data: null, error: '', pick: false, plan: null, offline: false };
let T = null; // laufendes Training

function dayKey(o = 0) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + o); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const daysAgo = (day) => Math.round((new Date(`${dayKey(0)}T12:00`) - new Date(`${day}T12:00`)) / 864e5);
const agoText = (n) => (n === 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`);

async function api(action, data = {}, login = S.login) {
  let res;
  try {
    res = await fetch(`${SB_URL}/rest/v1/rpc/et_api`, { method: 'POST',
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_name: login?.name || '', p_pin: login?.pin || '', p_action: action, p_data: data }) });
  } catch (e) { throw new Error(NET_ERR); }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || `Serverfehler (${res.status})`);
  return body;
}

// ---------- Warteschlange ----------
let Q = [];
try { Q = JSON.parse(localStorage.getItem(Q_KEY) || '[]'); } catch (e) { Q = []; }
const saveQ = () => { try { localStorage.setItem(Q_KEY, JSON.stringify(Q)); } catch (e) { /* egal */ } };
const saveT = () => { try { if (T) localStorage.setItem(T_KEY, JSON.stringify(T)); else localStorage.removeItem(T_KEY); } catch (e) { /* egal */ } };
let flushing = false;
function send(action, data) { Q.push({ action, data }); saveQ(); flush(); }
async function flush() {
  if (flushing || !S.login) return;
  flushing = true;
  while (Q.length) {
    try { await api(Q[0].action, Q[0].data); Q.shift(); saveQ(); S.offline = false; } catch (e) {
      if (e.message === NET_ERR) { S.offline = true; break; }
      S.error = `Nicht gespeichert: ${e.message}`; Q.shift(); saveQ(); render();
    }
  }
  flushing = false;
  const el = $('#sync'); if (el) el.textContent = syncText();
}
const syncText = () => (Q.length && S.offline ? `Offline – ${Q.length === 1 ? '1 Änderung wird' : `${Q.length} Änderungen werden`} nachgeschickt` : '');
setInterval(() => { if (Q.length) flush(); }, 15000);
window.addEventListener('online', flush);

// ---------- Daten ----------
const plans = () => S.data?.plans || [];
const planById = (id) => plans().find((p) => p.id === id);
function nextPlan() {
  const list = plans(); if (!list.length) return null;
  const last = (S.data.sessions || []).filter((x) => x.plan !== 'cardio')[0]; // Cardio zählt nicht für die Reihenfolge
  if (!last) return list[0];
  const i = list.findIndex((p) => p.id === last.plan);
  return list[(i + 1) % list.length];
}
const lib = (k) => (S.data?.exercises || []).find((x) => x.k === k);
const exName = (e) => lib(e.k)?.name || e.n || e.k;
const exList = () => T.ex || planById(T.plan)?.ex || [];
const MUSCLES = ['Brust', 'Rücken', 'Schultern', 'Bizeps', 'Trizeps', 'Beine', 'Po', 'Waden', 'Bauch', 'Sonstiges'];
const planTitle = (p) => `${p.name} · ${p.block === 's' ? 'schwer' : 'moderat'}`;

// Zeilen einer Übung: Aufwärmsätze + Arbeitssätze (bei „je Seite“ L/R)
function rowsOf(e) {
  const rows = [];
  // Einarmige Übungen: Aufwärmsätze je Seite (außer warmBoth, z. B. Wadenpresse beidbeinig)
  (e.warm || []).forEach(([w, r], i) => (e.side && !e.warmBoth ? ['L', 'R'] : ['']).forEach((sd) => rows.push({ key: `${e.k}|w|${i}|${sd}`, ex: e.k, warm: true, idx: i, side: sd, label: `A${i + 1}${sd ? ` ${sd}` : ''}`, w, r })));
  for (let i = 1; i <= (e.sets || 2); i += 1) {
    (e.side ? ['L', 'R'] : ['']).forEach((sd) => rows.push({ key: `${e.k}|a|${i}|${sd}`, ex: e.k, warm: false, idx: i, side: sd, label: `${i}${sd ? ` ${sd}` : ''}` }));
  }
  return rows;
}
function lastSets(planId, k) { return (S.data?.last?.[planId]?.sets || []).filter((x) => x.ex === k); }
function lastRow(planId, row) {
  return lastSets(planId, row.ex).find((x) => x.idx === row.idx && (x.side || '') === row.side);
}
function goalReached(sets, e) { return sets.length >= (e.sets || 2) && sets.every((x) => Number(x.r) >= e.hi); }

// ---------- Training ----------
function startTraining(plan) {
  const id = uuid();
  T = { id, plan: plan.id, day: dayKey(0), start: Date.now(), ex: JSON.parse(JSON.stringify(plan.ex)), order: plan.ex.map((e) => e.k), vals: {}, done: {}, ids: {}, open: {}, rest: null };
  T.ex.forEach((e) => rowsOf(e).forEach((r) => {
    if (r.warm) { T.vals[r.key] = { w: r.w, r: r.r }; return; }
    const l = lastRow(plan.id, r);
    T.vals[r.key] = { w: l?.w ?? e.w ?? '', r: '' };
  }));
  saveT(); send('sm_start', { id, plan: plan.id, day: T.day });
  render(); window.scrollTo(0, 0);
}
function fromServer(o) {
  const plan = planById(o.plan); if (!plan) return null;
  const t = { id: o.id, plan: o.plan, day: o.day, start: new Date(o.start).getTime(), ex: JSON.parse(JSON.stringify(plan.ex)), order: plan.ex.map((e) => e.k), vals: {}, done: {}, ids: {}, open: {}, rest: null };
  t.ex.forEach((e) => rowsOf(e).forEach((r) => {
    const s = (o.sets || []).find((x) => x.ex === r.ex && !!x.warm === r.warm && x.idx === r.idx && ((x.side || '') === r.side || (r.warm && r.side === 'L' && !x.side)));
    if (s) { t.vals[r.key] = { w: s.w, r: s.r }; t.done[r.key] = true; t.ids[r.key] = s.id; } else if (r.warm) t.vals[r.key] = { w: r.w, r: r.r };
    else { const l = lastRow(plan.id, r); t.vals[r.key] = { w: l?.w ?? e.w ?? '', r: '' }; }
  }));
  return t;
}
function saveRow(row) {
  const v = T.vals[row.key];
  if (!T.ids[row.key]) T.ids[row.key] = uuid();
  send('sm_set', { id: T.ids[row.key], session: T.id, ex: row.ex, warm: row.warm, idx: row.idx, side: row.side, w: num(v.w), r: Math.round(num(v.r) ?? 0) });
}
function exDone(e) { return rowsOf(e).filter((r) => !r.warm).every((r) => T.done[r.key]); }

// ---------- Pausentimer ----------
let audio = null;
function beep() {
  try {
    if (!audio) return;
    const o = audio.createOscillator(); const g = audio.createGain();
    o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(audio.destination);
    o.start(); o.stop(audio.currentTime + 0.35);
  } catch (e) { /* egal */ }
  try { navigator.vibrate?.(300); } catch (e) { /* egal */ }
}
function startRest() {
  const plan = planById(T.plan);
  T.rest = { end: Date.now() + (plan?.rest || 120) * 1000, beeped: false }; saveT();
}
function tick() {
  const el = $('#timer'); const tt = $('#tt');
  if (T?.rest && el && tt) {
    const left = Math.round((T.rest.end - Date.now()) / 1000);
    const a = Math.abs(left);
    tt.textContent = `${left >= 0 ? '⏱ Pause' : '💪 Weiter!'} ${left < 0 ? '+' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
    el.classList.toggle('over', left < 0);
    if (left <= 0 && !T.rest.beeped) { T.rest.beeped = true; saveT(); beep(); }
    if (left < -120) { T.rest = null; saveT(); render(); }
  }
  const d = $('#dur'); if (d && T) d.textContent = `${Math.floor((Date.now() - T.start) / 60000)} min`;
}
setInterval(tick, 500);

// ---------- Darstellung ----------
function render() {
  const app = $('#app');
  if (!S.login) { renderLogin(); return; }
  if (T) { renderTraining(); return; }
  const d = S.data;
  if (!d) { app.innerHTML = `<div class="wrap"><a class="back" href="../">‹ Cockpit</a><h1>Schmiede <span class="ember">⚒</span></h1>${S.error ? `<div class="err">${esc(S.error)}</div>` : '<div class="s">Lade …</div>'}</div>`; return; }
  const nx = S.plan ? planById(S.plan) : nextPlan();
  const sess = d.sessions || [];
  // pro Tag: Krafttraining (Planname) und/oder Cardio (nur Anzeige, plan_id 'cardio')
  const byDay = {}; const cardio = {}; sess.forEach((s) => { if (s.plan === 'cardio') cardio[s.day] = true; else if (!byDay[s.day]) byDay[s.day] = planById(s.plan)?.name || '✓'; });
  const days = []; for (let o = -6; o <= 0; o += 1) { const k = dayKey(o); days.push({ k, wd: WD[new Date(`${k}T12:00`).getDay()], p: byDay[k], c: cardio[k] }); }
  const last = nx ? d.last?.[nx.id] : null;
  app.innerHTML = `<div class="wrap">
    <a class="back" href="../">‹ Cockpit</a>
    <h1>Schmiede <span class="ember">⚒</span></h1>
    ${S.error ? `<div class="err">${esc(S.error)}</div>` : ''}
    <div class="sync" id="sync">${syncText()}</div>
    ${nx ? `<div class="forge">
      <small>${S.plan ? 'Ausgewählt' : 'Als Nächstes'}</small><b>${esc(nx.name)}</b>
      <span class="chip">${BLOCK[nx.block]}</span><span class="chip">${nx.ex.length} Übungen</span><span class="chip">Pause ${Math.floor(nx.rest / 60)}:${String(nx.rest % 60).padStart(2, '0')}</span>
      <button class="go" data-a="start">Training starten</button>
      <button class="other" data-a="pick">${S.pick ? 'Auswahl schließen' : 'Anderes Training wählen'}</button>
    </div>` : '<div class="card sec">Noch keine Pläne angelegt.</div>'}
    ${S.pick ? `<div class="card sec"><h3>Training wählen</h3><div class="pick">${plans().map((p) => `<button data-a="choose" data-id="${p.id}" class="${nx && p.id === nx.id ? 'cur' : ''}">${esc(planTitle(p))}</button>`).join('')}</div></div>` : ''}
    <div class="card sec"><h3>Letzte 7 Tage <span>${(() => { const n = days.filter((x) => x.p).length; const c = days.filter((x) => x.c).length; return `${n} von 4 Krafttrainings${n >= 4 ? ' ✓' : ''}${c ? ` · ${c}× Cardio` : ''}`; })()}</span></h3>
      <div class="days7 tap">${days.map((x) => `<div data-a="day" data-k="${x.k}" class="${x.p ? 'on' : x.c ? 'cardio' : ''} ${x.k === dayKey(0) ? 'today' : ''}">${x.wd}<b>${x.p ? esc(x.p) : x.c ? 'Cardio' : '–'}</b>${x.p && x.c ? '<i>+ Cardio</i>' : ''}</div>`).join('')}</div></div>
    ${nx ? `<div class="card sec"><h3>Letztes Mal ${esc(planTitle(nx))} <span>${last ? agoText(daysAgo(last.day)) : 'noch nie'}</span></h3>
      ${nx.ex.map((e) => { const ls = lastSets(nx.id, e.k); const w = ls.length ? Math.max(...ls.map((x) => Number(x.w) || 0)) : e.w; const reps = ls.filter((x) => !x.side || x.side === 'L').sort((a, b) => a.idx - b.idx).map((x) => x.r).join('/');
        return `<div class="mini"><span>${esc(exName(e))}</span><span>${reps ? `${reps} × ` : `${e.sets}× ${e.hi} · `}${w != null ? `${kg(w)} kg${e.pair ? ' ×2' : ''}` : 'Gewicht neu'}</span></div>`; }).join('')}</div>` : ''}
  </div>${S.day ? dayHtml(S.day, byDay[S.day], cardio[S.day]) : ''}`;
}
// Tag in „Letzte 7 Tage“ angetippt: Cardio eintragen / entfernen
function dayHtml(k, p, c) {
  const dt = new Date(`${k}T12:00`);
  const title = `${WD[dt.getDay()]}, ${dt.getDate()}.${dt.getMonth() + 1}.`;
  return `<div class="modal-bg" data-a="day-close"><div class="modal">
    <div class="mh"><b>${title}</b><button data-a="day-close">✕</button></div>
    <div class="s" style="margin-bottom:12px">${p ? `Krafttraining: ${esc(p)}` : 'Kein Krafttraining'}${c ? ' · Cardio eingetragen' : ''}</div>
    <button class="btn ${c ? 'light' : ''}" data-a="cardio" data-k="${k}" data-on="${c ? '' : '1'}">${c ? 'Cardio entfernen' : 'Cardio eintragen'}</button>
  </div></div>`;
}

function renderTraining() {
  const plan = planById(T.plan);
  if (!plan) { $('#app').innerHTML = `<div class="wrap"><h1>Schmiede <span class="ember">⚒</span></h1>${S.error ? `<div class="err">${esc(S.error)}</div>` : '<div class="s">Lade …</div>'}</div>`; return; }
  const exs = T.order.map((k) => exList().find((e) => e.k === k)).filter(Boolean);
  const html = exs.map((e) => {
    const done = exDone(e); const openE = !done || T.open[e.k];
    const rows = rowsOf(e);
    const work = rows.filter((r) => !r.warm);
    const lastHit = goalReached(lastSets(plan.id, e.k).filter((x) => !x.side || x.side === 'L'), e);
    const nowHit = done && work.every((r) => num(T.vals[r.key]?.r) >= e.hi);
    const anyDone = work.some((r) => T.done[r.key]);
    return `<div class="ex ${done ? 'done' : ''}" data-k="${e.k}">
      <div class="ex-h">
        <div class="nm" data-a="toggle" data-k="${e.k}">${esc(exName(e))}<small>Ziel ${e.lo}–${e.hi} Wdh.${e.side ? ' · je Seite' : ''}${e.pair ? ' · Gewicht je Hantel' : ''}</small></div>
        ${!done ? '<button class="later" data-a="later">später</button>' : ''}
        <span class="drag" aria-label="verschieben">⠿</span>
      </div>
      ${openE ? `<div class="tools">${lib(e.k)?.link ? `<a href="${esc(lib(e.k).link)}" target="_blank" rel="noopener">▶ Anleitung</a>` : ''}<button data-a="swap" data-k="${e.k}">⇄ Tauschen</button></div>
      ${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}
      ${lastHit && !anyDone ? `<button class="tip" data-a="plus" data-k="${e.k}">🔥 Letztes Mal oberes Ziel erreicht → +2,5 kg übernehmen</button>` : ''}
      ${rows.map((r) => { const v = T.vals[r.key] || {}; const l = r.warm ? null : lastRow(plan.id, r);
        return `<div class="set ${r.warm ? 'warm' : ''}">
          <span class="n">${r.label}</span>
          <span class="unit${e.pair ? ' pair' : ''}"><input inputmode="decimal" data-key="${r.key}" data-f="w" value="${esc(kg(v.w))}"></span>
          <span class="x">×</span>
          <input inputmode="numeric" pattern="[0-9]*" data-key="${r.key}" data-f="r" value="${esc(v.r ?? '')}" placeholder="${l?.r ?? e.hi}">
          <button class="chk ${T.done[r.key] ? 'on' : ''}" data-a="check" data-key="${r.key}">✓</button>
          ${l ? `<span class="last">zuletzt ${kg(l.w)} kg × ${l.r}</span>` : ''}
        </div>`; }).join('')}
      ${nowHit ? '<div class="tip">🔥 Oberes Ziel erreicht → nächstes Mal +2,5 kg</div>' : ''}` : ''}
    </div>`;
  }).join('');
  const left = T.rest ? Math.round((T.rest.end - Date.now()) / 1000) : 0;
  $('#app').innerHTML = `<div class="wrap">
    <div class="topbar"><button data-a="discard">✕ Abbrechen</button><span style="color:var(--muted);font-size:14px;font-weight:600">${esc(planTitle(plan))} · <span id="dur">${Math.floor((Date.now() - T.start) / 60000)} min</span></span></div>
    ${S.error ? `<div class="err">${esc(S.error)}</div>` : ''}
    <div class="sync" id="sync">${syncText()}</div>
    <div id="list">${html}</div>
    <button class="finish" data-a="finish">Training beenden</button>
    <div class="pad"></div>
  </div>
  ${S.swap ? swapHtml() : ''}
  ${T.rest ? `<div class="timer ${left < 0 ? 'over' : ''}" id="timer"><span class="tt" id="tt"></span><button data-a="rest" data-d="-15">−15</button><button data-a="rest" data-d="15">+15</button><button data-a="rest" data-d="x">✕</button></div>` : ''}`;
  tick();
}

// ---------- Tauschen ----------
function swapList() {
  const sw = S.swap; const q = sw.q.trim().toLowerCase();
  const inUse = new Set(exList().map((e) => e.k));
  const all = (S.data?.exercises || []).filter((x) => !inUse.has(x.k) && (!q || x.name.toLowerCase().includes(q) || x.muscle.toLowerCase().includes(q)));
  if (!all.length) return `<div class="s" style="padding:10px 0">${q ? 'Nichts gefunden – leg die Übung neu an.' : 'Keine weiteren Übungen.'}</div>`;
  const groups = {}; all.forEach((x) => { (groups[x.muscle || 'Sonstiges'] = groups[x.muscle || 'Sonstiges'] || []).push(x); });
  return Object.keys(groups).sort((a, b) => MUSCLES.indexOf(a) - MUSCLES.indexOf(b)).map((g) => `<div class="grp">${esc(g)}</div>${groups[g].map((x) => `<button class="pickex" data-a="swap-pick" data-k="${x.k}">${esc(x.name)}</button>`).join('')}`).join('');
}
function swapHtml() {
  const sw = S.swap; const from = exList().find((e) => e.k === sw.from);
  const f = sw.form;
  return `<div class="modal-bg"><div class="modal">
    <div class="mh"><b>${f ? 'Neue Übung' : `Tauschen: ${esc(from ? exName(from) : '')}`}</b><button data-a="swap-close">✕</button></div>
    ${f ? `<div class="field"><label>Name</label><input class="input" id="nf-name" value="${esc(f.name)}" placeholder="z. B. T-Bar-Rudern"></div>
      <div class="field"><label>Muskelgruppe</label><select class="input" id="nf-muscle">${MUSCLES.map((m) => `<option ${m === f.muscle ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      <div class="field"><label>Liftmanual-Link (optional)</label><input class="input" id="nf-link" value="${esc(f.link)}" placeholder="https://liftmanual.com/…" inputmode="url" autocapitalize="off"></div>
      <a class="lmsearch" id="nf-search" href="https://liftmanual.com/?s=${encodeURIComponent(f.name)}" target="_blank" rel="noopener">🔎 Bei Liftmanual suchen (englisch)</a>
      <div class="s" style="margin:6px 0 12px">Übung dort öffnen, Adresse kopieren und oben einfügen.</div>
      <button class="btn" data-a="swap-save">Anlegen und tauschen</button>
      <button class="lmback" data-a="swap-back">‹ zurück zur Liste</button>`
    : `<div class="seg"><button data-a="swap-mode" data-m="today" class="${sw.mode === 'today' ? 'on' : ''}">Nur heute</button><button data-a="swap-mode" data-m="plan" class="${sw.mode === 'plan' ? 'on' : ''}">Dauerhaft im Plan</button></div>
      <div class="s" style="margin:-4px 0 10px">${sw.mode === 'plan' ? 'Wird in allen Plänen mit dieser Übung getauscht (schwer und moderat). Sätze, Ziele und Aufwärmsätze bleiben, das Gewicht trägst du neu ein.' : 'Nur in diesem Training, der Plan bleibt wie er ist.'}</div>
      <input class="input" id="swq" placeholder="Suchen …" value="${esc(sw.q)}" autocomplete="off">
      <div id="swlist">${swapList()}</div>
      <button class="btn" data-a="swap-new" style="margin-top:12px">＋ Neue Übung anlegen</button>`}
  </div></div>`;
}
function applySwap(to) {
  const sw = S.swap; const from = sw.from;
  const old = exList().find((e) => e.k === from); if (!old) return;
  const ne = { ...old, k: to, n: lib(to)?.name || to }; delete ne.w;
  T.ex = exList().map((e) => (e.k === from ? ne : e));
  T.order = T.order.map((k) => (k === from ? to : k));
  Object.keys(T.vals).forEach((key) => { if (key.startsWith(`${from}|`)) delete T.vals[key]; });
  rowsOf(ne).forEach((r) => { T.vals[r.key] = r.warm ? { w: r.w, r: r.r } : { w: '', r: '' }; });
  if (sw.mode === 'plan') {
    send('sm_plan_swap', { from, to });
    plans().forEach((p) => { p.ex = p.ex.map((e) => (e.k === from ? (({ w, ...rest }) => ({ ...rest, k: to, n: ne.n }))(e) : e)); });
    try { localStorage.setItem('sm_data', JSON.stringify(S.data)); } catch (e) { /* egal */ }
  }
  S.swap = null; saveT(); render();
  toast(sw.mode === 'plan' ? `Getauscht – dauerhaft im Plan` : 'Getauscht – nur heute');
}

function renderLogin() {
  $('#app').innerHTML = `<div class="wrap"><a class="back" href="../">‹ Cockpit</a><h1>Schmiede</h1>
    ${S.error ? `<div class="err">${esc(S.error)}</div>` : ''}
    <form id="login-form" class="card">
      <div class="field"><label for="ln">Name</label><input class="input" id="ln" autocomplete="username" required></div>
      <div class="field"><label for="lp">PIN</label><input class="input" id="lp" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="current-password" required></div>
      <button class="btn" type="submit">Anmelden</button></form></div>`;
  $('#login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const login = { name: $('#ln').value.trim(), pin: $('#lp').value.trim() };
    try { const r = await api('login', {}, login); login.name = r.name; } catch (e) { S.error = e.message; renderLogin(); return; }
    S.login = login; S.error = '';
    try { localStorage.setItem(LS_KEY, JSON.stringify(login)); } catch (e) { /* egal */ }
    load();
  });
}

function toast(msg) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>`; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3000);
}

async function setCardio(day, on, btn) {
  btn.disabled = true;
  try {
    await api('sm_cardio', { day, on });
    const ss = S.data.sessions || (S.data.sessions = []);
    S.data.sessions = ss.filter((x) => !(x.plan === 'cardio' && x.day === day));
    if (on) S.data.sessions.push({ plan: 'cardio', day });
    S.day = null; render();
    toast(on ? 'Cardio eingetragen' : 'Cardio entfernt');
  } catch (e) { btn.disabled = false; toast(e.message === NET_ERR ? 'Kein Netz – bitte später nochmal' : e.message); }
}

async function load() {
  if (!T) render();
  await flush();
  try {
    S.data = await api('sm_load');
    S.error = '';
    try { localStorage.setItem('sm_data', JSON.stringify(S.data)); } catch (e) { /* egal */ }
    let local = null; try { local = JSON.parse(localStorage.getItem(T_KEY) || 'null'); } catch (e) { local = null; }
    const open = S.data.open;
    if (local && (Q.length || (open && open.id === local.id))) T = local;
    else if (open) T = fromServer(open);
    else T = null;
    saveT();
  } catch (e) {
    if (/PIN falsch/.test(e.message)) { try { localStorage.removeItem(LS_KEY); } catch (x) { /* egal */ } S.login = null; }
    S.error = e.message;
    if (e.message === NET_ERR && !S.data) { try { S.data = JSON.parse(localStorage.getItem('sm_data') || 'null'); } catch (x) { S.data = null; } if (S.data) S.error = 'Offline – Sätze werden gespeichert, sobald wieder Netz da ist.'; }
  }
  render();
}

// ---------- Eingaben ----------
function rowByKey(key) {
  const plan = planById(T.plan); const k = key.split('|')[0];
  const e = exList().find((x) => x.k === k); return { e, row: rowsOf(e).find((r) => r.key === key) };
}
document.addEventListener('input', (ev) => {
  if (S.swap) {
    if (ev.target.id === 'swq') { S.swap.q = ev.target.value; $('#swlist').innerHTML = swapList(); return; }
    if (S.swap.form && ev.target.id?.startsWith('nf-')) {
      S.swap.form[ev.target.id.slice(3)] = ev.target.value;
      if (ev.target.id === 'nf-name') $('#nf-search').href = `https://liftmanual.com/?s=${encodeURIComponent(ev.target.value)}`;
      return;
    }
  }
  const i = ev.target.closest('input[data-key]'); if (!i || !T) return;
  const v = T.vals[i.dataset.key] = T.vals[i.dataset.key] || {};
  v[i.dataset.f] = i.dataset.f === 'w' ? i.value : i.value.replace(/\D/g, '');
  saveT();
});
document.addEventListener('change', (ev) => {
  const i = ev.target.closest('input[data-key]'); if (!i || !T) return;
  const key = i.dataset.key;
  if (T.done[key]) saveRow(rowByKey(key).row);
  if (i.dataset.f === 'w') { // Gewicht in die folgenden, noch offenen Arbeitssätze übernehmen
    const { e, row } = rowByKey(key);
    if (row && !row.warm) rowsOf(e).filter((r) => !r.warm && !T.done[r.key] && (r.idx > row.idx || (r.idx === row.idx && r.side > row.side))).forEach((r) => {
      T.vals[r.key].w = T.vals[key].w;
      const el = document.querySelector(`input[data-key="${r.key}"][data-f="w"]`); if (el) el.value = T.vals[key].w;
    });
    saveT();
  }
});
document.addEventListener('focusin', (ev) => { const i = ev.target.closest('input[data-key]'); if (i) setTimeout(() => i.select(), 0); });

document.addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-a]'); if (!a) return;
  const act = a.dataset.a;
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; } }
  else if (audio.state === 'suspended') audio.resume();
  if (act === 'day') { S.day = a.dataset.k; render(); return; }
  if (act === 'day-close') { if (ev.target.closest('.modal') && !ev.target.closest('button')) return; S.day = null; render(); return; }
  if (act === 'cardio') { setCardio(a.dataset.k, !!a.dataset.on, a); return; }
  if (act === 'pick') { S.pick = !S.pick; render(); return; }
  if (act === 'choose') { S.plan = a.dataset.id === nextPlan()?.id ? null : a.dataset.id; S.pick = false; render(); return; }
  if (act === 'start') { const p = S.plan ? planById(S.plan) : nextPlan(); if (p) { S.plan = null; startTraining(p); } return; }
  if (!T) return;
  const card = a.closest('.ex');
  if (act === 'swap') {
    const e = exList().find((x) => x.k === a.dataset.k);
    if (rowsOf(e).some((r) => T.done[r.key])) { toast('Schon Sätze abgehakt – erst die Haken entfernen'); return; }
    S.swap = { from: a.dataset.k, mode: 'today', q: '', form: null }; render(); return;
  }
  if (act === 'swap-close') { S.swap = null; render(); return; }
  if (act === 'swap-mode') { S.swap.mode = a.dataset.m; render(); return; }
  if (act === 'swap-new') { S.swap.form = { name: S.swap.q, muscle: lib(S.swap.from)?.muscle || 'Sonstiges', link: '' }; render(); return; }
  if (act === 'swap-back') { S.swap.form = null; render(); return; }
  if (act === 'swap-pick') { applySwap(a.dataset.k); return; }
  if (act === 'swap-save') {
    const f = S.swap.form;
    if (!f.name.trim()) { toast('Bitte einen Namen eintragen'); return; }
    if (f.link.trim() && !/^https:\/\//.test(f.link.trim())) { toast('Link muss mit https:// beginnen'); return; }
    a.disabled = true;
    api('sm_ex_save', { name: f.name.trim(), muscle: f.muscle, link: f.link.trim() }).then((r) => {
      S.data.exercises = (S.data.exercises || []).concat({ k: r.k, name: f.name.trim(), muscle: f.muscle, link: f.link.trim() });
      applySwap(r.k);
    }).catch((e) => { a.disabled = false; toast(e.message === NET_ERR ? 'Neue Übung geht nur mit Netz' : e.message); });
    return;
  }
  if (act === 'check') {
    const key = a.dataset.key; const { row, e } = rowByKey(key);
    if (T.done[key]) {
      T.done[key] = false; if (T.ids[key]) send('sm_set_del', { id: T.ids[key] }); delete T.ids[key];
    } else {
      const v = T.vals[key];
      if (num(v.w) == null) { toast('Bitte Gewicht eintragen'); return; }
      if (!v.r) v.r = String(lastRow(T.plan, row)?.r ?? (row.warm ? row.r : e.hi));
      T.done[key] = true; saveRow(row); startRest();
    }
    saveT(); render(); return;
  }
  if (act === 'later') { const k = card.dataset.k; T.order = T.order.filter((x) => x !== k).concat(k); saveT(); render(); return; }
  if (act === 'toggle') { const k = a.dataset.k; T.open[k] = !T.open[k]; saveT(); render(); return; }
  if (act === 'plus') {
    const ex = exList().find((x) => x.k === a.dataset.k);
    rowsOf(ex).filter((r) => !r.warm && !T.done[r.key]).forEach((r) => { T.vals[r.key].w = (num(T.vals[r.key].w) || 0) + 2.5; });
    saveT(); render(); toast('+2,5 kg übernommen'); return;
  }
  if (act === 'rest') {
    if (!T.rest) return;
    if (a.dataset.d === 'x') T.rest = null; else { T.rest.end += Number(a.dataset.d) * 1000; T.rest.beeped = false; }
    saveT(); render(); return;
  }
  if (act === 'finish') {
    const any = Object.values(T.done).some(Boolean);
    if (!any && !confirm('Noch kein Satz abgehakt. Training trotzdem beenden?')) return;
    if (any && !confirm('Training beenden?')) return;
    send('sm_finish', { id: T.id }); T = null; saveT(); toast(any ? 'Training gespeichert 💪' : 'Training verworfen');
    setTimeout(load, 300); return;
  }
  if (act === 'discard') {
    if (!confirm('Training abbrechen? Alle Sätze dieses Trainings werden gelöscht.')) return;
    send('sm_discard', { id: T.id }); T = null; saveT(); setTimeout(load, 300);
  }
});

// ---------- Ziehen zum Umsortieren ----------
let drag = null;
document.addEventListener('pointerdown', (ev) => {
  const h = ev.target.closest('.drag'); if (!h || !T) return;
  ev.preventDefault();
  const card = h.closest('.ex');
  drag = { card, y: ev.clientY, dy: 0 };
  card.classList.add('dragging');
  h.setPointerCapture?.(ev.pointerId);
});
document.addEventListener('pointermove', (ev) => {
  if (!drag) return;
  ev.preventDefault();
  drag.dy = ev.clientY - drag.y;
  const c = drag.card;
  const prev = c.previousElementSibling; const next = c.nextElementSibling;
  if (next && drag.dy > next.offsetHeight / 2 + 5) { next.after(c); drag.y += next.offsetHeight + 10; drag.dy = ev.clientY - drag.y; }
  else if (prev && -drag.dy > prev.offsetHeight / 2 + 5) { prev.before(c); drag.y -= prev.offsetHeight + 10; drag.dy = ev.clientY - drag.y; }
  c.style.transform = `translateY(${drag.dy}px)`;
}, { passive: false });
function endDrag() {
  if (!drag) return;
  drag.card.style.transform = ''; drag.card.classList.remove('dragging');
  T.order = [...document.querySelectorAll('#list .ex')].map((x) => x.dataset.k);
  drag = null; saveT(); render();
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.login) { flush(); if (!T) load(); else tick(); } });

(function init() {
  try { const s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (s && s.name && s.pin) S.login = s; } catch (e) { /* egal */ }
  try { T = JSON.parse(localStorage.getItem(T_KEY) || 'null'); } catch (e) { T = null; }
  if (S.login) load(); else render();
})();
