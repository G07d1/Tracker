'use strict';
// Level: Erholung & Schlaf aus Apple Health (Daten liefert der Kurzbefehl, Speicherung in lv_metrics)
const SB_URL = 'https://reithvwizkydktydpwni.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlaXRodndpemt5ZGt0eWRwd25pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MjgyNTQsImV4cCI6MjExMDAwNDI1NH0.qZb4pyBQHPK488Y7YwlhrGdfEDGOIHH_IjQKeF12T0w';
const LS_KEY = 'et_login';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { login: null, m: null, error: '', tab: 'heute' };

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
  if (!has) return `<div class="card"><div class="sec">Energiebilanz</div><div class="note">Noch keine Verbrauchsdaten – die kommen mit dem Kurzbefehl (Aktive Energie).</div></div>`;
  const last7 = days.slice(-7).map(bal).filter(Boolean);
  const avg = (k) => last7.reduce((a, x) => a + x[k], 0) / last7.length;
  const y = bal(days[days.length - 1]); const t = { eat: S.eat?.[today] || 0, burn: burn(today) };
  const max = Math.max(300, ...days.map((d) => Math.abs(bal(d)?.bal || 0)));
  const bars = days.map((d) => { const b = bal(d); if (!b) return '<div><i class="none"></i></div>';
    const h = Math.max(3, Math.abs(b.bal) / max * 50);
    return `<div title="${fmt(d)}: ${sgn(b.bal)} kcal"><i class="${balCls(b.bal)}" style="height:${h}%;${b.bal <= 0 ? 'top:50%' : `bottom:50%`}"></i></div>`; }).join('');
  return `<div class="card">
    <div class="sec">Energiebilanz ${info('bal')}</div>
    ${infoText('bal', 'Gegessen aus Yazino, verbraucht = Aktive Energie (Watch) + Grundumsatz (siehe Körper). Grün = Defizit, Orange = Überschuss. Nur ein Trend – entscheidend ist die Waage.')}
    ${last7.length ? `<div class="bal-big ${balCls(avg('bal'))}">${sgn(avg('bal'))} <small>kcal/Tag · Ø ${last7.length} Tag${last7.length === 1 ? '' : 'e'}</small></div>
      <div class="note" style="margin:2px 0 8px">${avg('bal') <= 0 ? 'Defizit' : 'Überschuss'} · gegessen Ø ${n0(avg('eat'))} · verbraucht Ø ${n0(avg('burn'))}</div>` : '<div class="note">Für den Schnitt fehlen noch Tage mit Essen und Verbrauch.</div>'}
    <div class="kv"><span>Gestern</span><span>${y ? `<b class="${balCls(y.bal)}">${sgn(y.bal)}</b><small>${n0(y.eat)} / ${n0(y.burn)}</small>` : '–'}</span></div>
    <div class="kv muted"><span>Heute bisher</span><span>${t.burn ? `<b>${sgn(t.eat - t.burn)}</b><small>${n0(t.eat)} / ${n0(t.burn)}</small>` : '–'}</span></div>
    <div class="balhist">${bars}</div><div class="histx"><span>${fmt(days[0])}</span><span>${fmt(days[days.length - 1])}</span></div>
  </div>`;
}
function bmrBox(today) {
  const c = bmrCfg(); const kg = weightOn(today); const age = c.age + (Number(today.slice(0, 4)) - c.ageYear);
  const info = c.mode === 'fest' ? 'fester Wert' : kg == null ? 'fester Wert (noch kein Gewicht)' : `Mifflin-St Jeor · ${c.h} cm, ${age} J., ${String(kg).replace('.', ',')} kg`;
  return `<div><div class="kv"><span>pro Tag</span><span><b>${n0(bmr(today))}</b><small>kcal/Tag</small></span></div>
    <div class="note">${info} <button class="link" data-a="bmr-toggle">${S.bmrOpen ? 'fertig' : 'ändern'}</button></div>
    ${S.bmrOpen ? `<div class="bform">
      <div class="seg"><button data-a="bmr-mode" data-v="formel" class="${c.mode === 'formel' ? 'on' : ''}">Formel</button><button data-a="bmr-mode" data-v="fest" class="${c.mode === 'fest' ? 'on' : ''}">Fester Wert</button></div>
      ${c.mode === 'formel' ? `<label>Größe (cm)<input id="bmr-h" inputmode="numeric" value="${c.h}"></label><label>Alter<input id="bmr-age" inputmode="numeric" value="${age}"></label>`
        : `<div class="step"><button data-a="bmr-fix" data-v="-50">−</button><b>${n0(c.fixed)}</b><button data-a="bmr-fix" data-v="50">+</button></div>`}
    </div>` : ''}</div>`;
}
function series(k) { return Object.keys(S.m || {}).sort().filter((d) => val(d, k) != null).map((d) => ({ d, v: val(d, k) })); }
function ago(today, d) { return Math.round((new Date(`${today}T12:00`) - new Date(`${d}T12:00`)) / 864e5); }
const dec = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const GOAL_KG = 93; // Ziel aus dem Brain: zurück auf 92–93 kg
function bodyForm(today) {
  const f = S.bodyForm; if (!f) return '';
  return `<div class="card" id="body"><div class="sec">Eintragen</div><div class="bform">
      <label>Datum<input type="date" id="bf-d" value="${f.d}" max="${today}"></label>
      <label>Gewicht (kg)<input id="bf-w" inputmode="decimal" placeholder="z. B. 95,4"></label>
      <label>Bauchumfang (cm)<input id="bf-c" inputmode="decimal" placeholder="optional"></label>
      <div class="brow"><button data-a="body-cancel">Abbrechen</button><button class="pri" data-a="body-save">Speichern</button></div>
    </div><div class="note" style="margin-top:8px">Am besten morgens, ausgeschlafen und vor dem Frühstück.</div></div>`;
}
function weightChart(w, today) {
  if (w.length < 2) return '<div class="note" style="margin-top:6px">Ab dem zweiten Eintrag gibt es hier eine Kurve.</div>';
  const t0 = new Date(`${w[0].d}T12:00`).getTime(); const t1 = Math.max(new Date(`${today}T12:00`).getTime(), t0 + 864e5);
  const vs = w.map((e) => e.v).concat(GOAL_KG); const lo = Math.min(...vs) - 0.5; const hi = Math.max(...vs) + 0.5;
  const X = (d) => 8 + (new Date(`${d}T12:00`).getTime() - t0) / (t1 - t0) * 284; const Y = (v) => 8 + (hi - v) / (hi - lo) * 94;
  const pts = w.map((e) => `${X(e.d).toFixed(1)},${Y(e.v).toFixed(1)}`).join(' '); const l = w[w.length - 1];
  return `<svg viewBox="0 0 300 110" class="wchart"><line x1="0" x2="300" y1="${Y(GOAL_KG).toFixed(1)}" y2="${Y(GOAL_KG).toFixed(1)}" class="goal"/>
    <text x="298" y="${(Y(GOAL_KG) - 5).toFixed(1)}" text-anchor="end">Ziel ${GOAL_KG}</text>
    <polyline points="${pts}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${X(l.d).toFixed(1)}" cy="${Y(l.v).toFixed(1)}" r="5" fill="var(--ink)"/></svg>
    <div class="histx"><span>${fmt(w[0].d)}</span><span>heute</span></div>`;
}
function tabKoerper(today) {
  const w = series('weight_kg'); const c = series('waist_cm'); const lw = w[w.length - 1]; const lc = c[c.length - 1];
  const diff = (a) => (a.length > 1 ? a[a.length - 1].v - a[0].v : null);
  const dw = diff(w); const dc = diff(c);
  const next = lc ? 14 - ago(today, lc.d) : 0;
  return `${bodyForm(today)}
    <div class="card"><div class="chead"><div class="sec">Gewicht</div><a class="plus" href="x-apple-health://" aria-label="In Health eintragen">＋</a></div>
      ${lw ? `<div class="big">${dec(lw.v)} <small>kg · ${fmt(lw.d)}</small></div>
      ${dw != null ? `<div class="note">${dw > 0 ? '+' : dw < 0 ? '−' : '±'}${dec(Math.abs(dw))} kg seit ${fmt(w[0].d)} · noch ${dec(Math.max(0, lw.v - GOAL_KG))} kg bis zum Ziel</div>` : ''}
      ${weightChart(w, today)}` : '<div class="note">Noch kein Gewicht eingetragen.</div>'}
    </div>
    <div class="card"><div class="chead"><div class="sec">Bauchumfang</div><a class="plus" href="x-apple-health://" aria-label="In Health eintragen">＋</a></div>
      ${lc ? `<div class="big">${dec(lc.v)} <small>cm · ${fmt(lc.d)}</small></div>
      <div class="note">${dc != null ? `${dc > 0 ? '+' : dc < 0 ? '−' : '±'}${dec(Math.abs(dc))} cm seit ${fmt(c[0].d)} · ` : ''}${next > 0 ? `nächste Messung in ${next} Tag${next === 1 ? '' : 'en'}` : 'Messung fällig'}</div>` : '<div class="note">Noch nicht gemessen.</div>'}
    </div>
    <div class="card"><div class="sec">Grundumsatz</div>${bmrBox(today)}</div>
    <div class="note" style="padding:0 4px">＋ öffnet Health. Gewicht und Taillenumfang dort eintragen – Level holt sie beim nächsten ↻ oder um 12 Uhr. Am besten morgens vor dem Frühstück wiegen.</div>`;
}
function reminders(today) {
  const out = [];
  const lw = series('weight_kg').pop(); const lc = series('waist_cm').pop();
  if (!lw || ago(today, lw.d) >= 7) out.push(`⚖️ Gewicht fällig${lw ? ` – vor ${ago(today, lw.d)} Tagen` : ''}`);
  if (!lc || ago(today, lc.d) >= 14) out.push(`📏 Bauchumfang fällig${lc ? ` – vor ${ago(today, lc.d)} Tagen` : ''}`);
  return out.length ? `<a class="pill" href="x-apple-health://"><span>${out.join('<br>')}</span><span>In Health ›</span></a>` : '';
}
function trend(v, avg, higherIsGood) {
  if (v == null || !avg) return '';
  const r = v / avg - 1; if (Math.abs(r) < 0.03) return '<span class="flat">→</span>';
  const good = (r > 0) === higherIsGood;
  return `<span class="${good ? 'good' : 'bad'}">${r > 0 ? '↑' : '↓'}</span>`;
}
function tile(label, arrow, value, unit, sub, extra = '') {
  return `<div class="kt" ${extra}><div class="l">${label}${arrow}</div><div class="v">${value}<small>${unit}</small></div><div class="d">${sub}</div></div>`;
}
function last7bal(today) {
  const days = []; for (let i = 7; i >= 1; i--) days.push(LV.addDays(today, -i));
  const b = days.map(bal).filter(Boolean); if (!b.length) return null;
  return b.reduce((a, x) => a + x.bal, 0) / b.length;
}
// lief der Kurzbefehl „Health Level“ heute (lokales Datum)?
function ranToday(at) {
  if (!at) return false;
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === dayKey(0);
}

function tabHeute(today, day, l) {
  if (S.last !== undefined && !ranToday(S.last)) {
    return `<div class="hero"><div class="t">Heute</div>
      <div class="note" style="margin:8px 0 14px">Heute noch keine Health-Daten geholt. Antippen startet den Kurzbefehl „Health Level“ – danach zurück in die App wischen, die Werte laden dann von selbst.</div>
      <a class="fetch" href="shortcuts://run-shortcut?name=${encodeURIComponent('Health Level')}">↻ Daten holen</a></div>`;
  }
  const need = LV.sleepNeed();
  const st = l && l.sleepMin ? [['Tief', l.deep, '#4338ca'], ['REM', l.rem, '#818cf8'], ['Kern', l.core, '#a5b4fc'], ['Wach', l.awake, '#f59e0b']].filter((x) => x[1] > 0) : [];
  const stTot = st.reduce((a, x) => a + x[1], 0);
  const b7 = last7bal(today); const y = bal(LV.addDays(today, -1));
  return `<div class="hero">
      <div class="t">${day === today ? 'Heute' : day ? `Stand ${fmt(day)}` : 'Heute'}</div>
      <div class="s">${esc(LV.text(l))}</div>
      <div class="ringrow">${ring(l?.recovery ?? null, 'var(--rec)', 'Erholung')}${ring(l?.sleepScore ?? null, 'var(--sleep)', 'Schlaf')}</div>
      ${reminders(today)}
    </div>
    ${l ? `<div class="kts">
      ${tile('HRV', trend(l.hrv, l.hrvAvg, true), l.hrv != null ? Math.round(l.hrv) : '–', 'ms', l.hrvAvg ? `üblich ${Math.round(l.hrvAvg)}` : 'Basis kommt noch')}
      ${tile(l.rhrNight ? 'Ruhepuls Nacht' : 'Ruhepuls', trend(l.rhr, l.rhrAvg, false), l.rhr != null ? Math.round(l.rhr) : '–', 'bpm', l.rhrAvg ? `üblich ${Math.round(l.rhrAvg)}` : 'Basis kommt noch')}
      ${tile('Schlaf', trend(l.sleepMin, need, true), l.sleepMin ? LV.hm(l.sleepMin).replace(' h', '') : '–', 'h', `Bedarf ${LV.hm(need).replace(' h', '')}`)}
      ${tile('Bilanz Ø 7 Tage', '', b7 == null ? '–' : `<span class="${balCls(b7)}">${sgn(b7)}</span>`, 'kcal', y ? `gestern ${sgn(y.bal)}` : 'gestern –', 'data-tab="verlauf" role="button"')}
    </div>` : ''}
    ${l && l.sleepParts && l.sleepParts.length ? `<div class="card"><div class="chead"><div class="sec">Schlafwert ${info('sscore')}</div><span class="note"><b>${Math.round(l.sleepScore)}</b> / 100</span></div>
      ${infoText('sscore', 'Dauer (40) im Vergleich zu deinem Schlafbedarf, Struktur (25) = Anteil Tief + REM im Vergleich zu deinem üblichen Anteil, Durchgängigkeit (20) = Aufwachphasen, Effizienz (15) = Schlaf im Verhältnis zur Zeit im Bett. Die Einschlafzeit zählt nicht (Schichtarbeit). Fehlt ein Teil, werden die anderen hochgerechnet. Die Erholung nutzt nur die Dauer.')}
      ${l.sleepParts.map((p) => `<div class="spart"><div class="sph"><span>${p.label}${p.pot ? ' <em>größtes Potenzial</em>' : ''}</span><b>${p.pts}<small>/${p.max}</small></b></div>
        <div class="spbar"><i style="width:${(p.pts / p.max) * 100}%"></i></div><div class="note">${esc(p.info)}</div></div>`).join('')}
    </div>` : ''}
    ${stTot ? `<div class="card"><div class="sec">Schlafphasen · ${LV.hm(l.sleepMin)}</div>
      ${hypno(day)}
      <div class="stages">${st.map((x) => `<i style="width:${(x[1] / stTot) * 100}%;background:${x[2]}"></i>`).join('')}</div>
      <div class="legend">${st.map((x) => `<span style="--c:${x[2]}">${x[0]} ${LV.hm(x[1]).replace(' h', '')}</span>`).join('')}</div>
      <div class="kv" style="margin-top:8px"><span>Schlafbedarf</span><span class="step"><button data-need="-15">−</button><b>${LV.hm(need)}</b><button data-need="15">+</button></span></div>
    </div>` : ''}`;
}
// Zeitleiste der Schlafphasen (wie Apple): Zeilen Wach / REM / Kern / Tief, Breite = Uhrzeit
const HY = { awake: [0, '#f59e0b'], rem: [1, '#818cf8'], core: [2, '#a5b4fc'], asleep: [2, '#a5b4fc'], deep: [3, '#4338ca'] };
function hypno(day) {
  if (!day) return '';
  if (!S.segs || !(day in S.segs)) { loadSegs(day); return '<div class="hyp load"></div>'; }
  const sg = (S.segs[day] || []).map((x) => ({ a: new Date(x[0]).getTime(), b: new Date(x[1]).getTime(), k: x[2] })).filter((x) => HY[x.k] && x.b > x.a);
  if (!sg.length) return '';
  const t0 = Math.min(...sg.map((x) => x.a)); const t1 = Math.max(...sg.map((x) => x.b)); const span = t1 - t0;
  const hhmm = (t) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  // volle Stunden als Hilfslinien
  const ticks = []; const f = new Date(t0); f.setMinutes(0, 0, 0); for (let t = f.getTime() + 3600e3; t < t1; t += 3600e3) ticks.push(t);
  return `<div class="hyp"><div class="hrows"><span>Wach</span><span>REM</span><span>Kern</span><span>Tief</span></div>
    <div class="hplot">${ticks.map((t) => `<b style="left:${((t - t0) / span) * 100}%"></b>`).join('')}
      ${sg.map((x) => `<i style="left:${((x.a - t0) / span) * 100}%;width:${Math.max(0.3, ((x.b - x.a) / span) * 100)}%;top:${HY[x.k][0] * 25}%;background:${HY[x.k][1]}"></i>`).join('')}</div></div>
    <div class="hx"><span>${hhmm(t0)}</span><span>${hhmm(t1)}</span></div>`;
}
async function loadSegs(day) {
  S.segs = S.segs || {};
  if (S.segsLoading === day) return; S.segsLoading = day;
  try { S.segs[day] = await api('level_sleep', { day }); } catch (e) { S.segs[day] = []; }
  S.segsLoading = null; render();
}

function avgOf(key, today) {
  const v = []; for (let i = 13; i >= 0; i--) { const x = LV.compute(S.m, LV.addDays(today, -i))[key]; if (x != null) v.push(x); }
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
const info = (id, text) => `<button class="i" data-a="info" data-v="${id}">i</button>${S.info === id ? '' : ''}`;
const infoText = (id, text) => (S.info === id ? `<div class="note infot">${text}</div>` : '');
function tabVerlauf(today) {
  const ra = avgOf('recovery', today); const sa = avgOf('sleepMin', today);
  return `<div class="card"><div class="chead"><div class="sec">Erholung ${info('rec')}</div><span class="note">${ra != null ? `Ø ${Math.round(ra)} %` : ''}</span></div>
      ${infoText('rec', 'Aus HRV (50 %), Ruhepuls in der Nacht (30 %) und Schlaf (20 %), jeweils verglichen mit deinem üblichen Wert der 30 Tage davor (Median – einzelne Ausreißer zählen kaum).')}${hist('recovery', 'var(--rec)', today)}</div>
    <div class="card"><div class="chead"><div class="sec">Schlafwert</div><span class="note">${(() => { const sc = avgOf('sleepScore', today); return [sc != null ? `Ø ${Math.round(sc)}` : '', sa != null ? `Ø ${LV.hm(sa)}` : ''].filter(Boolean).join(' · '); })()}</span></div>${hist('sleepScore', 'var(--sleep)', today)}</div>
    ${energyCard(today)}`;
}

function render() {
  const app = $('#app');
  if (!S.login) { app.innerHTML = '<div class="wrap"><a class="back" href="../">‹ Cockpit</a><h1>Level</h1><div class="card note">Bitte zuerst im Cockpit anmelden.</div></div>'; return; }
  const today = dayKey(0);
  const day = S.m ? LV.latestDay(S.m, today) : null;
  const l = S.m && day ? LV.compute(S.m, day) : null;
  const tabs = [['heute', 'Heute'], ['verlauf', 'Verlauf'], ['koerper', 'Körper']];
  app.innerHTML = `
    <div class="wrap">
      <a class="back" href="../">‹ Cockpit</a>
      <div class="top"><h1>Level</h1><a class="sync" aria-label="Health holen" href="shortcuts://run-shortcut?name=${encodeURIComponent('Health Level')}">↻</a></div>
      <div class="tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      ${S.error ? `<div class="err">${esc(S.error)}</div>` : ''}
      ${!S.m ? '<div class="note">Lade …</div>' : S.tab === 'verlauf' ? tabVerlauf(today) : S.tab === 'koerper' ? tabKoerper(today) : tabHeute(today, day, l)}
    </div>`;
}

function setTab(t) { S.tab = t; render(); }
async function load() {
  try {
    const [m, st, ll] = await Promise.all([api('level_load', { from: dayKey(-120), to: dayKey(0) }), api('stats', { from: dayKey(-15), to: dayKey(0) }).catch(() => []), api('level_last').catch(() => null)]);
    S.last = ll ? ll.at : undefined; S.segs = {};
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
    if (a.dataset.a === 'info') { S.info = S.info === a.dataset.v ? null : a.dataset.v; render(); return; }
    if (a.dataset.a === 'body-open') { S.bodyForm = { d: dayKey(0) }; setTab('koerper'); window.scrollTo(0, 0); setTimeout(() => document.getElementById('bf-w')?.focus(), 200); return; }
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
  const tb = ev.target.closest('[data-tab]'); if (tb) { setTab(tb.dataset.tab); window.scrollTo(0, 0); return; }
  const b = ev.target.closest('[data-need]'); if (!b) return;
  LV.setSleepNeed(Math.max(240, Math.min(720, LV.sleepNeed() + Number(b.dataset.need)))); render();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.login) load(); });
(function init() {
  try { const s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (s && s.name && s.pin) S.login = s; } catch (e) { /* egal */ }
  render(); if (S.login) load();
})();
