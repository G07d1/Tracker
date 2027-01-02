'use strict';
// Startseite: Begrüßung, Level-Banner, Kacheln (Yazino, Training) und Schnellknöpfe.
// Login wird mit Yazino geteilt (gleicher Speicher 'et_login').
const SB_URL = 'https://reithvwizkydktydpwni.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlaXRodndpemt5ZGt0eWRwd25pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MjgyNTQsImV4cCI6MjExMDAwNDI1NH0.qZb4pyBQHPK488Y7YwlhrGdfEDGOIHH_IjQKeF12T0w';
const LS_KEY = 'et_login';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('de-DE');

const S = { login: null, data: null, error: '', loading: false };

function dayKey(offset = 0) {
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
async function api(action, data = {}, login = S.login) {
  let res;
  try {
    res = await fetch(`${SB_URL}/rest/v1/rpc/et_api`, {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_name: login?.name || '', p_pin: login?.pin || '', p_action: action, p_data: data }),
    });
  } catch (e) { throw new Error('Keine Verbindung zum Server. Bist du online?'); }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || `Serverfehler (${res.status})`);
  return body;
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : h < 22 ? 'Guten Abend' : 'Gute Nacht';
}
function dateLine() {
  return new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'short' });
}

function ring(pct, color, label) {
  const r = 50; const c = 2 * Math.PI * r;
  const has = pct != null;
  const len = has ? (Math.max(0, Math.min(100, pct)) / 100) * c : 0;
  return `<div class="rc"><svg viewBox="0 0 120 120">
      <circle class="track" cx="60" cy="60" r="${r}" fill="none" stroke-width="12"/>
      ${has ? `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 60 60)"/>` : ''}
      <text x="60" y="69" text-anchor="middle">${has ? `${Math.round(pct)} %` : '–'}</text>
    </svg>${label}</div>`;
}

function todaySums() {
  const d = S.data; const day = dayKey(0);
  if (!d) return null;
  const list = (d.entries || []).filter((e) => e.day === day);
  const kcal = list.reduce((a, e) => a + (Number(e.kcal) || 0), 0);
  const g = d.goals || {};
  const goal = Math.round((Number(g.protein) || 0) * 4 + (Number(g.carbs) || 0) * 4 + (Number(g.fat) || 0) * 9);
  return { kcal, goal };
}

// Schmiede-Kachel: laufendes oder nächstes Training
function smTile() {
  const d = S.sm;
  if (!d || !(d.plans || []).length) return `<div class="big" style="font-size:16px;color:var(--muted)">${S.loading ? 'Lade …' : 'Öffnen'}</div>`;
  const pl = d.plans; const name = (p) => `${p.name} · ${p.block === 's' ? 'schwer' : 'moderat'}`;
  if (d.open) { const p = pl.find((x) => x.id === d.open.plan); return `<div class="big" style="font-size:18px">${esc(p ? p.name : 'Training')}</div><div class="s">läuft gerade</div>`; }
  const last = (d.sessions || []).filter((x) => x.plan !== 'cardio')[0]; // Cardio-Einträge zählen nicht für die Reihenfolge
  const i = last ? pl.findIndex((x) => x.id === last.plan) : -1;
  const nx = pl[(i + 1) % pl.length];
  const ago = last ? Math.round((new Date(`${dayKey(0)}T12:00`) - new Date(`${last.day}T12:00`)) / 864e5) : null;
  return `<div class="s" style="margin-top:auto">Nächstes</div><div class="big" style="font-size:18px;margin-top:0;white-space:normal">${esc(name(nx))}</div>
    <div class="s">${ago == null ? 'noch kein Training' : ago === 0 ? 'zuletzt heute' : ago === 1 ? 'zuletzt gestern' : `zuletzt vor ${ago} Tagen`}</div>`;
}

function render() {
  const app = $('#app');
  if (!S.login) { renderLogin(); return; }
  const sums = todaySums();
  const ws = S.data?.waterSizes || { glass: 250, bottle: 500 };
  // Level: neuester Tag mit Health-Werten
  // Kurzbefehl heute noch nicht gelaufen: keine alten Werte, Antippen startet „Health Level“
  const stale = S.lvLast !== undefined && !ranToday(S.lvLast);
  const lday = S.level && !stale ? LV.latestDay(S.level, dayKey(0)) : null;
  const level = lday ? LV.compute(S.level, lday) : null;
  app.innerHTML = `
    <div class="wrap">
      ${S.error ? `<div class="err">${esc(S.error)}</div>` : ''}
      <div class="date">${esc(dateLine())}</div>
      <h1>${greeting()}, ${esc(S.login.name)}</h1>

      <a class="hero" href="${stale ? `shortcuts://run-shortcut?name=${encodeURIComponent('Health Level')}` : 'level/'}" style="display:block">
        <div class="row"><div class="t">Dein Level ${!lday || lday === dayKey(0) ? 'heute' : `(Stand ${lday.slice(8, 10)}.${lday.slice(5, 7)}.)`}</div><div class="chev">${stale ? '↻' : '›'}</div></div>
        <div class="s">${stale ? 'Heute noch nicht geholt – antippen, danach zurück wischen' : esc(LV.text(level))}</div>
        <div class="ringrow">
          ${ring(level?.recovery ?? null, 'var(--rec)', 'Erholung')}
          ${ring(level?.sleepScore ?? null, 'var(--sleep)', 'Schlaf')}
        </div>
      </a>

      <div class="grid">
        <a class="card tile" href="ernaehrung/">
          <div class="row"><div class="ico" style="background:var(--ico-y)">🥗</div><div class="t">Yazino</div></div>
          ${sums ? `<div class="big">${n0(sums.kcal)}<small> / ${n0(sums.goal)}</small></div>
          <div class="s">kcal heute</div>
          <div class="bar ${sums.kcal > sums.goal ? 'over' : ''}"><i style="width:${sums.goal ? Math.min(100, sums.kcal / sums.goal * 100) : 0}%"></i></div>`
            : `<div class="big" style="font-size:16px;color:var(--muted)">${S.loading ? 'Lade …' : 'Öffnen'}</div>`}
        </a>
        <a class="card tile" href="schmiede/">
          <div class="row"><div class="ico" style="background:var(--ico-t)">⚒️</div><div class="t">Schmiede</div></div>
          ${smTile()}
        </a>
      </div>

      <div class="quick">
        <a href="ernaehrung/#add">＋ Essen</a>
        <button data-water="${ws.glass}">💧 Glas</button>
        <button data-water="${ws.bottle}">💧 Flasche</button>
      </div>

      <div class="foot"><button data-a="logout">Abmelden (${esc(S.login.name)})</button></div>
    </div>`;
}

function renderLogin() {
  $('#app').innerHTML = `
    <div class="wrap">
      <h1 style="margin-top:30px">Cockpit</h1>
      ${S.error ? `<div class="err">${esc(S.error)}</div>` : ''}
      <form id="login-form" class="card">
        <div class="field"><label for="ln">Name</label><input class="input" id="ln" autocomplete="username" required></div>
        <div class="field"><label for="lp">PIN</label><input class="input" id="lp" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="current-password" required></div>
        <button class="btn" type="submit">Anmelden</button>
      </form>
    </div>`;
  $('#login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const login = { name: $('#ln').value.trim(), pin: $('#lp').value.trim() };
    try {
      const r = await api('login', {}, login);
      login.name = r.name;
    } catch (e) { S.error = e.message; renderLogin(); return; }
    S.login = login; S.error = '';
    try { localStorage.setItem(LS_KEY, JSON.stringify(login)); } catch (e) { /* egal */ }
    load();
  });
}

// lief der Kurzbefehl „Health Level“ heute (lokales Datum)?
function ranToday(at) {
  if (!at) return false;
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === dayKey(0);
}

async function load() {
  S.loading = true; render();
  try {
    const [data, lv, sm, ll] = await Promise.all([
      api('load', { from: dayKey(0), to: dayKey(0) }),
      api('level_load', { from: dayKey(-31), to: dayKey(0) }).catch(() => []),
      api('sm_load').catch(() => null),
      api('level_last').catch(() => null),
    ]);
    S.sm = sm;
    S.data = data;
    S.level = LV.byDay(lv);
    S.lvLast = ll ? ll.at : undefined; // undefined = unbekannt (Fehler) → Werte wie bisher zeigen
    S.error = '';
  } catch (e) {
    if (/PIN falsch/.test(e.message)) { try { localStorage.removeItem(LS_KEY); } catch (x) { /* egal */ } S.login = null; }
    S.error = e.message;
  }
  S.loading = false; render();
}

// Wasser direkt von der Startseite (gleiche Speicherung wie in Yazino)
let toastTimer; let pendingWater = 0; let waterTimer;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button id="toast-undo">Rückgängig</button>' : ''}`;
  t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 4000);
  if (undo) $('#toast-undo').onclick = () => { t.hidden = true; undo(); };
}
function changeWater(delta) {
  if (!S.data) return;
  const day = dayKey(0);
  S.data.water = S.data.water || {};
  S.data.water[day] = Math.max(0, (Number(S.data.water[day]) || 0) + delta);
  clearTimeout(waterTimer);
  waterTimer = setTimeout(async () => {
    try { await api('water_set', { day, ml: S.data.water[day] }); } catch (e) { S.error = e.message; load(); }
  }, 600);
}

document.addEventListener('click', (ev) => {
  const w = ev.target.closest('[data-water]');
  if (w) {
    const ml = Number(w.dataset.water) || 0;
    if (!(ml > 0) || !S.data) return;
    changeWater(ml);
    toast(`+${n0(ml)} ml Wasser`, () => changeWater(-ml));
    return;
  }
  const a = ev.target.closest('[data-a]');
  if (a && a.dataset.a === 'logout') {
    try { localStorage.removeItem(LS_KEY); } catch (e) { /* egal */ }
    S.login = null; S.data = null; render();
  }
});

// beim Zurückkommen (z. B. aus Yazino) aktualisieren
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.login) load(); });
window.addEventListener('pageshow', (ev) => { if (ev.persisted && S.login) load(); });

(function init() {
  try { const s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (s && s.name && s.pin) S.login = s; } catch (e) { /* egal */ }
  if (S.login) load(); else render();
})();
