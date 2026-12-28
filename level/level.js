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

// ---------- Energiebilanz & Körper ----------
const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('de-DE');
const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + n0(Math.abs(v));
const val = (d, k) => { const x = S.m?.[d]?.[k]; return x == null ? null : Number(x); };
// Grundumsatz: Mifflin-St Jeor (Mann) mit dem zuletzt eingetragenen Gewicht – oder fester Wert.
// Health-Ruheenergie wird nicht genutzt: zwei Uhren schreiben parallel und verdoppeln sie.
const BMR_KEY = 'lv_bmr';
function bmrCfg() { let c = {}; try { c = JSON.parse(localStorage.getItem(BMR_KEY) || '{}') || {}; } catch (e) { /* egal */ }
  return { mode: c.mode || 'formel', h: c.h || 190, age: c.age || 49, ageYear: c.ageYear || 2026, fixed: c.fixed || 2200 }; }
function setBmrCfg(c) { try { localStorage.setItem(BMR_KEY, JSON.stringify(c)); } catch (e) { /* egal */ } }
function weightOn(d) { const w = series('weight_kg'); let x = w[0]?.v ?? null; for (const e of w) { if (e.d <= d) x = e.v; else break; } return x; }
function bmr(d) { const c = bmrCfg(); if (c.mode === 'fest') return c.fixed;
  const kg = weightOn(d); if (kg == null) return c.fixed;
  const age = c.age + (Number(d.slice(0, 4)) - c.ageYear);
  return 10 * kg + 6.25 * c.h - 5 * age + 5; }
function dayShare(d) { if (d !== dayKey(0)) return 1; const n = new Date(); return (n.getHours() * 60 + n.getMinutes()) / 1440; }
function burn(d) { const a = val(d, 'energy_active_kcal'); return a == null ? null : a + bmr(d) * dayShare(d); }
function bal(d) { const e = S.eat?.[d]; const b = burn(d); return e > 0 && b > 0 ? { eat: e, burn: b, bal: e - b } : null; }
const balCls = (v) => (v <= 0 ? 'def' : 'sur');
function energyCard(today) {
  const days = []; for (let i = 14; i >= 1; i--) days.push(LV.addDays(today, -i));
  const has = days.some((d) => burn(d) != null) || burn(today) != null;
  if (!has) return `<div class="card"><div class="sec">Energiebilanz</div><div class="note">Noch keine Verbrauchsdaten – die kommen mit dem neuen Kurzbefehl (Aktive Energie + Ruheenergie).</div></div>`;
  const last7 = days.slice(-7).map(bal).filter(Boolean);
  const avg = (k) => last7.reduce((a, x) => a + x[k], 0) / last7.length;
  const y = bal(days[days.length - 1]); const t = { eat: S.eat?.[today] || 0, burn: burn(today) };
  const max = Math.max(300, ...days.map((d) => Math.abs(bal(d)?.bal || 0)));
  const bars = days.map((d) => { const b = bal(d); if (!b) return '<div><i class="none"></i></div>';
    const h = Math.max(3, Math.abs(b.bal) / max * 50);
    return `<div title="${fmt(d)}: ${sgn(b.bal)} kcal"><i class="${balCls(b.bal)}" style="height:${h}%;${b.bal <= 0 ? 'top:50%' : `bottom:50%`}"></i></div>`; }).join('');
  return `<div class="card">
    <div class="sec">Energiebilanz</div>
    ${last7.length ? `<div class="bal-big ${balCls(avg('bal'))}">${sgn(avg('bal'))} <small>kcal/Tag · Ø ${last7.length} Tag${last7.length === 1 ? '' : 'e'}</small></div>
      <div class="note" style="margin:2px 0 8px">${avg('bal') <= 0 ? 'Defizit' : 'Überschuss'} · gegessen Ø ${n0(avg('eat'))} · verbraucht Ø ${n0(avg('burn'))}</div>` : '<div class="note">Für den Schnitt fehlen noch Tage mit Essen und Verbrauch.</div>'}
    <div class="kv"><span>Gestern</span><span>${y ? `<b class="${balCls(y.bal)}">${sgn(y.bal)}</b><small>${n0(y.eat)} / ${n0(y.burn)}</small>` : '–'}</span></div>
    <div class="kv muted"><span>Heute bisher</span><span>${t.burn ? `<b>${sgn(t.eat - t.burn)}</b><small>${n0(t.eat)} / ${n0(t.burn)}</small>` : '–'}</span></div>
    <div class="balhist">${bars}</div><div class="histx"><span>${fmt(days[0])}</span><span>${fmt(days[days.length - 1])}</span></div>
    <div class="note" style="margin-top:8px">Gegessen aus Yazino, verbraucht = Aktive Energie (Watch) + Grundumsatz. Grün = Defizit.</div>
    ${bmrBox(today)}
  </div>`;
}
function bmrBox(today) {
  const c = bmrCfg(); const kg = weightOn(today); const age = c.age + (Number(today.slice(0, 4)) - c.ageYear);
  const info = c.mode === 'fest' ? 'fester Wert' : kg == null ? 'fester Wert (noch kein Gewicht)' : `Mifflin-St Jeor · ${c.h} cm, ${age} J., ${String(kg).replace('.', ',')} kg`;
  return `<div class="bmr"><div class="kv"><span>Grundumsatz</span><span><b>${n0(bmr(today))}</b><small>kcal/Tag</small></span></div>
    <div class="note">${info} <button class="link" data-a="bmr-toggle">${S.bmrOpen ? 'fertig' : 'ändern'}</button></div>
    ${S.bmrOpen ? `<div class="bform">
      <div class="seg"><button data-a="bmr-mode" data-v="formel" class="${c.mode === 'formel' ? 'on' : ''}">Formel</button><button data-a="bmr-mode" data-v="fest" class="${c.mode === 'fest' ? 'on' : ''}">Fester Wert</button></div>
      ${c.mode === 'formel' ? `<label>Größe (cm)<input id="bmr-h" inputmode="numeric" value="${c.h}"></label><label>Alter<input id="bmr-age" inputmode="numeric" value="${age}"></label>`
        : `<div class="step"><button data-a="bmr-fix" data-v="-50">−</button><b>${n0(c.fixed)}</b><button data-a="bmr-fix" data-v="50">+</button></div>`}
    </div>` : ''}</div>`;
}
function series(k) { return Object.keys(S.m || {}).sort().filter((d) => val(d, k) != null).map((d) => ({ d, v: val(d, k) })); }
function bodyCard(today) {
  const w = series('weight_kg'); const c = series('waist_cm');
  const line = (arr, unit, step) => { if (!arr.length) return '–'; const l = arr[arr.length - 1]; const f = arr[0];
    const diff = arr.length > 1 ? l.v - f.v : null;
    return `<b>${String(l.v).replace('.', ',')} ${unit}</b><small>${fmt(l.d)}${diff != null ? ` · ${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${String(Math.round(Math.abs(diff) * 10) / 10).replace('.', ',')} seit ${fmt(f.d)}` : ''}</small>`; };
  const f = S.bodyForm;
  return `<div class="card">
    <div class="sec">Gewicht &amp; Bauchumfang</div>
    <div class="kv"><span>Gewicht</span><span>${line(w, 'kg')}</span></div>
    <div class="kv"><span>Bauchumfang</span><span>${line(c, 'cm')}</span></div>
    ${f ? `<div class="bform">
      <label>Datum<input type="date" id="bf-d" value="${f.d}" max="${today}"></label>
      <label>Gewicht (kg)<input id="bf-w" inputmode="decimal" placeholder="z. B. 95,4"></label>
      <label>Bauchumfang (cm)<input id="bf-c" inputmode="decimal" placeholder="optional"></label>
      <div class="brow"><button data-a="body-cancel">Abbrechen</button><button class="pri" data-a="body-save">Speichern</button></div>
    </div>` : '<button class="btn-light" data-a="body-open">＋ Eintragen</button>'}
    <div class="note" style="margin-top:8px">Am besten morgens, ausgeschlafen und vor dem Frühstück.</div>
  </div>`;
}
function reminders(today) {
  const out = [];
  const lw = series('weight_kg').pop(); const lc = series('waist_cm').pop();
  const ago = (d) => Math.round((new Date(`${today}T12:00`) - new Date(`${d}T12:00`)) / 864e5);
  if (!lw || ago(lw.d) >= 7) out.push(`⚖️ Gewicht ${lw ? `zuletzt vor ${ago(lw.d)} Tagen` : 'noch nie'} eingetragen`);
  if (!lc || ago(lc.d) >= 14) out.push(`📏 Bauchumfang ${lc ? `zuletzt vor ${ago(lc.d)} Tagen` : 'noch nie'} gemessen`);
  return out.length ? `<button class="remind" data-a="body-open">${out.join('<br>')}<span>Eintragen ›</span></button>` : '';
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
      ${reminders(today)}
      ${l ? `<div class="card">
        <div class="sec">Woher die Zahlen kommen</div>
        <div class="kv"><span>HRV</span><span><b>${l.hrv != null ? Math.round(l.hrv) + ' ms' : '–'}</b><small>${l.hrvAvg ? 'Ø ' + Math.round(l.hrvAvg) : ''}</small></span></div>
        <div class="kv"><span>Ruhepuls</span><span><b>${l.rhr != null ? Math.round(l.rhr) : '–'}</b><small>${l.rhrAvg ? 'Ø ' + Math.round(l.rhrAvg) : ''}</small></span></div>
        <div class="kv"><span>Schlaf</span><span><b>${LV.hm(l.sleepMin)}</b><small>Bedarf ${LV.hm(need)}</small></span></div>
        ${stTot ? `<div class="stages">${st.map((x) => `<i style="width:${(x[1] / stTot) * 100}%;background:${x[2]}"></i>`).join('')}</div>
        <div class="legend">${st.map((x) => `<span style="--c:${x[2]}">${x[0]} ${LV.hm(x[1])}</span>`).join('')}</div>` : ''}
        <div class="note" style="margin-top:10px">Ø = dein Schnitt der 30 Tage davor. Erholung: HRV 50 %, Ruhepuls 30 %, Schlaf 20 %.</div>
      </div>` : ''}
      ${energyCard(today)}
      <div id="body">${bodyCard(today)}</div>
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
  try {
    const [m, st] = await Promise.all([api('level_load', { from: dayKey(-120), to: dayKey(0) }), api('stats', { from: dayKey(-15), to: dayKey(0) }).catch(() => [])]);
    S.m = LV.byDay(m); S.eat = {}; (st || []).forEach((r) => { S.eat[r.day] = Number(r.kcal) || 0; }); S.error = '';
  }
  catch (e) { S.error = e.message; S.m = S.m || {}; }
  render();
}
document.addEventListener('change', (ev) => {
  if (ev.target.id !== 'bmr-h' && ev.target.id !== 'bmr-age') return;
  const c = bmrCfg(); const v = parseInt(ev.target.value, 10);
  if (ev.target.id === 'bmr-h' && v >= 120 && v <= 230) c.h = v;
  if (ev.target.id === 'bmr-age' && v >= 14 && v <= 100) { c.age = v; c.ageYear = new Date().getFullYear(); }
  setBmrCfg(c); render();
});
document.addEventListener('click', async (ev) => {
  const a = ev.target.closest('[data-a]');
  if (a) {
    const c = bmrCfg();
    if (a.dataset.a === 'bmr-toggle') { S.bmrOpen = !S.bmrOpen; render(); return; }
    if (a.dataset.a === 'bmr-mode') { c.mode = a.dataset.v; setBmrCfg(c); render(); return; }
    if (a.dataset.a === 'bmr-fix') { c.fixed = Math.max(1200, Math.min(3500, c.fixed + Number(a.dataset.v))); setBmrCfg(c); render(); return; }
    if (a.dataset.a === 'body-open') { S.bodyForm = { d: dayKey(0) }; render(); document.getElementById('body')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => document.getElementById('bf-w')?.focus(), 300); return; }
    if (a.dataset.a === 'body-cancel') { S.bodyForm = null; render(); return; }
    if (a.dataset.a === 'body-save') {
      const num = (id) => { const v = parseFloat(String(document.getElementById(id).value).replace(',', '.')); return Number.isFinite(v) ? v : null; };
      const d = document.getElementById('bf-d').value || dayKey(0); const w = num('bf-w'); const c = num('bf-c');
      if (w == null && c == null) { alert('Bitte Gewicht oder Bauchumfang eintragen.'); return; }
      if ((w != null && (w < 30 || w > 250)) || (c != null && (c < 40 || c > 200))) { alert('Der Wert sieht nicht plausibel aus.'); return; }
      const rows = []; if (w != null) rows.push({ day: d, key: 'weight_kg', value: w }); if (c != null) rows.push({ day: d, key: 'waist_cm', value: c });
      a.disabled = true;
      try { await api('health_put', { rows }); S.bodyForm = null; await load(); } catch (e) { a.disabled = false; alert(e.message); }
      return;
    }
  }
  const b = ev.target.closest('[data-need]'); if (!b) return;
  LV.setSleepNeed(Math.max(240, Math.min(720, LV.sleepNeed() + Number(b.dataset.need)))); render();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.login) load(); });
(function init() {
  try { const s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (s && s.name && s.pin) S.login = s; } catch (e) { /* egal */ }
  render(); if (S.login) load();
})();
