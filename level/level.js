'use strict';
// Level: Erholung & Schlaf aus Apple Health (Daten liefert der Kurzbefehl, Speicherung in lv_metrics)
const SB_URL = 'https://reithvwizkydktydpwni.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlaXRodndpemt5ZGt0eWRwd25pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MjgyNTQsImV4cCI6MjExMDAwNDI1NH0.qZb4pyBQHPK488Y7YwlhrGdfEDGOIHH_IjQKeF12T0w';
const LS_KEY = 'et_login';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { login: null, m: null, error: '' };

function dayKey(o = 0) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + o); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const fmt = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
async function api(action, data = {}) {
  let res;
  try {
    res = await fetch(`${SB_URL}/rest/v1/rpc/et_api`, { method: 'POST',
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_name: S.login?.name || '', p_pin: S.login?.pin || '', p_action: action, p_data: data }) });
  } catch (e) { throw new Error('Keine Verbindung zum Server. Bist du online?'); }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || `Serverfehler (${res.status})`);
  return body;
}

function ring(pct, color, label) {
  const r = 50; const c = 2 * Math.PI * r; const has = pct != null;
  const len = has ? (Math.max(0, Math.min(100, pct)) / 100) * c : 0;
  return `<div class="rc"><svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="${r}" fill="none" stroke-width="12"/>
    ${has ? `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 60 60)"/>` : ''}
    <text x="60" y="69" text-anchor="middle">${has ? `${Math.round(pct)} %` : '–'}</text></svg>${label}</div>`;
}
function hist(key, color, today) {
  const days = []; for (let i = 13; i >= 0; i--) days.push(LV.addDays(today, -i));
  const bars = days.map((d) => { const l = LV.compute(S.m, d); const v = l[key];
    return `<div title="${fmt(d)}">${v == null ? '<i class="none"></i>' : `<i style="height:${Math.max(3, v)}%;background:${color}"></i>`}</div>`; }).join('');
  return `<div class="hist">${bars}</div><div class="histx"><span>${fmt(days[0])}</span><span>${fmt(days[13])}</span></div>`;
}

function render() {
  const app = $('#app');
  if (!S.login) { app.innerHTML = '<div class="wrap"><a class="back" href="../">‹ Cockpit</a><h1>Level</h1><div class="card note">Bitte zuerst im Cockpit anmelden.</div></div>'; return; }
  const today = dayKey(0);
  const day = S.m ? LV.latestDay(S.m, today) : null;
  const l = S.m && day ? LV.compute(S.m, day) : null;
  const need = LV.sleepNeed();
  const st = l && l.sleepMin ? [['Tief', l.deep, '#4338ca'], ['REM', l.rem, '#818cf8'], ['Kern', l.core, '#a5b4fc'], ['Wach', l.awake, '#f59e0b']].filter((x) => x[1] > 0) : [];
  const stTot = st.reduce((a, x) => a + x[1], 0);
  app.innerHTML = `
    <div class="wrap">
      <a class="back" href="../">‹ Cockpit</a>
      <h1>Level</h1>
      ${S.error ? `<div class="err">${esc(S.error)}</div>` : ''}
      ${!S.m ? '<div class="note">Lade …</div>' : `
      <div class="hero">
        <div class="t">${day === today ? 'Heute' : day ? `Stand ${fmt(day)}` : 'Heute'}</div>
        <div class="s">${esc(LV.text(l))}</div>
        <div class="ringrow">${ring(l?.recovery ?? null, 'var(--rec)', 'Erholung')}${ring(l?.sleep ?? null, 'var(--sleep)', 'Schlaf')}</div>
      </div>
      <a class="btn-sync" href="shortcuts://run-shortcut?name=${encodeURIComponent('Health → Level')}">↻ Health holen</a>
      ${l ? `<div class="card">
        <div class="sec">Woher die Zahlen kommen</div>
        <div class="kv"><span>HRV</span><span><b>${l.hrv != null ? Math.round(l.hrv) + ' ms' : '–'}</b><small>${l.hrvAvg ? 'Ø ' + Math.round(l.hrvAvg) : ''}</small></span></div>
        <div class="kv"><span>Ruhepuls</span><span><b>${l.rhr != null ? Math.round(l.rhr) : '–'}</b><small>${l.rhrAvg ? 'Ø ' + Math.round(l.rhrAvg) : ''}</small></span></div>
        <div class="kv"><span>Schlaf</span><span><b>${LV.hm(l.sleepMin)}</b><small>Bedarf ${LV.hm(need)}</small></span></div>
        ${stTot ? `<div class="stages">${st.map((x) => `<i style="width:${(x[1] / stTot) * 100}%;background:${x[2]}"></i>`).join('')}</div>
        <div class="legend">${st.map((x) => `<span style="--c:${x[2]}">${x[0]} ${LV.hm(x[1])}</span>`).join('')}</div>` : ''}
        <div class="note" style="margin-top:10px">Ø = dein Schnitt der 30 Tage davor. Erholung: HRV 50 %, Ruhepuls 30 %, Schlaf 20 %.</div>
      </div>` : ''}
      <div class="card">
        <div class="sec">Erholung · 14 Tage</div>${hist('recovery', 'var(--rec)', today)}
      </div>
      <div class="card">
        <div class="sec">Schlaf · 14 Tage</div>${hist('sleep', 'var(--sleep)', today)}
      </div>
      <div class="card">
        <div class="sec">Schlafbedarf</div>
        <div class="step"><button data-need="-15">−</button><b>${LV.hm(need)}</b><button data-need="15">+</button></div>
      </div>`}
    </div>`;
}

async function load() {
  try { S.m = LV.byDay(await api('level_load', { from: dayKey(-45), to: dayKey(0) })); S.error = ''; }
  catch (e) { S.error = e.message; S.m = S.m || {}; }
  render();
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-need]'); if (!b) return;
  LV.setSleepNeed(Math.max(240, Math.min(720, LV.sleepNeed() + Number(b.dataset.need)))); render();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.login) load(); });
(function init() {
  try { const s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (s && s.name && s.pin) S.login = s; } catch (e) { /* egal */ }
  render(); if (S.login) load();
})();
