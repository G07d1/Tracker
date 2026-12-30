'use strict';
// Level: Berechnung von Erholung und Schlaf aus den Health-Messwerten (wird von Cockpit und Level genutzt).
// Schlüssel: sleep_min, sleep_deep_min, sleep_rem_min, sleep_core_min, sleep_awake_min, hrv_ms, rhr_bpm, rhr_night_bpm (Nacht-Ruhepuls; wird bevorzugt, sobald die Basis steht)
// Tag = der Tag, an dem du aufgewacht bist.
const LV = (() => {
  const NEED_KEY = 'lv_sleep_need';
  function sleepNeed() {
    try { const v = parseInt(localStorage.getItem(NEED_KEY), 10); return v >= 240 && v <= 720 ? v : 480; } catch (e) { return 480; }
  }
  function setSleepNeed(min) { try { localStorage.setItem(NEED_KEY, String(min)); } catch (e) { /* egal */ } }
  const clamp = (v) => Math.max(0, Math.min(100, v));

  // rows: [{day, key, value}] → { 'YYYY-MM-DD': { key: value } }
  function byDay(rows) {
    const m = {};
    for (const r of rows || []) { const d = String(r.day).slice(0, 10); (m[d] = m[d] || {})[r.key] = Number(r.value); }
    return m;
  }
  function addDays(day, n) {
    const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const median = (a) => { const s = [...a].sort((x, y) => x - y); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  // Vergleichswert: Median der 30 Tage vor `day` (Ausreißer zählen kaum); mindestens 4 Werte, sonst null
  function baseline(m, day, key) {
    const vals = [];
    for (let i = 1; i <= 30; i++) { const v = m[addDays(day, -i)]?.[key]; if (v > 0) vals.push(v); }
    return vals.length >= 4 ? { avg: median(vals), n: vals.length } : { avg: null, n: vals.length };
  }
  function compute(m, day, need = sleepNeed()) {
    const t = m[day] || {};
    const sleepMin = t.sleep_min > 0 ? t.sleep_min : null;
    const sleep = sleepMin != null ? clamp((sleepMin / need) * 100) : null;
    const hb = baseline(m, day, 'hrv_ms');
    // Ruhepuls: Nacht-Wert, wenn heute und für die Basis vorhanden; sonst Tageswert aus Health
    const nb = baseline(m, day, 'rhr_night_bpm');
    const rk = t.rhr_night_bpm > 0 && nb.avg ? 'rhr_night_bpm' : 'rhr_bpm';
    const rb = rk === 'rhr_night_bpm' ? nb : baseline(m, day, 'rhr_bpm');
    let recovery = null; let hrvS = null; let rhrS = null;
    // flache Skala (logarithmisch): −20 % → 40, −30 % → 28, +20 % → 76, +40 % → 90
    if (t.hrv_ms > 0 && hb.avg) hrvS = clamp(60 + 90 * Math.log(t.hrv_ms / hb.avg));
    if (t[rk] > 0 && rb.avg) rhrS = clamp(60 + (rb.avg - t[rk]) * 5); // 8 Schläge tiefer → 100
    if (hrvS != null && rhrS != null) recovery = 0.5 * hrvS + 0.3 * rhrS + 0.2 * (sleep ?? 60);
    else if (hrvS != null) recovery = 0.75 * hrvS + 0.25 * (sleep ?? 60);
    const baseDays = Math.min(hb.n, rb.n || hb.n);
    return { day, recovery, sleep, sleepMin, need, hrv: t.hrv_ms ?? null, rhr: t[rk] ?? null, rhrNight: rk === 'rhr_night_bpm', hrvAvg: hb.avg, rhrAvg: rb.avg, baseDays,
      deep: t.sleep_deep_min ?? null, rem: t.sleep_rem_min ?? null, core: t.sleep_core_min ?? null, awake: t.sleep_awake_min ?? null, has: Object.keys(t).length > 0 };
  }
  function text(l) {
    if (!l || !l.has) return 'Noch keine Daten – kommt mit dem Health-Kurzbefehl';
    const r = l.recovery == null ? (l.baseDays < 4 ? `Basis wird aufgebaut (${l.baseDays}/4 Tage)` : 'Erholung: keine HRV')
      : l.recovery >= 67 ? 'Gut erholt' : l.recovery >= 34 ? 'Mittel erholt' : 'Wenig erholt';
    const s = l.sleep == null ? '' : l.sleep >= 85 ? 'ausgeschlafen' : l.sleep >= 60 ? 'etwas kurz geschlafen' : 'kurz geschlafen';
    return s ? `${r}, ${l.recovery != null && l.recovery >= 67 && l.sleep < 85 ? 'aber ' : ''}${s}` : r;
  }
  // neuester Tag mit Werten bis `today`
  function latestDay(m, today) {
    return Object.keys(m).filter((d) => d <= today).sort().pop() || null;
  }
  const hm = (min) => (min == null ? '–' : `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')} h`);
  return { sleepNeed, setSleepNeed, byDay, addDays, compute, text, latestDay, hm };
})();
