'use strict';
/* Ernährungstracker – schlanke Web-App, Daten in Supabase (Funktion et_api, Name + PIN) */

const SB_URL = 'https://reithvwizkydktydpwni.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlaXRodndpemt5ZGt0eWRwd25pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MjgyNTQsImV4cCI6MjExMDAwNDI1NH0.qZb4pyBQHPK488Y7YwlhrGdfEDGOIHH_IjQKeF12T0w';
const OFF = 'https://world.openfoodfacts.org';
const OFF_SEARCH = 'https://search.openfoodfacts.org';
const DETECTOR_JS = 'vendor/barcode-detector.min.js?v=1'; // barcode-detector 2.3.1 + zxing-wasm 1.3.4, lokal (MIT)
const LS_KEY = 'et_login';

const SLOTS = [
  { id: 'breakfast', label: 'Frühstück' },
  { id: 'snack1', label: 'Snack' },
  { id: 'lunch', label: 'Mittagessen' },
  { id: 'snack2', label: 'Snack' },
  { id: 'dinner', label: 'Abendessen' },
];
const SUGAR = {
  f: { label: 'Freie Zucker', short: 'freie Zucker' },
  n: { label: 'Keine freien Zucker', short: 'keine freien Zucker' },
  g: { label: 'Grauzone', short: 'Zucker Grauzone' },
};

/* ---------- Hilfsfunktionen ---------- */

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const n0 = (v) => nf0.format(Math.round(Number(v) || 0));
const n1 = (v) => nf1.format(Number(v) || 0);
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
const nf2 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const n2 = (v) => nf2.format(Number(v) || 0);
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
// Zahl aus Eingabe (deutsches Komma erlaubt); leer/ungültig -> NaN
const parseNum = (s) => {
  const t = String(s ?? '').trim().replace(/\s/g, '').replace(',', '.');
  return t === '' ? NaN : Number(t);
};
const numOr0 = (s) => { const v = parseNum(s); return Number.isFinite(v) ? v : 0; };
const strNum = (v) => (v === null || v === undefined || v === '' ? '' : String(r1(v)).replace('.', ','));

// Kalendertag immer in lokaler Zeit (kein toISOString!)
function dayKey(offset = 0) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function kcalGoal(g) {
  return Math.round((Number(g.protein) || 0) * 4 + (Number(g.carbs) || 0) * 4 + (Number(g.fat) || 0) * 9);
}

// Stichwort-Vorschlag für die WHO-Zuckereinordnung
// WHO-Zucker-Einordnung raten (nur Vorschlag, in "Werte bearbeiten" änderbar).
// Stichwörter zählen nur als ganzes Wort, am Wortanfang oder Wortende (Orangen|saft, Milch|schokolade),
// nicht mitten im Wort – sonst wäre Sp-eis-equark oder R-eis "Eis".
function suggestSugarClass(name, ingredients) {
  const words = String(name || '').toLowerCase().split(/[^a-zäöüß]+/).filter(Boolean);
  const hit = (list, exact = []) => words.some((w) => exact.includes(w) || list.some((k) => w === k || w.startsWith(k) || w.endsWith(k)));
  const free = ['saft', 'cola', 'limo', 'schokolade', 'schoko', 'zucker', 'honig', 'sirup', 'bonbon', 'gummi', 'keks', 'kuchen', 'torte', 'speiseeis', 'eiscreme', 'vanilleeis', 'sahneeis', 'fruchteis', 'milcheis', 'softeis', 'wassereis', 'stieleis', 'nutella', 'marmelade', 'konfitüre', 'praline', 'riegel', 'energy', 'fanta', 'sprite', 'eistee', 'nektar', 'pudding', 'waffel', 'donut', 'croissant', 'ketchup'];
  const notFree = ['apfel', 'banane', 'birne', 'beere', 'orange', 'kiwi', 'mango', 'traube', 'melone', 'ananas', 'pfirsich', 'kirsche', 'pflaume', 'milch', 'joghurt', 'quark', 'skyr', 'käse', 'gemüse', 'karotte', 'tomate', 'paprika', 'gurke', 'salat', 'kartoffel', 'zwiebel', 'brokkoli', 'spinat', 'kefir', 'buttermilch', 'fleisch', 'hähnchen', 'fisch', 'lachs', 'reis', 'hafer', 'nudel', 'stärke', 'mehl'];
  const dry = ['getrocknet', 'trocken', 'smoothie', 'fruchtjoghurt'];
  const juice = ['saft', 'nektar', 'honig', 'sirup', 'smoothie'];
  // Zutatenliste (Open Food Facts) ist treffsicherer als der Name
  const ing = String(ingredients || '').toLowerCase();
  if (ing) {
    if (/zucker|sirup|honig|dextrose|glu[ck]ose|fru[ck]tose|saccharose|maltose|dicksaft|saftkonzentrat|melasse|sugar|syrup|honey/.test(ing)) return 'f';
    if (hit(juice)) return 'f'; // Saft & Co. sind laut WHO freie Zucker, auch ohne Zuckerzusatz
    if (hit(dry)) return 'g';
    return hit(notFree, ['ei', 'eier']) ? 'n' : 'g';
  }
  if (hit(dry)) return 'g';
  if (hit(free, ['eis'])) return 'f';
  if (hit(notFree, ['ei', 'eier'])) return 'n';
  return 'g';
}

// freier Zucker je 100 g: bei Rezepten mitgerechnet, sonst ganzer Zucker wenn "freie Zucker"
function freeOf(it) {
  if (it.freeSugar != null && !Number.isNaN(Number(it.freeSugar))) return Number(it.freeSugar);
  return it.sugarClass === 'f' ? Number(it.sugar) || 0 : 0;
}
// Badge: bei "freie Zucker" nur den freien Anteil zeigen (Rezepte), sonst den Zucker
function sugarBadge(cls, grams, free) {
  if (cls === 'f' && free != null) grams = free;
  if (!(grams > 0.05)) return '';
  const c = SUGAR[cls] ? cls : 'g';
  return `<span class="badge ${c}">${SUGAR[c].short} · ${n1(grams)} g</span>`;
}

// Nährwerte für eine Menge aus Werten je 100 g
function scale(per100, grams) {
  const f = grams / 100;
  return {
    kcal: r1(per100.kcal * f),
    protein: r1(per100.protein * f),
    carbs: r1(per100.carbs * f),
    fat: r1(per100.fat * f),
    sugar: r1(per100.sugar * f),
    fiber: r1((Number(per100.fiber) || 0) * f),
    satFat: r2((Number(per100.satFat) || 0) * f),
    salt: r2((Number(per100.salt) || 0) * f),
    freeSugar: r1(freeOf(per100) * f),
  };
}

function recipeTotals(rec) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, sugar: 0, fiber: 0, satFat: 0, salt: 0, freeSugar: 0, raw: 0 };
  let cls = 'n';
  for (const i of rec.ingredients || []) {
    const g = Number(i.grams) || 0;
    const s = scale(i, g);
    for (const k of ['kcal', 'protein', 'carbs', 'fat', 'sugar', 'fiber', 'satFat', 'salt', 'freeSugar']) t[k] += s[k];
    t.raw += g;
    if (s.sugar > 0.05) {
      if (i.sugarClass === 'f') cls = 'f';
      else if (i.sugarClass === 'g' && cls !== 'f') cls = 'g';
    }
  }
  const cw = Number(rec.cookedWeight) || 0;
  const per100 = {};
  for (const k of ['kcal', 'protein', 'carbs', 'fat', 'sugar', 'fiber', 'satFat', 'salt', 'freeSugar']) per100[k] = cw > 0 ? (t[k] / cw) * 100 : 0;
  return { totals: t, per100, sugarClass: cls };
}

/* ---------- Zustand ---------- */

const S = {
  login: null, // { name, pin }
  tab: 'tracker',
  sel: null, // Auswahl für „Als Rezept speichern“: { day, slot, ids: [] }
  dayOffset: 0,
  stats: false, // Ansicht "Schnitt"
  statsData: null, // { n, from, to, rows } oder null
  today: dayKey(0),
  goals: { protein: 130, carbs: 250, fat: 70 },
  entries: [],
  water: {},
  waterSizes: { glass: 250, bottle: 500 },
  lastGrams: {}, // zuletzt gegessene Menge je Lebensmittel (Name klein geschrieben)
  recent: [],
  recipes: [],
  loading: false,
  error: '',
};
let sheets = []; // Stapel offener Bottom-Sheets

/* ---------- Server ---------- */

async function api(action, data = {}, login = S.login) {
  let res;
  try {
    res = await fetch(`${SB_URL}/rest/v1/rpc/et_api`, {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_name: login?.name || '', p_pin: login?.pin || '', p_action: action, p_data: data }),
    });
  } catch (e) {
    throw new Error('Keine Verbindung zum Server. Bist du online?');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || `Serverfehler (${res.status})`);
  return body;
}

function showError(msg) {
  S.error = msg;
  renderError();
}
function renderError() {
  let box = $('#errbox');
  if (!S.error) { if (box) box.remove(); return; }
  if (!box) {
    box = document.createElement('div');
    box.id = 'errbox';
    box.className = 'errbox';
    document.body.appendChild(box);
  }
  box.innerHTML = `${esc(S.error)}<button aria-label="Schließen" data-a="err-close">×</button>`;
}

let toastTimer;
let toastUndo = null;
// Kurze Meldung unten; optional mit "Rückgängig"-Knopf (undo = Funktion)
function toast(msg, undo = null, ms = 1800) {
  const t = $('#toast');
  toastUndo = undo;
  t.innerHTML = esc(msg) + (undo ? ' · <button data-a="toast-undo">Rückgängig</button>' : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; toastUndo = null; }, ms);
}

// Fehler sichtbar machen statt verschlucken
async function guarded(fn) {
  try {
    return await fn();
  } catch (e) {
    showError(e.message || String(e));
    return undefined;
  }
}

async function loadAll() {
  S.today = dayKey(0);
  const d = await api('load', { from: dayKey(-1), to: dayKey(1) });
  S.goals = d.goals || S.goals;
  S.entries = d.entries || [];
  S.water = d.water || {};
  S.waterSizes = d.waterSizes || S.waterSizes;
  S.lastGrams = d.lastGrams || {};
  S.recent = d.recent || [];
  S.recipes = d.recipes || [];
}

// Wasser sofort anzeigen, kurz gesammelt speichern (schnelles Mehrfachtippen überschreibt sich so nicht)
const waterTimers = {};
function changeWater(day, delta) {
  S.water[day] = Math.max(0, (Number(S.water[day]) || 0) + delta);
  render();
  clearTimeout(waterTimers[day]);
  waterTimers[day] = setTimeout(async () => {
    const ok = await guarded(() => api('water_set', { day, ml: S.water[day] }));
    if (!ok) { await guarded(loadAll); render(); } // Stand vom Server holen
  }, 600);
}

/* ---------- Icons ---------- */

const ICON = {
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  day: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11h18M12 3v18"/><circle cx="12" cy="12" r="9"/></svg>',
  pot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 10h20M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2"/></svg>',
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M8 8v8M11 8v8M14 8v8M17 8v8"/></svg>',
};

/* ---------- Hauptansicht ---------- */

function render() {
  const app = $('#app');
  if (!S.login) { renderLogin(); return; }
  const body = S.tab === 'tracker' ? trackerView() : recipesView();
  app.innerHTML = `
    <div class="wrap">
      <div class="top">
        <div><a class="home-link" href="../">‹ Cockpit</a><h1>${S.tab === 'tracker' ? 'Yazino' : 'Rezepte'}</h1></div>
        ${S.tab === 'tracker' ? `<button class="icon-btn" data-a="goals" aria-label="Einstellungen">${ICON.gear}</button>` : `<button class="icon-btn" data-a="recipe-new" aria-label="Neues Rezept" style="font-size:24px;font-weight:500">+</button>`}
      </div>
      ${S.loading ? '<div class="hint"><span class="spin"></span>Lade …</div>' : body}
    </div>
    <nav class="tabbar">
      <button class="${S.tab === 'tracker' ? 'on' : ''}" data-a="tab" data-v="tracker">${ICON.day}Tracker</button>
      <button class="${S.tab === 'rezepte' ? 'on' : ''}" data-a="tab" data-v="rezepte">${ICON.pot}Rezepte</button>
    </nav>`;
}

function dayEntries(day) { return S.entries.filter((e) => e.day === day); }

// Tagesgrenzen: Ballaststoffe mind. 30 g (DGE), Salz max. 6 g (DGE);
// freie Zucker (WHO) und gesättigte Fette (DGE) je max. 10 % des kcal-Ziels
const LIMITS = { fiber: 30, salt: 6 };
function limit(label, v, max, atLeast) {
  const ok = atLeast ? v >= max : v <= max;
  return `<div class="lim ${ok ? 'ok' : 'bad'}"><span>${label}</span><b>${n1(v)}</b> / ${n0(max)} g</div>`;
}

function entryFree(e) {
  if (e.free_sugar != null) return Number(e.free_sugar) || 0;
  return e.sugar_class === 'f' ? Number(e.sugar) || 0 : 0;
}

// Reiter je Mahlzeit: heute nach Uhrzeit, sonst erste Mahlzeit mit Einträgen (Frühstück, wenn leer)
const SLOT_SHORT = { breakfast: 'Frühstück', snack1: 'Snack', lunch: 'Mittag', snack2: 'Snack', dinner: 'Abend' };
function slotByTime() { const h = new Date().getHours(); return h < 10 ? 'breakfast' : h < 12 ? 'snack1' : h < 14 ? 'lunch' : h < 17 ? 'snack2' : 'dinner'; }
function curSlot(day, list) {
  if (S.slotSel && S.slotSel.day === day) return S.slotSel.slot;
  if (day === dayKey(0)) return slotByTime();
  return (SLOTS.find((s) => list.some((e) => e.slot === s.id)) || SLOTS[0]).id;
}
const SUM_KEY = 'et_sum_open';
function getSumOpen() { try { return localStorage.getItem(SUM_KEY) === '1'; } catch (e) { return false; } }

// zugeklappte Mahlzeiten: pro Gerät, nur für den jeweiligen Tag
const COLLAPSE_KEY = 'et_collapsed';
function getCollapsed(day) {
  try { const c = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '{}'); return c.day === day && Array.isArray(c.slots) ? c.slots : []; } catch (e) { return []; }
}
function toggleCollapsed(day, slot) {
  const cur = getCollapsed(day);
  const slots = cur.includes(slot) ? cur.filter((x) => x !== slot) : [...cur, slot];
  try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify({ day, slots })); } catch (e) { /* egal */ }
}

/* ----- Schnitt über die letzten n Tage (bis gestern, Tage ohne Eintrag zählen nicht) ----- */
const STATS_KEY = 'et_stats_days';
function getStatsDays() {
  try { const n = parseInt(localStorage.getItem(STATS_KEY), 10); return n >= 1 && n <= 365 ? n : 7; } catch (e) { return 7; }
}
function dayTabs() {
  return `<div class="days four">
    ${[-1, 0, 1].map((o) => `<button class="${!S.stats && S.dayOffset === o ? 'on' : ''}" data-a="day" data-v="${o}">${['Gestern', 'Heute', 'Morgen'][o + 1]}</button>`).join('')}
    <button class="${S.stats ? 'on' : ''}" data-a="stats">Schnitt</button>
  </div>`;
}
function statsView() {
  return `${dayTabs()}
    <div class="card">
      <label class="stats-n">Schnitt der letzten <input class="input" id="stats-n" inputmode="numeric" pattern="[0-9]*" value="${getStatsDays()}" maxlength="3"> Tage</label>
      <div id="stats-body">${statsBody()}</div>
    </div>`;
}
let statsTimer;
async function loadStats(n) {
  const to = dayKey(-1);
  const from = dayKey(-n);
  S.statsData = { n, from, to, rows: undefined };
  const body = $('#stats-body');
  if (body) body.innerHTML = statsBody();
  const rows = await guarded(() => api('stats', { from, to }));
  if (!S.statsData || S.statsData.n !== n) return; // inzwischen andere Zahl
  S.statsData.rows = rows === undefined ? null : (rows || []); // null = Fehler
  const b2 = $('#stats-body');
  if (b2) b2.innerHTML = statsBody();
}
const tage = (c) => (c === 1 ? '1 Tag' : `${c} Tagen`);
function statsBody() {
  const st = S.statsData;
  if (!st || st.rows === undefined) return '<div class="hint"><span class="spin"></span>Lade …</div>';
  if (st.rows === null) return '<div class="hint">Konnte nicht geladen werden. Tipp oben auf „Schnitt“, um es nochmal zu versuchen.</div>';
  const rows = st.rows;
  const k = rows.length;
  const fmt = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
  if (!k) return `<div class="hint">Keine Einträge zwischen ${fmt(st.from)} und ${fmt(st.to)}.</div>`;
  const avg = (key) => rows.reduce((a, r) => a + (Number(r[key]) || 0), 0) / k;
  const goal = kcalGoal(S.goals);
  const kc = avg('kcal');
  const inGoal = rows.filter((r) => Math.abs(Number(r.kcal) - goal) <= goal * 0.1).length;
  const pct = (v, g) => Math.min(100, g > 0 ? (v / g) * 100 : 0);
  const macro = (key, label, color) => `
    <div class="macro">
      <div class="lbl">Ø ${label}</div>
      <div class="val">${n0(avg(key))} <span>/ ${n0(S.goals[key])} g</span></div>
      <div class="mbar"><i style="width:${pct(avg(key), S.goals[key])}%;background:${color}"></i></div>
    </div>`;
  const satMax = (goal * 0.1) / 9; const sugMax = (goal * 0.1) / 4;
  const count = (key, max, atLeast) => rows.filter((r) => (atLeast ? Number(r[key]) >= max : Number(r[key]) > max)).length;
  const lim = (label, key, max, atLeast) => {
    const v = avg(key); const ok = atLeast ? v >= max : v <= max; const c = count(key, max, atLeast);
    return `<div class="lim ${ok ? 'ok' : 'bad'}"><span>Ø ${label}</span><b>${n1(v)}</b> / ${n0(max)} g<small>an ${tage(c)} ${atLeast ? 'erreicht' : 'drüber'}</small></div>`;
  };
  return `
    <div class="hint" style="padding-top:2px">Ø aus ${k} von ${tage(st.n)} · ${fmt(st.from)}–${fmt(st.to)}</div>
    <div class="left">${n0(kc)} <small>kcal Ø pro Tag</small></div>
    <div class="eaten">Ziel ${n0(goal)} kcal · an ${inGoal} von ${tage(k)} im Ziel (±10 %)</div>
    <div class="kbar ${kc > goal * 1.1 ? 'over' : ''}"><i style="width:${pct(kc, goal)}%"></i></div>
    <div class="macros">
      ${macro('fat', 'Fett', 'var(--fat)')}
      ${macro('carbs', 'Kohlenh.', 'var(--carbs)')}
      ${macro('protein', 'Eiweiß', 'var(--protein)')}
    </div>
    <div class="limits">
      ${lim('Ges. Fett', 'satFat', satMax, false)}
      ${lim('Freie Zucker', 'freeSugar', sugMax, false)}
      ${lim('Ballaststoffe', 'fiber', LIMITS.fiber, true)}
      ${lim('Salz', 'salt', LIMITS.salt, false)}
    </div>
    ${statsChart(st, goal, satMax, sugMax)}`;
}

/* ----- Diagramm zum Schnitt: Säule pro Tag, ab 30 Tagen pro Woche ----- */
const STATS_METRIC_KEY = 'et_stats_metric';
const STATS_METRICS = [
  ['kcal', 'kcal', 'kcal'], ['protein', 'Eiweiß', 'g'], ['fat', 'Fett', 'g'], ['carbs', 'KH', 'g'],
  ['satFat', 'Ges. Fett', 'g'], ['freeSugar', 'Freie Zucker', 'g'], ['fiber', 'Ballaststoffe', 'g'], ['salt', 'Salz', 'g'],
];
function getStatsMetric() {
  try { const m = localStorage.getItem(STATS_METRIC_KEY); return STATS_METRICS.some((x) => x[0] === m) ? m : 'kcal'; } catch (e) { return 'kcal'; }
}
// Tage von..bis als Liste (YYYY-MM-DD), mittags gerechnet wegen Zeitumstellung
function dayRange(from, to) {
  const out = []; const d = new Date(`${from}T12:00:00`); const end = new Date(`${to}T12:00:00`);
  while (d <= end) { out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); d.setDate(d.getDate() + 1); }
  return out;
}
function statsSeries(st, key) {
  const byDay = new Map(st.rows.map((r) => [String(r.day).slice(0, 10), Number(r[key]) || 0]));
  const days = dayRange(st.from, st.to);
  const fmt = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
  if (st.n <= 30) return { weekly: false, bars: days.map((d) => ({ label: fmt(d), v: byDay.has(d) ? byDay.get(d) : null })) };
  // pro Woche (Mo–So): Schnitt der Tage mit Einträgen
  const bars = []; let cur = null;
  for (const d of days) {
    const wd = (new Date(`${d}T12:00:00`).getDay() + 6) % 7; // 0 = Montag
    if (!cur || wd === 0) { cur = { start: d, end: d, sum: 0, k: 0 }; bars.push(cur); }
    cur.end = d;
    if (byDay.has(d)) { cur.sum += byDay.get(d); cur.k += 1; }
  }
  return { weekly: true, bars: bars.map((w) => ({ label: `${fmt(w.start)}–${fmt(w.end)}`, v: w.k ? w.sum / w.k : null, k: w.k })) };
}
function statsChart(st, goal, satMax, sugMax) {
  const key = getStatsMetric();
  const [, label, unit] = STATS_METRICS.find((x) => x[0] === key);
  const target = { kcal: goal, protein: S.goals.protein, fat: S.goals.fat, carbs: S.goals.carbs, satFat: satMax, freeSugar: sugMax, fiber: LIMITS.fiber, salt: LIMITS.salt }[key];
  const band = ['kcal', 'protein', 'fat', 'carbs'].includes(key); // Ziel ±10 %
  const atLeast = key === 'fiber';
  const { weekly, bars } = statsSeries(st, key);
  const cls = (v) => {
    if (band) return Math.abs(v - target) <= target * 0.1 ? 'ok' : v > target ? 'bad' : 'low';
    return (atLeast ? v >= target : v <= target) ? 'ok' : 'bad';
  };
  const W = 320; const H = 150; const top = 8; const bottom = 4;
  const max = Math.max(target * (band ? 1.25 : 1.4), ...bars.map((b) => b.v || 0)) || 1;
  const y = (v) => top + (H - top - bottom) * (1 - v / max);
  const n = bars.length; const slot = W / n; const bw = Math.max(1, slot * 0.7);
  const fmtV = (v) => (unit === 'kcal' || v >= 100 ? n0(v) : n1(v));
  S.statsBars = bars.map((b) => `${b.label}${weekly ? ' (Ø Woche)' : ''} · ${b.v == null ? 'kein Eintrag' : `${fmtV(b.v)} ${unit}${weekly && b.k ? ` · ${b.k} Tage` : ''}`}`);
  const rects = bars.map((b, i) => {
    const x = i * slot + (slot - bw) / 2;
    const vis = b.v == null ? '' : `<rect class="bar ${cls(b.v)}" x="${x.toFixed(1)}" y="${y(b.v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(0) - y(b.v)).toFixed(1)}" rx="${Math.min(3, bw / 3).toFixed(1)}"/>`;
    return `${vis}<rect class="hit" data-a="stats-bar" data-i="${i}" x="${(i * slot).toFixed(1)}" y="0" width="${slot.toFixed(1)}" height="${H}"/>`;
  }).join('');
  const bandRect = band ? `<rect class="band" x="0" y="${y(target * 1.1).toFixed(1)}" width="${W}" height="${(y(target * 0.9) - y(target * 1.1)).toFixed(1)}"/>` : '';
  return `
    <div class="chart-wrap">
      <div class="chips">${STATS_METRICS.map(([k, l]) => `<button class="${k === key ? 'on' : ''}" data-a="stats-metric" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="hint" id="stats-tip" style="padding:0 0 6px">${weekly ? 'Pro Woche (Ø der Tage mit Einträgen)' : 'Pro Tag'} · Linie = ${band ? 'Ziel (Band ±10 %)' : atLeast ? 'Mindestmenge' : 'Grenze'} ${fmtV(target)} ${unit} · Säule antippen</div>
      <svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(label)} ${weekly ? 'pro Woche' : 'pro Tag'}">
        ${bandRect}${rects}
        <line class="goal" x1="0" x2="${W}" y1="${y(target).toFixed(1)}" y2="${y(target).toFixed(1)}"/>
      </svg>
      <div class="chart-x"><span>${bars[0].label.split('–')[0]}</span><span>${bars[n - 1].label.split('–').pop()}</span></div>
    </div>`;
}

function trackerView() {
  if (S.stats) return statsView();
  const day = dayKey(S.dayOffset);
  const list = dayEntries(day);
  const sum = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sat_fat: 0, salt: 0 };
  for (const e of list) for (const k in sum) sum[k] += Number(e[k]) || 0;
  const freeSugar = list.reduce((a, e) => a + entryFree(e), 0);
  const goal = kcalGoal(S.goals);
  const left = goal - sum.kcal;
  const over = left < 0;
  const pct = (v, g) => Math.min(100, g > 0 ? (v / g) * 100 : 0);
  const macro = (key, label, color) => `
    <div class="macro">
      <div class="lbl">${label}</div>
      <div class="val">${n0(sum[key])} <span>/ ${n0(S.goals[key])} g</span></div>
      <div class="mbar"><i style="width:${pct(sum[key], S.goals[key])}%;background:${color}"></i></div>
    </div>`;
  const ml = (Number(S.water[day]) || 0) + list.filter((e) => e.is_water).reduce((a, e) => a + (Number(e.grams) || 0), 0);

  const cur = curSlot(day, list);
  const slotTabs = `<div class="slot-tabs">${SLOTS.map((s) => {
    const kc = list.filter((e) => e.slot === s.id).reduce((a, e) => a + (Number(e.kcal) || 0), 0);
    return `<button class="${s.id === cur ? 'on' : ''}" data-a="slot-tab" data-v="${s.id}">${SLOT_SHORT[s.id]}<small>${kc ? n0(kc) : '–'}</small></button>`; }).join('')}</div>`;
  const slots = SLOTS.filter((s) => s.id === cur).map((s) => {
    const es = list.filter((e) => e.slot === s.id);
    const tot = (k) => es.reduce((a, e) => a + (Number(e[k]) || 0), 0);
    const selMode = S.sel && S.sel.day === day && S.sel.slot === s.id;
    return `
      <div class="card slot-card">
        <div class="slot-head"><h2>${s.label}</h2><span>${es.length ? `${n0(tot('kcal'))} kcal` : ''}</span></div>
        ${selMode ? `<div class="selbar top"><button class="add-btn" data-a="sel-cancel">Abbrechen</button>
            <button class="add-btn primary" data-a="sel-recipe" ${S.sel.ids.length ? '' : 'disabled'}>Als Rezept speichern (${S.sel.ids.length})</button></div>`
          : `<div class="selbar top"><button class="add-btn" data-a="add" data-slot="${s.id}">+ Hinzufügen</button>
            ${es.length >= 2 ? `<button class="add-btn narrow" data-a="sel-start" data-slot="${s.id}">Auswählen</button>` : ''}</div>`}
        ${es.map((e) => {
          const on = selMode && S.sel.ids.includes(e.id);
          return `
          <div class="entry ${on ? 'picked' : ''}" data-a="${selMode ? 'entry-sel' : 'entry-edit'}" data-id="${e.id}">
            <div class="main">
              <div class="name">${esc(e.name)}</div>
              <div class="sub">${n0(e.grams)} ${e.is_water ? 'ml' : 'g'} ${sugarBadge(e.sugar_class, Number(e.sugar), entryFree(e))}</div>
            </div>
            <div class="kc">${n0(e.kcal)} kcal</div>
            ${selMode ? `<span class="selbox ${on ? 'on' : ''}">✓</span>` : `<button class="del" data-a="entry-del" data-id="${e.id}" aria-label="Löschen">×</button>`}
          </div>`; }).join('')}
        ${es.length ? `<div class="slot-macros">F ${n0(tot('fat'))} · K ${n0(tot('carbs'))} · E ${n0(tot('protein'))} g</div>` : '<div class="hint" style="padding:10px 0 2px">Noch nichts eingetragen.</div>'}
      </div>`;
  }).join('');
  const sumOpen = getSumOpen();
  const lims = [['Ges. Fett', sum.sat_fat, (goal * 0.1) / 9, false], ['Freie Zucker', freeSugar, (goal * 0.1) / 4, false], ['Ballaststoffe', sum.fiber, LIMITS.fiber, true], ['Salz', sum.salt, LIMITS.salt, false]];
  const limShort = lims.map(([l, v, m, al]) => { const ok = al ? v >= m : v <= m; return `<span class="${ok ? 'ok' : 'bad'}">${l} ${ok ? '✓' : `${n0(v)}/${n0(m)}`}</span>`; }).join(' · ');

  return `
    ${dayTabs()}
    <div class="card">
      <div class="left ${over ? 'over' : ''}">${n0(Math.abs(left))} <small>kcal ${over ? 'über' : 'übrig'}</small></div>
      <div class="eaten">${n0(sum.kcal)} von ${n0(goal)} kcal gegessen</div>
      <div class="kbar ${over ? 'over' : ''}"><i style="width:${pct(sum.kcal, goal)}%"></i></div>
      <div class="macros">
        ${macro('fat', 'Fett', 'var(--fat)')}
        ${macro('carbs', 'Kohlenhydrate', 'var(--carbs)')}
        ${macro('protein', 'Eiweiß', 'var(--protein)')}
      </div>
      ${sumOpen ? `<div class="limits tap" data-a="sum-toggle">${lims.map((x) => limit(...x)).join('')}</div>
        <button class="sum-more" data-a="sum-toggle">weniger ▴</button>`
        : `<button class="lim-line" data-a="sum-toggle"><span>${limShort}</span><i>▾</i></button>`}
    </div>
    <div class="card water slim">
      <div class="t">💧 ${n1(ml / 1000)} l</div>
      <div class="stepper">
        <button data-a="water" data-v="${S.waterSizes.glass}">+ Glas</button>
        <button data-a="water" data-v="${S.waterSizes.bottle}">+ Flasche</button>
      </div>
    </div>
    ${slotTabs}
    ${slots}`;
}

// Rezept-Kategorien: Hauptkategorie -> Unterkategorien (id "haupt-unter")
const REC_CATS = [
  ['kochen', 'Kochen', [['warm', 'warm'], ['kalt', 'kalt'], ['thermomix', 'Thermomix']]],
  ['backen', 'Backen', [['kuchen', 'Kuchen'], ['plaetzchen', 'Plätzchen']]],
  ['salat', 'Salat', []],
  ['drinks', 'Drinks', [['shakes', 'Shakes']]],
];
const REC_FILTER_KEY = 'et_rec_filter';
function catLabel(id) {
  const [m, u] = String(id || '').split('-');
  const main = REC_CATS.find((c) => c[0] === m);
  const sub = main && main[2].find((x) => x[0] === u);
  if (main && !main[2].length) return main[1];
  return main && sub ? `${main[1]} · ${sub[1]}` : '';
}
function getRecFilter() {
  try { const f = JSON.parse(localStorage.getItem(REC_FILTER_KEY) || '{}'); return { main: f.main || '', sub: f.sub || '' }; } catch (e) { return { main: '', sub: '' }; }
}
function setRecFilter(f) {
  try { localStorage.setItem(REC_FILTER_KEY, JSON.stringify(f)); } catch (e) { /* egal */ }
}

function recipesView() {
  if (!S.recipes.length) {
    return `<div class="empty">Noch keine Rezepte.<br><br><button class="btn" data-a="recipe-new" style="max-width:260px;margin:0 auto">Rezept anlegen</button></div>`;
  }
  const f = getRecFilter();
  const main = REC_CATS.find((c) => c[0] === f.main);
  const chip = (a, v, label, on) => `<button class="${on ? 'on' : ''}" data-a="${a}" data-v="${v}">${label}</button>`;
  return `
    <input class="input rec-q" id="rec-q" type="search" placeholder="Rezept suchen …" value="${esc(S.recQ || '')}" autocomplete="off">
    <div class="chips">${chip('rec-main', '', 'Alle', !main)}${REC_CATS.map((c) => chip('rec-main', c[0], c[1], main && main[0] === c[0])).join('')}</div>
    ${main && main[2].length ? `<div class="chips sub">${chip('rec-sub', '', 'Alle', !f.sub)}${main[2].map((x) => chip('rec-sub', x[0], x[1], f.sub === x[0])).join('')}</div>` : ''}
    <div id="rec-list">${recipeList()}</div>`;
}

// wie et_norm in der Datenbank: ä/ae -> a, ö/oe -> o, ü/ue -> u, ß -> ss, ohne Leer-/Satzzeichen
function normSearch(t) {
  return String(t || '').toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
    .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u').replace(/[^a-z0-9]/g, '');
}

function recipeList() {
  const f = getRecFilter();
  const q = (S.recQ || '').trim().toLowerCase();
  const list = S.recipes.filter((r) => {
    const [m, u] = String(r.category || '').split('-');
    if (f.main && m !== f.main) return false;
    if (f.main && f.sub && u !== f.sub) return false;
    return !q || normSearch(r.name).includes(normSearch(q));
  });
  if (!list.length) return '<div class="hint" style="text-align:center;padding:24px 0">Keine Rezepte gefunden.</div>';
  return list.map((r) => {
    const { per100 } = recipeTotals(r);
    const cw = Number(r.cookedWeight) || 0;
    const rest = Math.max(0, cw - (Number(r.consumedG) || 0));
    const cat = catLabel(r.category);
    return `
      <button class="card recipe" data-a="recipe-open" data-id="${r.id}">
        <div class="rn">${esc(r.name)}</div>
        <div class="rk">${cat ? `${cat} · ` : ''}${n0(per100.kcal)} kcal · ${n1(per100.protein)} g Eiweiß pro 100 g</div>
        <div class="rest"><span>Rest</span><span>${n0(rest)} g von ${n0(cw)} g</span></div>
        <div class="rbar"><i style="width:${cw > 0 ? (rest / cw) * 100 : 0}%"></i></div>
      </button>`;
  }).join('');
}

document.addEventListener('input', (ev) => {
  if (ev.target.id === 'stats-n') {
    const n = parseInt(ev.target.value, 10);
    clearTimeout(statsTimer);
    if (!(n >= 1)) return; // leer oder 0: warten, bis eine gültige Zahl dasteht
    if (n > 365) ev.target.value = '365';
    const v = parseInt(ev.target.value, 10);
    try { localStorage.setItem(STATS_KEY, String(v)); } catch (e) { /* egal */ }
    statsTimer = setTimeout(() => loadStats(v), 500);
    return;
  }
  if (ev.target.id !== 'rec-q') return;
  S.recQ = ev.target.value;
  const l = $('#rec-list');
  if (l) l.innerHTML = recipeList();
});

/* ---------- Login ---------- */

function renderLogin() {
  $('#app').innerHTML = `
    <div class="login">
      <h1>Yazino</h1>
      <p>Melde dich mit deinem Namen und deiner PIN an. Beim ersten Mal legst du hier deine PIN fest (4–8 Ziffern).</p>
      <form id="login-form">
        <div class="field"><label for="ln">Name</label><input class="input" id="ln" autocomplete="username" autocapitalize="words" required></div>
        <div class="field"><label for="lp">PIN</label><input class="input" id="lp" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="current-password" required></div>
        <button class="btn" type="submit">Anmelden</button>
      </form>
    </div>`;
  $('#login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const login = { name: $('#ln').value.trim(), pin: $('#lp').value.trim() };
    const btn = ev.target.querySelector('button');
    btn.disabled = true;
    const ok = await guarded(async () => {
      const r = await api('login', {}, login);
      login.name = r.name;
      return true;
    });
    btn.disabled = false;
    if (!ok) return;
    S.login = login;
    try { localStorage.setItem(LS_KEY, JSON.stringify(login)); } catch (e) { /* privat-modus */ }
    S.error = '';
    renderError();
    await start();
  });
}

async function start() {
  S.loading = true;
  render();
  try {
    await loadAll();
  } catch (e) {
    if (/PIN falsch/.test(e.message)) {
      // gespeicherte Anmeldung passt nicht mehr (z. B. PIN geändert)
      try { localStorage.removeItem(LS_KEY); } catch (x) { /* egal */ }
      S.login = null;
    }
    showError(e.message || String(e));
  }
  S.loading = false;
  render();
  openAddFromHash();
}

// Von der Startseite: „+ Essen“ öffnet direkt die Suche (Mahlzeit nach Uhrzeit)
function openAddFromHash() {
  if (location.hash !== '#add' || !S.login) return;
  history.replaceState(null, '', location.pathname + location.search);
  const h = new Date().getHours();
  const slot = h < 10 ? 'breakfast' : h < 12 ? 'snack1' : h < 14 ? 'lunch' : h < 17 ? 'snack2' : 'dinner';
  S.tab = 'tracker'; S.stats = false; S.dayOffset = 0; render();
  openSheet({ type: 'pick', mode: 'entry', slot, day: dayKey(0), q: '', local: [], off: [], offState: 'idle' });
}
window.addEventListener('hashchange', openAddFromHash);

/* ---------- Bottom Sheets ---------- */

function openSheet(sh) { sheets.push(sh); renderSheet(); }
function closeSheet() {
  const top = sheets.pop();
  if (top && top.type === 'scan') stopScanner();
  renderSheet();
}
function closeAllSheets() {
  stopScanner();
  sheets = [];
  renderSheet();
}
function topSheet() { return sheets[sheets.length - 1]; }

// Bildschirm anlassen (beim Kochen nach Rezept): Wake Lock, solange das Rezeptfenster offen ist
const WL = { on: false, lock: null };
async function wakeOn() {
  try { WL.lock = await navigator.wakeLock.request('screen'); WL.on = true; } catch (e) { WL.on = false; toast('Bildschirm anlassen geht hier leider nicht'); }
}
function wakeOff() { WL.on = false; if (WL.lock) WL.lock.release().catch(() => {}); WL.lock = null; }
document.addEventListener('visibilitychange', () => { if (WL.on && document.visibilityState === 'visible' && (!WL.lock || WL.lock.released)) wakeOn(); });

let lastSheet = null;
function renderSheet() {
  if (WL.on && !sheets.some((x) => x.type === 'recipe')) wakeOff();
  const root = $('#sheet-root');
  const sh = topSheet();
  if (!sh) { root.innerHTML = ''; document.body.style.overflow = ''; return; }
  document.body.style.overflow = 'hidden';
  // gleiches Fenster neu aufgebaut (z. B. Zutat verschoben): Scrollposition behalten, ohne neue Einblend-Animation
  const oldBody = root.querySelector('.sheet-body');
  const same = oldBody && lastSheet === sh;
  const keepScroll = same ? oldBody.scrollTop : 0;
  lastSheet = sh;
  const view = SHEETS[sh.type](sh);
  const canBack = sheets.length > 1;
  root.innerHTML = `
    <div class="sheet-bg" data-a="sheet-bg"></div>
    <div class="sheet sheet-${sh.type}" role="dialog" aria-modal="true">
      <div class="sheet-head">
        ${canBack ? '<button class="back" data-a="sheet-back">‹ Zurück</button>' : `<h3>${esc(view.title)}</h3>`}
        ${canBack ? `<h3>${esc(view.title)}</h3>` : ''}
        <button class="x" data-a="sheet-close" aria-label="Schließen">×</button>
      </div>
      <div class="sheet-body">${view.html}</div>
    </div>`;
  if (same) {
    root.querySelector('.sheet').style.animation = 'none';
    root.querySelector('.sheet-bg').style.animation = 'none';
    root.querySelector('.sheet-body').scrollTop = keepScroll;
  }
  if (view.after) view.after(sh);
  fitSheet();
}

// iOS: Tastatur verdeckt das Unterfenster -> Fenster auf den sichtbaren Bereich über der Tastatur verkleinern
function fitSheet() {
  const el = document.querySelector('#sheet-root .sheet');
  const vv = window.visualViewport;
  if (!el || !vv) return;
  const a = document.activeElement;
  const typing = a && a.matches && a.matches('input, textarea, select') && el.contains(a);
  // Tastatur offen = sichtbarer Bereich deutlich kleiner als das Fenster; nur dann anpassen
  const kb = typing ? Math.max(0, window.innerHeight - vv.height) : 0;
  if (kb < 80) { el.style.top = ''; el.style.bottom = ''; el.style.maxHeight = ''; if (el.classList.contains('sheet-pick')) el.style.height = ''; return; }
  // Unterkante des Fensters = Unterkante des sichtbaren Bereichs (von oben gerechnet, unabhängig davon, ob iOS das Layout verkleinert)
  const h = Math.round(vv.height - 8);
  el.style.maxHeight = `${h}px`;
  if (el.classList.contains('sheet-pick')) el.style.height = `${h}px`;
  el.style.bottom = 'auto';
  el.style.top = `${Math.round(vv.offsetTop + vv.height - el.offsetHeight)}px`;
}
// nach dem Fokus ändert iOS den sichtbaren Bereich noch eine Weile (Tastatur, Vorschlagsleiste): kurz mitlaufen
function followViewport(ms = 900) {
  const end = performance.now() + ms;
  const step = () => { fitSheet(); if (performance.now() < end) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function revealFocused() {
  const a = document.activeElement;
  const body = document.querySelector('#sheet-root .sheet-body');
  if (!a || !body || !body.contains(a) || !a.matches('input, textarea, select')) return;
  const b = body.getBoundingClientRect();
  const r = a.getBoundingClientRect();
  if (r.top < b.top + 8 || r.bottom > b.bottom - 8) body.scrollTop += r.top - b.top - Math.max(8, (b.height - r.height) / 3);
}
if (window.visualViewport) {
  const onVV = () => { fitSheet(); revealFocused(); };
  window.visualViewport.addEventListener('resize', onVV);
  window.visualViewport.addEventListener('scroll', onVV);
}
document.addEventListener('focusin', () => { followViewport(); setTimeout(revealFocused, 350); });
// Tastatur zu: iOS meldet das Ende der Animation nicht immer – mehrmals nachprüfen
document.addEventListener('focusout', () => followViewport());

const SHEETS = {};

/* ----- Design (Auto / Hell / Dunkel), pro Gerät gespeichert ----- */
const THEME_KEY = 'et_theme';
const THEMES = [['auto', 'Auto'], ['light', 'Hell'], ['dark', 'Dunkel']];
function getTheme() {
  try { const t = localStorage.getItem(THEME_KEY); return t === 'light' || t === 'dark' ? t : 'auto'; } catch (e) { return 'auto'; }
}
function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
  // Farbe der Statusleiste an den Hintergrund anpassen
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && bg) meta.setAttribute('content', bg);
}
function setTheme(t) {
  try { if (t === 'auto') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, t); } catch (e) { /* egal */ }
  applyTheme(t);
}
if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onSys = () => { if (getTheme() === 'auto') applyTheme('auto'); };
  if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
}
function themeButtons() {
  const cur = getTheme();
  return THEMES.map(([v, l]) => `<button class="t ${cur === v ? 'on' : ''}" data-a="theme" data-v="${v}">${l}</button>`).join('');
}

/* ----- Schrift (Standard / Rounded / Outfit / Jakarta), pro Gerät gespeichert ----- */
const FONT_KEY = 'et_font';
const FONTS = [
  ['std', 'Standard', '-apple-system, BlinkMacSystemFont, sans-serif'],
  ['rounded', 'Rounded', 'ui-rounded, "SF Pro Rounded", -apple-system, sans-serif'],
  ['outfit', 'Outfit', '"Outfit", -apple-system, sans-serif'],
  ['jakarta', 'Jakarta', '"Plus Jakarta Sans", -apple-system, sans-serif'],
];
function getFont() {
  try { const f = localStorage.getItem(FONT_KEY); return FONTS.some(x => x[0] === f) ? f : 'std'; } catch (e) { return 'std'; }
}
function setFont(f) {
  try { if (f === 'std') localStorage.removeItem(FONT_KEY); else localStorage.setItem(FONT_KEY, f); } catch (e) { /* egal */ }
  window.etApplyFont(f); // steht im Kopf von index.html
}
function fontButtons() {
  const cur = getFont();
  return FONTS.map(([v, l, fam]) => `<button class="t ${cur === v ? 'on' : ''}" data-a="font" data-v="${v}" style='font-family:${fam}'>${l}</button>`).join('');
}

/* ----- Einstellungen: Ziele, Design, Konto ----- */
SHEETS.goals = (sh) => ({
  title: 'Einstellungen',
  html: `
    <div class="sec" style="margin-top:4px">Ziele</div>
    <div class="grid3">
      <div class="field"><label>Fett (g)</label><input class="input" inputmode="decimal" data-f="fat" value="${esc(sh.form.fat)}"></div>
      <div class="field"><label>Kohlenh. (g)</label><input class="input" inputmode="decimal" data-f="carbs" value="${esc(sh.form.carbs)}"></div>
      <div class="field"><label>Eiweiß (g)</label><input class="input" inputmode="decimal" data-f="protein" value="${esc(sh.form.protein)}"></div>
    </div>
    <div class="sumline">= <span id="goal-kcal">${n0(goalFormKcal(sh.form))}</span> kcal pro Tag <span>(automatisch)</span></div>
    <div class="sec" style="margin-top:22px">Wasser</div>
    <div class="grid2">
      <div class="field"><label>Glas (ml)</label><input class="input" inputmode="numeric" data-f="glass" value="${esc(sh.form.glass)}"></div>
      <div class="field"><label>Flasche (ml)</label><input class="input" inputmode="numeric" data-f="bottle" value="${esc(sh.form.bottle)}"></div>
    </div>
    <button class="btn" data-a="goals-save">Speichern</button>
    <div class="sec" style="margin-top:26px">Design</div>
    <div class="seg" id="theme-seg">${themeButtons()}</div>
    <div class="seg four" id="font-seg" style="margin-top:8px">${fontButtons()}</div>
    <div class="sec" style="margin-top:26px">Konto</div>
    <div class="hint" style="padding-top:0">Angemeldet als <b>${esc(S.login.name)}</b></div>
    <button class="btn light" data-a="pin-change">PIN ändern</button>
    <button class="btn danger" data-a="logout">Abmelden</button>
    <div class="hint" style="margin-top:18px;font-size:12px">Nährwerte loser Lebensmittel (BLS): Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 — Deutsche Nährstoffdatenbank. Karlsruhe. Lizenz <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>. Produktdaten: Open Food Facts (ODbL).</div>`,
  after: () => {
    document.querySelectorAll('[data-f]').forEach((inp) => inp.addEventListener('input', () => {
      sh.form[inp.dataset.f] = inp.value; // String-State, erst beim Speichern parsen
      $('#goal-kcal').textContent = n0(goalFormKcal(sh.form));
    }));
  },
});
function goalFormKcal(f) { return kcalGoal({ protein: numOr0(f.protein), carbs: numOr0(f.carbs), fat: numOr0(f.fat) }); }

/* ----- Lebensmittel wählen (für Tagebuch oder Rezept-Zutat) ----- */
// sh: { type:'pick', mode:'entry'|'ingredient', slot, day, recipeDraft?, q, local, off, offState, seq }
SHEETS.pick = (sh) => {
  const slotLabel = sh.mode === 'entry' ? SLOTS.find((s) => s.id === sh.slot).label
    : sh.replaceIdx != null ? 'Zutat tauschen' : 'Zutat';
  return {
    title: slotLabel,
    html: `
      <div class="searchrow">
        <input class="input" id="q" type="search" placeholder="Lebensmittel suchen …" value="${esc(sh.q)}" autocomplete="off" enterkeyhint="search">
        <button class="scan-btn" data-a="scan" aria-label="Barcode scannen">${ICON.scan}</button>
      </div>
      <div id="pick-results">${pickResults(sh)}</div>`,
    after: () => {
      const q = $('#q');
      q.addEventListener('input', () => { sh.q = q.value; sh.off = []; sh.offState = 'idle'; searchLocal(sh); });
      q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); q.blur(); } });
    },
  };
};

function foodRow(item, idx, src) {
  const noVals = (item.missing || []).includes('kcal');
  const sub = [item.brand || (item.source === 'bls' ? 'BLS' : ''), noVals ? 'ohne Nährwerte – ergänzen' : `${n0(item.kcal)} kcal / 100 g`].filter(Boolean).join(' · ');
  return `<button class="item" data-a="pick-item" data-src="${src}" data-i="${idx}">
    <div class="main"><div class="name">${esc(item.name)}</div><div class="sub">${esc(sub)}</div></div>
  </button>`;
}

function recipeRow(r, i) {
  const { per100 } = recipeTotals(r);
  const rest = recipeRest(r);
  const sub = rest > 0.5 ? `${n0(per100.kcal)} kcal / 100 g · noch ${n0(rest)} g` : 'leer – antippen = neu zubereitet';
  return `<button class="item" data-a="pick-item" data-src="recipe" data-i="${i}">
    <div class="main"><div class="name">${esc(r.name)}</div><div class="sub">${sub}</div></div>
  </button>`;
}

function pickResults(sh) {
  const q = sh.q.trim();
  let html = '';
  if (!q) {
    if (sh.mode === 'entry') {
      const recs = openRecipes();
      if (recs.length) html += `<div class="sec">Rezepte</div><div class="list">${recs.map((r, i) => recipeRow(r, i)).join('')}</div>`;
    }
    if (S.recent.length) {
      html += `<div class="sec">Zuletzt verwendet</div><div class="list">${S.recent.map((f, i) => foodRow(f, i, 'recent')).join('')}</div>`;
    }
    html += `<div class="sec">Nicht dabei?</div><button class="btn light" data-a="manual">Manuell eintragen</button>`;
    return html;
  }
  // passende Rezepte zuerst (umlaut-tolerant)
  if (sh.mode === 'entry') {
    const nq = normSearch(q);
    const recs = openRecipes().map((r, i) => [r, i]).filter(([r]) => normSearch(r.name).includes(nq));
    if (recs.length) html += `<div class="sec">Rezepte</div><div class="list">${recs.map(([r, i]) => recipeRow(r, i)).join('')}</div>`;
  }
  if (sh.local === null) html += '<div class="hint"><span class="spin"></span>Suche …</div>';
  else if (sh.local.length) html += `<div class="sec">Eure Datenbank</div><div class="list">${sh.local.map((f, i) => foodRow(f, i, 'local')).join('')}</div>`;
  else html += '<div class="hint">In eurer Datenbank nichts gefunden.</div>';

  if (sh.offState === 'idle') {
    html += `<button class="btn light" style="margin-top:12px" data-a="off-search">„${esc(q)}“ bei Open Food Facts suchen</button>`;
  } else if (sh.offState === 'loading') {
    html += '<div class="hint"><span class="spin"></span>Suche bei Open Food Facts …</div>';
  } else if (sh.offState === 'error') {
    html += '<div class="warn">Open Food Facts antwortet gerade nicht. Versuch es gleich nochmal oder scanne den Barcode.</div>';
    html += `<button class="btn light" data-a="off-search">Nochmal versuchen</button>`;
  } else if (sh.off.length) {
    html += `<div class="sec">Open Food Facts</div><div class="list">${sh.off.map((f, i) => foodRow(f, i, 'off')).join('')}</div>`;
  } else {
    html += '<div class="hint">Bei Open Food Facts auch nichts gefunden.</div>';
  }
  html += `<button class="btn light" style="margin-top:12px" data-a="manual">Manuell eintragen</button>`;
  return html;
}

function updatePickResults(sh) {
  if (topSheet() !== sh) return;
  const el = $('#pick-results');
  if (el) el.innerHTML = pickResults(sh);
}

// Rezepte zur Auswahl: erst die mit Rest, dann die leeren (antippen = neu zubereitet)
function recipeRest(r) { return Math.max(0, (Number(r.cookedWeight) || 0) - (Number(r.consumedG) || 0)); }
function openRecipes() {
  return [...S.recipes.filter((r) => recipeRest(r) > 0.5), ...S.recipes.filter((r) => recipeRest(r) <= 0.5)];
}

let searchTimer;
function searchLocal(sh) {
  clearTimeout(searchTimer);
  const q = sh.q.trim();
  if (!q) { updatePickResults(sh); return; }
  sh.local = null;
  updatePickResults(sh);
  const seq = (sh.seq = (sh.seq || 0) + 1);
  searchTimer = setTimeout(async () => {
    const res = await guarded(() => api('food_search', { q }));
    if (sh.seq !== seq) return; // veraltete Antwort
    sh.local = (res || []).map(fromDb);
    updatePickResults(sh);
  }, 250);
}

function fromDb(f) {
  return {
    id: f.id, name: f.name, brand: f.brand || '', barcode: f.barcode || '',
    kcal: Number(f.kcal) || 0, protein: Number(f.protein) || 0, carbs: Number(f.carbs) || 0,
    fat: Number(f.fat) || 0, sugar: Number(f.sugar) || 0, fiber: Number(f.fiber) || 0, satFat: Number(f.sat_fat) || 0, salt: Number(f.salt) || 0, sugarClass: f.sugar_class || 'g', source: f.source, isWater: !!f.is_water,
  };
}

/* ----- Open Food Facts ----- */

function fromOff(p, code) {
  const n = p.nutriments || {};
  const val = (k) => {
    const v = n[`${k}_100g`];
    return v === undefined || v === null || v === '' ? null : Number(v);
  };
  let kcal = val('energy-kcal');
  if (kcal === null && val('energy') !== null) kcal = val('energy') / 4.184;
  const vals = { kcal, fat: val('fat'), carbs: val('carbohydrates'), sugar: val('sugars'), protein: val('proteins') };
  const missing = Object.keys(vals).filter((k) => vals[k] === null || !Number.isFinite(vals[k]));
  const name = (p.product_name_de || p.product_name || p.generic_name_de || '').trim();
  // Marke kommt mal als Text "A, B", mal als Liste ["xx:gut-und-gunstig"]
  const rawBrand = Array.isArray(p.brands) ? (p.brands[0] || '') : String(p.brands || '').split(',')[0];
  const brand = rawBrand.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').trim()
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  return {
    id: null, name: name || 'Unbekanntes Produkt', brand, barcode: String(code || p.code || ''),
    kcal: r1(vals.kcal ?? 0), protein: r1(vals.protein ?? 0), carbs: r1(vals.carbs ?? 0),
    fat: r1(vals.fat ?? 0), sugar: r1(vals.sugar ?? 0), fiber: r1(val('fiber') ?? 0), satFat: r2(val('saturated-fat') ?? 0),
    salt: r2(val('salt') ?? (val('sodium') != null ? val('sodium') * 2.5 : 0)),
    sugarClass: suggestSugarClass(`${name} ${p.categories || ''}`, p.ingredients_text_de || p.ingredients_text || ''), source: 'off', missing,
  };
}

const OFF_FIELDS = 'code,product_name,product_name_de,generic_name_de,brands,categories,nutriments,ingredients_text_de,ingredients_text';

async function offSearch(sh) {
  const q = sh.q.trim();
  if (!q) return;
  sh.offState = 'loading';
  updatePickResults(sh);
  // Marken stehen dort oft ohne Umlaut -> bei Umlauten zusätzlich ohne suchen (ä -> a usw.)
  const plain = q.replace(/[äÄ]/g, 'a').replace(/[öÖ]/g, 'o').replace(/[üÜ]/g, 'u').replace(/ß/g, 'ss');
  const variants = plain !== q ? [q, plain] : [q];
  const url = (v) => `${OFF_SEARCH}/search?q=${encodeURIComponent(`${v} countries:"en:germany"`)}&page_size=30&langs=de&fields=${OFF_FIELDS}`;
  try {
    const results = await Promise.all(variants.map(async (v) => {
      const res = await fetch(url(v));
      if (!res.ok) throw new Error(res.status);
      return (await res.json()).hits || [];
    }));
    const seen = new Set();
    const hits = results.flat().filter((p) => { const k = p.code || p.product_name; if (seen.has(k)) return false; seen.add(k); return true; });
    sh.off = hits
      .map((p) => fromOff(p))
      .filter((f) => f.name !== 'Unbekanntes Produkt')
      // Produkte ohne Nährwerte trotzdem zeigen (zum Ergänzen), aber hinten
      .sort((a, b) => Number(a.missing.includes('kcal')) - Number(b.missing.includes('kcal')));
    sh.offState = 'done';
  } catch (e) {
    sh.offState = 'error';
  }
  updatePickResults(sh);
}

async function offProduct(code) {
  const res = await fetch(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Open Food Facts antwortet gerade nicht.');
  const d = await res.json();
  if (d.status !== 1 || !d.product) return null;
  return fromOff(d.product, code);
}

/* ----- Barcode-Scanner ----- */

let scanner = null;
let scannerLib = null;
// Schnelle Strichcode-Erkennung: eingebauter BarcodeDetector oder zxing-wasm als Ersatz (Safari hat keinen eingebauten)
function loadScannerLib() {
  if (scannerLib) return scannerLib;
  scannerLib = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = DETECTOR_JS;
    s.onload = () => resolve();
    s.onerror = () => { scannerLib = null; reject(new Error('Scanner konnte nicht geladen werden.')); };
    document.head.appendChild(s);
  });
  return scannerLib;
}
function stopScanner() {
  const sc = scanner;
  scanner = null;
  if (!sc) return;
  sc.stopped = true;
  clearTimeout(sc.timer);
  if (sc.stream) sc.stream.getTracks().forEach((t) => t.stop());
}

// Eigene Scan-Schleife: Kamerabild -> mittleren Streifen ausschneiden -> erkennen, sofort das nächste Bild
async function startScanner(sh, onCode) {
  const sc = { stopped: false, timer: null, stream: null };
  scanner = sc;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    // höhere Auflösung + Dauer-Autofokus (sonst oft nur 640×480)
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: 'continuous' }] },
  });
  sc.stream = stream;
  if (sc.stopped || topSheet() !== sh) { stream.getTracks().forEach((t) => t.stop()); return; }
  const video = document.createElement('video');
  video.setAttribute('playsinline', '');
  video.muted = true;
  video.srcObject = stream;
  const box = $('#reader');
  box.innerHTML = '';
  box.appendChild(video);
  box.insertAdjacentHTML('beforeend', '<div class="scan-frame"></div>');
  await video.play();
  const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tick = async () => {
    if (sc.stopped) return;
    try {
      const w = video.videoWidth; const h = video.videoHeight;
      if (w && h) {
        // Streifen in der Mitte (wie der Rahmen), max. 1280 px breit -> schnell
        const cw = Math.round(w * 0.9); const ch = Math.round(h * 0.5);
        const scale = Math.min(1, 1280 / cw);
        canvas.width = Math.round(cw * scale); canvas.height = Math.round(ch * scale);
        ctx.drawImage(video, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
        const found = await detector.detect(canvas);
        if (!sc.stopped && found.length) { onCode(found[0].rawValue); return; }
      }
    } catch (e) { /* nächstes Bild */ }
    if (!sc.stopped) sc.timer = setTimeout(tick, 30);
  };
  tick();
}

SHEETS.scan = (sh) => ({
  title: 'Barcode scannen',
  html: `
    <div id="reader"></div>
    <div class="hint" id="scan-msg">${sh.msg ? esc(sh.msg) : 'Halte den Barcode in den Rahmen.'}</div>
    <div class="field"><label>Oder Nummer eintippen</label>
      <div class="searchrow"><input class="input" id="code" inputmode="numeric" pattern="[0-9]*" placeholder="z. B. 4000417025005">
      <button class="scan-btn" data-a="code-go" aria-label="Suchen" style="font-weight:700">OK</button></div>
    </div>`,
  after: async () => {
    try {
      await loadScannerLib();
      if (topSheet() !== sh) return;
      let done = false;
      await startScanner(sh, (text) => {
        if (done) return;
        done = true;
        if (navigator.vibrate) navigator.vibrate(60);
        handleBarcode(sh, text);
      });
      if (topSheet() !== sh) stopScanner(); // Sheet wurde inzwischen geschlossen
    } catch (e) {
      stopScanner();
      const m = $('#scan-msg');
      if (m) m.textContent = 'Kamera nicht verfügbar. Erlaube den Kamerazugriff in Safari oder tippe die Nummer ein.';
    }
  },
});

async function handleBarcode(sh, raw) {
  const code = String(raw).replace(/\D/g, '');
  if (!code) return;
  stopScanner();
  const m = $('#scan-msg');
  if (m) m.innerHTML = `<span class="spin"></span>Suche ${esc(code)} …`;
  const parent = sheets[sheets.length - 2]; // das pick-Sheet
  try {
    let item = null;
    const db = await api('food_barcode', { barcode: code });
    if (db) item = fromDb(db);
    if (!item) item = await offProduct(code);
    if (topSheet() !== sh) return; // inzwischen geschlossen
    sheets.pop(); // Scanner schließen
    if (item) {
      openAmount(parent, item);
    } else {
      openManual(parent, { barcode: code }, 'Produkt nicht gefunden. Trag die Werte von der Packung ein, dann ist es ab sofort für euch beide gespeichert.');
    }
  } catch (e) {
    if (topSheet() === sh) { sheets.pop(); renderSheet(); }
    showError(e.message || String(e));
  }
}

/* ----- Menge eingeben ----- */
// sh: { type:'amount', parent, item, grams }
function openAmount(parent, item) {
  // Beim Essen die zuletzt gegessene Menge vorschlagen (bei Rezept-Zutaten nicht)
  // beim Tauschen einer Rezept-Zutat die bisherige Menge übernehmen
  const last = parent.mode === 'entry' ? S.lastGrams[String(item.name || '').toLowerCase()]
    : parent.replaceIdx != null ? numOr0(parent.recipeSheet.draft.ingredients[parent.replaceIdx]?.grams) : null;
  // Rezept gerade neu zubereitet: gleich alles vorschlagen
  if (parent.fullRecipe && item.recipeId) {
    parent.fullRecipe = false;
    openSheet({ type: 'amount', parent, item, grams: strNum(r1(item.rest)), fromLast: false });
    return;
  }
  const grams = last > 0 ? strNum(last) : '';
  openSheet({ type: 'amount', parent, item, grams, fromLast: !!grams });
}

/* ----- Eintrag bearbeiten (Menge, Mahlzeit, löschen) ----- */
async function deleteEntry(id) {
  const e = S.entries.find((x) => x.id === id);
  if (!e || !confirm(`„${e.name}“ löschen?`)) return false;
  const ok = await guarded(() => api('entry_delete', { id: e.id }));
  if (!ok) return false;
  S.entries = S.entries.filter((x) => x.id !== e.id);
  if (e.recipe_id) {
    const r = S.recipes.find((x) => x.id === e.recipe_id);
    if (r) r.consumedG = Math.max(0, (Number(r.consumedG) || 0) - Number(e.grams));
  }
  render();
  return true;
}

function openEntryEdit(e) {
  const g = Number(e.grams) || 0;
  const per = (k) => (g > 0 ? ((Number(e[k]) || 0) * 100) / g : 0);
  // je 100 g aus dem Eintrag zurückrechnen, damit die Vorschau mitläuft
  const item = { kcal: per('kcal'), protein: per('protein'), carbs: per('carbs'), fat: per('fat'), sugar: per('sugar'), freeSugar: g > 0 ? (entryFree(e) * 100) / g : 0, sugarClass: e.sugar_class };
  openSheet({ type: 'entryEdit', entry: e, item, grams: String(r1(g)).replace('.', ','), slot: e.slot });
}

SHEETS.entryEdit = (sh) => {
  const e = sh.entry;
  const short = { breakfast: 'Frühstück', snack1: 'Snack', lunch: 'Mittag', snack2: 'Snack', dinner: 'Abend' };
  return {
    title: 'Eintrag bearbeiten',
    html: `
      <div class="picked"><div class="name">${esc(e.name)}</div></div>
      <div class="field"><label>Menge</label>
        <div class="gram-row"><input class="input" id="ee-grams" inputmode="decimal" value="${esc(sh.grams)}"><span>${e.is_water ? 'ml' : 'g'}</span></div>
      </div>
      <div class="preview" id="preview">${amountPreview(sh)}</div>
      <div class="field"><label>Mahlzeit</label>
        <div class="seg five">${SLOTS.map((s) => `<button class="${sh.slot === s.id ? 'on' : ''}" data-a="ee-slot" data-v="${s.id}">${short[s.id]}</button>`).join('')}</div>
      </div>
      <button class="btn" id="ee-save" data-a="ee-save" ${numOr0(sh.grams) > 0 ? '' : 'disabled'}>Speichern</button>
      <button class="btn danger" data-a="ee-del">Löschen</button>`,
    after: () => {
      const g = $('#ee-grams');
      g.addEventListener('input', () => {
        sh.grams = g.value;
        $('#preview').innerHTML = amountPreview(sh);
        $('#ee-save').disabled = !(numOr0(sh.grams) > 0);
      });
    },
  };
};

async function entryEditSave(sh) {
  const grams = r1(numOr0(sh.grams));
  if (!(grams > 0)) return;
  const old = sh.entry;
  const btn = $('#ee-save');
  if (btn) btn.disabled = true;
  const upd = await guarded(() => api('entry_update', { id: old.id, grams, slot: sh.slot }));
  if (!upd) { if (btn) btn.disabled = false; return; }
  S.entries = S.entries.map((x) => (x.id === old.id ? upd : x));
  if (old.recipe_id) {
    const r = S.recipes.find((x) => x.id === old.recipe_id);
    if (r) r.consumedG = Math.max(0, (Number(r.consumedG) || 0) + grams - Number(old.grams));
  }
  closeAllSheets();
  render();
  toast(`${old.name} geändert`);
}

SHEETS.amount = (sh) => {
  const it = sh.item;
  const isRecipe = !!it.recipeId;
  const rest = isRecipe ? Math.max(0, it.rest) : null;
  const missing = it.missing || [];
  const names = { kcal: 'Kalorien', protein: 'Eiweiß', carbs: 'Kohlenhydrate', fat: 'Fett', sugar: 'Zucker' };
  const src = it.brand || (it.source === 'bls' ? 'BLS' : '');
  return {
    title: 'Menge',
    html: `
      <div class="picked">
        <div class="name">${esc(it.name)}</div>
        ${src ? `<div class="sub">${esc(src)}</div>` : ''}
        ${isRecipe ? `<div class="sub">Noch ${n0(rest)} g übrig</div>` : ''}
      </div>
      ${missing.length ? `<div class="warn">Bei diesem Produkt fehlt: ${missing.map((k) => names[k]).join(', ')}. <button class="link" data-a="edit-food">Werte ergänzen</button></div>` : ''}
      <div class="field"><label>Menge${sh.fromLast ? ` <span style="font-weight:500">· ${sh.parent.replaceIdx != null ? 'wie bisher' : 'wie beim letzten Mal'}</span>` : ''}</label>
        <div class="gram-row"><input class="input" id="grams" inputmode="decimal" value="${esc(sh.grams)}"><span>${it.isWater ? 'ml' : 'g'}</span></div>
      </div>
      ${isRecipe && rest > 0 ? `<button class="btn light" data-a="amount-all" style="margin:-4px 0 12px">Alles (${n0(rest)} g)</button>` : ''}
      <div class="preview" id="preview">${amountPreview(sh)}</div>
      <div id="sugar-line" style="margin:-4px 0 14px">${amountSugar(sh)}</div>
      <button class="btn" id="amount-ok" data-a="amount-ok" ${numOr0(sh.grams) > 0 ? '' : 'disabled'}>${sh.parent.mode === 'entry' ? 'Hinzufügen' : sh.parent.replaceIdx != null ? 'Zutat tauschen' : 'Zur Zutatenliste'}</button>
      ${!isRecipe ? '<button class="btn light" data-a="edit-food">Werte bearbeiten</button>' : ''}
      ${labelTable(it)}`,
    after: () => {
      const g = $('#grams');
      g.addEventListener('input', () => {
        sh.grams = g.value;
        $('#preview').innerHTML = amountPreview(sh);
        $('#sugar-line').innerHTML = amountSugar(sh);
        $('#amount-ok').disabled = !(numOr0(sh.grams) > 0);
      });
      g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && numOr0(sh.grams) > 0) { ev.preventDefault(); amountOk(sh); } });
      // markieren erst, wenn das Fenster fertig hereingefahren ist (sonst bleiben die iOS-Anfasser an der alten Stelle hängen)
      setTimeout(() => g.focus(), 60);
      const sheetEl = g.closest('.sheet');
      const sel = () => { if (g.value && document.activeElement === g) g.select(); };
      if (sheetEl) sheetEl.addEventListener('animationend', sel, { once: true });
      setTimeout(sel, 300);
    },
  };
};

function amountPreview(sh) {
  const v = scale(sh.item, numOr0(sh.grams));
  return `<div><b>${n0(v.kcal)}</b><span>kcal</span></div>
    <div><b style="color:var(--fat)">${n1(v.fat)}</b><span>Fett</span></div>
    <div><b style="color:var(--carbs)">${n1(v.carbs)}</b><span>KH</span></div>
    <div><b style="color:var(--protein)">${n1(v.protein)}</b><span>Eiweiß</span></div>`;
}

// Nährwerte je 100 g in der Reihenfolge wie auf dem Etikett
const LABEL_ROWS = [
  ['kcal', 'Energie', 'kcal'], ['fat', 'Fett', 'g'], ['satFat', 'davon gesättigte Fettsäuren', 'g', true],
  ['carbs', 'Kohlenhydrate', 'g'], ['sugar', 'davon Zucker', 'g', true], ['fiber', 'Ballaststoffe', 'g'],
  ['protein', 'Eiweiß', 'g'], ['salt', 'Salz', 'g'],
];
function labelTable(it) {
  return `<div class="ntable"><div class="nhead"><span>Nährwerte</span><span>je 100 ${it.isWater ? 'ml' : 'g'}</span></div>
    ${LABEL_ROWS.map(([k, label, unit, sub]) => `<div class="nrow${sub ? ' sub' : ''}"><span>${label}</span><b>${k === 'kcal' ? n0(it[k]) : k === 'salt' ? n2(it[k] || 0) : n1(it[k] || 0)} ${unit}</b></div>`).join('')}
  </div>`;
}
function amountSugar(sh) {
  const v = scale(sh.item, numOr0(sh.grams));
  return v.sugar > 0.05 ? sugarBadge(sh.item.sugarClass, v.sugar, v.freeSugar) : '';
}

async function amountOk(sh) {
  const grams = numOr0(sh.grams);
  if (!(grams > 0)) return;
  const btn = $('#amount-ok');
  if (btn) btn.disabled = true;
  const it = sh.item;
  const parent = sh.parent;

  if (parent.mode === 'ingredient') {
    // Zutat ins Rezept übernehmen (Open-Food-Facts-Produkte vorher in die gemeinsame DB)
    const food = await ensureSaved(it);
    if (!food) { if (btn) btn.disabled = false; return; }
    const draft = parent.recipeSheet.draft;
    const ing = {
      name: food.name, grams: String(r1(grams)).replace('.', ','),
      kcal: food.kcal, protein: food.protein, carbs: food.carbs, fat: food.fat, sugar: food.sugar,
      fiber: food.fiber || 0, satFat: food.satFat || 0, salt: food.salt || 0, sugarClass: food.sugarClass,
    };
    // Tauschen: an derselben Stelle ersetzen, sonst unten anhängen
    if (parent.replaceIdx != null && draft.ingredients[parent.replaceIdx]) draft.ingredients[parent.replaceIdx] = ing;
    else draft.ingredients.push(ing);
    // zurück zum Rezept-Editor
    while (sheets.length && topSheet() !== parent.recipeSheet) sheets.pop();
    renderSheet();
    toast(`${food.name} hinzugefügt`);
    return;
  }

  let foodId = null;
  if (!it.recipeId) {
    const food = await ensureSaved(it);
    if (!food) { if (btn) btn.disabled = false; return; }
    foodId = food.id || null;
  }
  const v = scale(it, grams);
  const entry = await guarded(() => api('entry_add', {
    day: parent.day, slot: parent.slot, name: it.name, grams: r1(grams),
    ...v, sugarClass: it.sugarClass, foodId, recipeId: it.recipeId || null,
  }));
  if (!entry) { if (btn) btn.disabled = false; return; }
  S.entries.push(entry);
  S.slotSel = { day: parent.day, slot: parent.slot };
  if (it.recipeId) {
    const r = S.recipes.find((x) => x.id === it.recipeId);
    if (r) r.consumedG = (Number(r.consumedG) || 0) + r1(grams);
  }
  rememberRecent(it, foodId);
  S.lastGrams[it.name.toLowerCase()] = r1(grams);
  closeAllSheets();
  render();
  toast(`${it.name} eingetragen`);
}

// Produkte aus Open Food Facts (oder geänderte) in die gemeinsame Datenbank übernehmen
async function ensureSaved(it) {
  if (it.id && !it.dirty) return it;
  if (!it.id && it.source !== 'off' && !it.dirty && !it.barcode) return it; // z. B. aus "zuletzt verwendet" ohne DB-Eintrag
  const saved = await guarded(() => api('food_save', {
    id: it.id || null, name: it.name, brand: it.brand, barcode: it.barcode || null,
    kcal: it.kcal, protein: it.protein, carbs: it.carbs, fat: it.fat, sugar: it.sugar, fiber: it.fiber || 0, satFat: it.satFat || 0, salt: it.salt || 0,
    sugarClass: it.sugarClass, source: it.source === 'off' ? 'off' : 'eigen',
  }));
  if (!saved) return null;
  const f = fromDb(saved);
  Object.assign(it, f, { dirty: false, missing: [] });
  return f;
}

function rememberRecent(it, foodId) {
  if (it.recipeId) return;
  const rec = { name: it.name, foodId, kcal: it.kcal, protein: it.protein, carbs: it.carbs, fat: it.fat, sugar: it.sugar, fiber: it.fiber || 0, satFat: it.satFat || 0, salt: it.salt || 0, sugarClass: it.sugarClass, isWater: !!it.isWater };
  S.recent = [rec, ...S.recent.filter((r) => r.name.toLowerCase() !== it.name.toLowerCase())].slice(0, 8);
}

/* ----- Manuell eintragen / Werte bearbeiten ----- */
// sh: { type:'manual', parent, form, base, note, saveDb, sugarTouched }
function openManual(parent, base = {}, note = '') {
  const form = {
    name: base.name || '', brand: base.brand || '',
    kcal: strNum(base.kcal), protein: strNum(base.protein), carbs: strNum(base.carbs), fat: strNum(base.fat), sugar: strNum(base.sugar), fiber: strNum(base.fiber), satFat: strNum(base.satFat), salt: strNum(base.salt),
    sugarClass: base.sugarClass || suggestSugarClass(base.name || ''),
  };
  openSheet({ type: 'manual', parent, form, base, note, saveDb: true, sugarTouched: !!base.sugarClass });
}

SHEETS.manual = (sh) => {
  const f = sh.form;
  const editing = !!sh.base.id || sh.base.source === 'off';
  return {
    title: editing ? 'Werte bearbeiten' : 'Manuell eintragen',
    html: `
      ${sh.note ? `<div class="warn">${esc(sh.note)}</div>` : ''}
      <div class="field"><label>Name</label><input class="input" data-mf="name" value="${esc(f.name)}" autocapitalize="sentences" autocomplete="off" autocorrect="off" name="produkt-bezeichnung"></div>
      <div class="field"><label>Marke (optional)</label><input class="input" data-mf="brand" value="${esc(f.brand)}" autocomplete="off" name="produkt-marke"></div>
      ${sh.base.barcode ? `<div class="hint" style="padding-top:0">Barcode ${esc(sh.base.barcode)}</div>` : ''}
      <label class="hint" style="display:flex;gap:8px;align-items:center;padding-bottom:4px"><input type="checkbox" id="prep" ${f.prep ? 'checked' : ''} style="width:20px;height:20px"> Werte auf der Packung gelten zubereitet (z. B. Brühe)</label>
      ${f.prep ? `<div class="prep">
        <input class="input" inputmode="decimal" data-mf="prepG" value="${esc(f.prepG || '')}" placeholder="20"><span>g Pulver für</span>
        <input class="input" inputmode="decimal" data-mf="prepMl" value="${esc(f.prepMl || '')}" placeholder="1000"><span>ml</span>
      </div>
      <div class="hint" id="prep-hint" style="padding-top:0">${prepHint(f)}</div>` : ''}
      <div class="sec">Nährwerte je 100 ${f.prep ? 'ml zubereitet (wie auf der Packung)' : 'g'}</div>
      <div class="ntable form">
        ${LABEL_ROWS.map(([k, label, unit, sub]) => `<label class="nrow${sub ? ' sub' : ''}"><span>${label}</span><input class="input" inputmode="decimal" data-mf="${k}" value="${esc(f[k])}" placeholder="0"><em>${unit}</em></label>`).join('')}
      </div>
      <div class="field"><label>Zucker-Einordnung (WHO)</label>
        <div class="seg" id="seg">${segButtons(f.sugarClass)}</div>
      </div>
      ${editing ? '' : `<label class="hint" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="savedb" ${sh.saveDb ? 'checked' : ''} style="width:20px;height:20px"> Für euch beide in der Datenbank speichern</label>`}
      <button class="btn" data-a="manual-ok" id="manual-ok">Weiter</button>`,
    after: () => {
      document.querySelectorAll('[data-mf]').forEach((inp) => inp.addEventListener('input', () => {
        f[inp.dataset.mf] = inp.value;
        if ((inp.dataset.mf === 'prepG' || inp.dataset.mf === 'prepMl') && $('#prep-hint')) $('#prep-hint').innerHTML = prepHint(f);
        if (inp.dataset.mf === 'name' && !sh.sugarTouched) {
          f.sugarClass = suggestSugarClass(inp.value);
          $('#seg').innerHTML = segButtons(f.sugarClass);
        }
      }));
      // Nährwert-Felder: steht 0 drin -> leeren, sonst markieren, damit die erste Taste ersetzt (leer = 0)
      document.querySelectorAll('.ntable.form [data-mf]').forEach((inp) => {
        let fresh = false;
        const selAll = () => { try { inp.setSelectionRange(0, inp.value.length); } catch (e) { inp.select(); } };
        inp.addEventListener('focus', () => {
          if (inp.value.trim() !== '' && parseNum(inp.value) === 0) { inp.value = ''; f[inp.dataset.mf] = ''; return; }
          fresh = true;
          setTimeout(selAll, 0);
        });
        // Tippen setzt den Cursor nach dem Fokus neu -> beim ersten Klick nochmal alles markieren
        inp.addEventListener('click', () => { if (fresh) { fresh = false; selAll(); } });
        inp.addEventListener('blur', () => { fresh = false; });
      });
      $('#prep').addEventListener('change', (ev) => { f.prep = ev.target.checked; renderSheet(); });
      const cb = $('#savedb');
      if (cb) cb.addEventListener('change', () => { sh.saveDb = cb.checked; });
    },
  };
};
// "zubereitet": Packungswerte je 100 ml -> je 100 g Pulver (nur wenn außer Pulver nur Wasser dazukommt)
function prepFactor(f) {
  const g = parseNum(f.prepG || ''); const ml = parseNum(f.prepMl || '');
  return g > 0 && ml > 0 ? ml / g : null;
}
function prepHint(f) {
  const x = prepFactor(f);
  return x ? `Gespeichert wird je 100 g Pulver (Werte × ${nf2.format(x)}). Danach trägst du einfach die Gramm Pulver ein.`
    : 'Wie viel Pulver kommt auf wie viel ml? Steht meist bei der Zubereitung.';
}

function segButtons(cur) {
  return ['f', 'n', 'g'].map((c) => `<button class="${c} ${cur === c ? 'on' : ''}" data-a="seg" data-v="${c}">${SUGAR[c].label}</button>`).join('');
}

async function manualOk(sh) {
  const f = sh.form;
  if (!f.name.trim()) { showError('Bitte einen Namen eintragen.'); return; }
  const vals = {};
  for (const k of ['kcal', 'protein', 'carbs', 'fat', 'sugar', 'fiber', 'satFat', 'salt']) {
    const v = parseNum(f[k] || '');
    if ((f[k] || '').trim() !== '' && (!Number.isFinite(v) || v < 0)) { showError('Bitte nur Zahlen bei den Nährwerten.'); return; }
    vals[k] = Number.isFinite(v) ? v : 0;
  }
  if (f.prep) {
    const x = prepFactor(f);
    if (!x) { showError('Bitte Pulver (g) und Menge zubereitet (ml) eintragen.'); return; }
    for (const k in vals) vals[k] = k === 'kcal' ? r1(vals[k] * x) : r2(vals[k] * x);
  }
  const item = {
    id: sh.base.id || null, name: f.name.trim(), brand: f.brand.trim(), barcode: sh.base.barcode || '',
    ...vals, sugarClass: f.sugarClass, source: sh.base.source === 'off' ? 'off' : 'eigen', missing: [],
  };
  const editing = !!sh.base.id || sh.base.source === 'off';
  if (editing || sh.saveDb) {
    item.dirty = true;
    const btn = $('#manual-ok');
    if (btn) btn.disabled = true;
    const saved = await ensureSaved(item);
    if (btn) btn.disabled = false;
    if (!saved) return;
    toast('In der Datenbank gespeichert');
  }
  const parent = sh.parent;
  // Manuell- und ggf. altes Mengen-Sheet schließen, dann Menge zum (neuen) Produkt
  sheets.pop();
  if (topSheet() && topSheet().type === 'amount') sheets.pop();
  openAmount(parent, item);
}

/* ----- Rezept-Editor ----- */
// sh: { type:'recipe', draft:{ id, name, ingredients:[{..., grams:'string'}], cookedWeight:'string', consumedG, reset } }
// neues Rezept: vorausgewählt, was in der Liste gerade gefiltert ist
function newRecipeCategory() {
  const f = getRecFilter();
  const main = REC_CATS.find((c) => c[0] === f.main);
  if (main && !main[2].length) return main[0];
  return f.main && f.sub ? `${f.main}-${f.sub}` : '';
}

function openRecipe(r) {
  const draft = r ? {
    id: r.id, name: r.name, category: r.category || '', consumedG: Number(r.consumedG) || 0, reset: false,
    cookedWeight: strNum(r.cookedWeight),
    ingredients: (r.ingredients || []).map((i) => ({ ...i, grams: strNum(i.grams) })),
  } : { id: null, name: '', category: newRecipeCategory(), consumedG: 0, reset: false, cookedWeight: '', ingredients: [] };
  openSheet({ type: 'recipe', draft });
}

function draftAsRecipe(d) {
  const ingredients = d.ingredients.map((i) => ({ ...i, grams: numOr0(i.grams) }));
  return { cookedWeight: draftWeight(d), ingredients };
}
// Gewicht fertig: eingetragen, sonst Summe der Zutaten (Shake, Salat)
function draftWeight(d) {
  return numOr0(d.cookedWeight) || d.ingredients.reduce((a, i) => a + numOr0(i.grams), 0);
}

SHEETS.recipe = (sh) => {
  const d = sh.draft;
  const rest = Math.max(0, draftWeight(d) - (d.reset ? 0 : d.consumedG));
  return {
    title: d.id ? 'Rezept' : 'Neues Rezept',
    html: `
      <div class="field"><label>Name</label><input class="input" id="rname" value="${esc(d.name)}" placeholder="z. B. Chili con Carne" autocapitalize="sentences" autocomplete="off" name="rezept-bezeichnung"></div>
      <div class="field"><label>Kategorie</label><select class="input" id="rcat">
        <option value="">ohne Kategorie</option>
        ${REC_CATS.map((c) => !c[2].length ? `<option value="${c[0]}" ${d.category === c[0] ? 'selected' : ''}>${c[1]}</option>` : c[2].map((x) => `<option value="${c[0]}-${x[0]}" ${d.category === `${c[0]}-${x[0]}` ? 'selected' : ''}>${c[1]} · ${x[1]}</option>`).join('')).join('')}
      </select></div>
      ${'wakeLock' in navigator ? `<button class="add-btn wake ${WL.on ? 'on' : ''}" data-a="wake">${WL.on ? '☀️ Bildschirm bleibt an' : '🌙 Bildschirm anlassen'}</button>` : ''}
      <div class="sec">Zutaten (roh)</div>
      <button class="add-btn" data-a="ing-add" style="margin:0 0 8px">+ Zutat hinzufügen</button>
      ${d.ingredients.length ? `<div class="list">${d.ingredients.map((i, idx) => `
        <div class="ing">
          <div class="main"><div class="name">${esc(i.name)}</div><div class="sub" style="font-size:13px;color:var(--muted)">${n0(i.kcal)} kcal / 100 g</div>
            <div class="itools">
              <button data-a="ing-up" data-i="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="Nach oben">▲</button>
              <button data-a="ing-down" data-i="${idx}" ${idx === d.ingredients.length - 1 ? 'disabled' : ''} aria-label="Nach unten">▼</button>
              <button data-a="ing-swap" data-i="${idx}">Tauschen</button>
            </div></div>
          <input class="g" inputmode="decimal" data-ig="${idx}" value="${esc(i.grams)}"><span style="color:var(--muted);font-weight:600">g</span>
          <button class="del" data-a="ing-del" data-i="${idx}" aria-label="Entfernen">×</button>
        </div>`).join('')}</div>` : '<div class="hint" style="padding-top:0">Noch keine Zutaten.</div>'}
      <div class="field" style="margin-top:16px"><label>Gewicht fertig (g) – optional</label>
        <input class="input" id="cw" inputmode="decimal" value="${esc(d.cookedWeight)}" placeholder="leer = Summe der Zutaten"></div>
      <div class="hint" style="padding-top:0">Nach dem Kochen oder Backen wiegen. Bei Shake oder Salat einfach leer lassen.</div>
      <div class="sumline" id="rsum">${recipeSummary(d)}</div>
      ${d.fromDay ? `<label class="repl"><input type="checkbox" id="rrepl" ${d.replace ? 'checked' : ''}> Heute durch das Rezept ersetzen<small>Die ${d.fromDay.ids.length} Einträge werden zu einem Eintrag – Nährwerte bleiben gleich.</small></label>` : ''}
      ${d.id ? `<div class="hint" style="padding-top:0" id="rrest">${d.reset ? 'Wird als <b>neu zubereitet</b> gespeichert: wieder voll.' : `Rest: ${n0(rest)} g`}</div>` : ''}
      <button class="btn" data-a="recipe-save">Speichern</button>
      ${d.id ? `<button class="btn light" data-a="recipe-reset">Neu zubereitet (wieder voll)</button>
      <button class="btn light" data-a="recipe-dup">Duplizieren</button>
      <button class="btn danger" data-a="recipe-del">Rezept löschen</button>` : ''}`,
    after: () => {
      $('#rname').addEventListener('input', (ev) => { d.name = ev.target.value; });
      $('#rcat').addEventListener('change', (ev) => { d.category = ev.target.value; });
      if ($('#rrepl')) $('#rrepl').addEventListener('change', (ev) => { d.replace = ev.target.checked; });
      $('#cw').addEventListener('input', (ev) => { d.cookedWeight = ev.target.value; $('#rsum').innerHTML = recipeSummary(d); });
      document.querySelectorAll('[data-ig]').forEach((inp) => inp.addEventListener('input', () => {
        d.ingredients[Number(inp.dataset.ig)].grams = inp.value;
        $('#rsum').innerHTML = recipeSummary(d);
      }));
    },
  };
};

function recipeSummary(d) {
  const { totals, per100 } = recipeTotals(draftAsRecipe(d));
  if (!d.ingredients.length) return '';
  const head = `Zutaten: ${n0(totals.raw)} g · ${n0(totals.kcal)} kcal gesamt`;
  const own = numOr0(d.cookedWeight) > 0;
  return `${head}<br>→ ${n0(per100.kcal)} kcal pro 100 g ${own ? 'fertig' : '(ohne Gewicht: Summe der Zutaten)'} <span>(P ${n1(per100.protein)} · KH ${n1(per100.carbs)} · F ${n1(per100.fat)})</span>`;
}

async function recipeSave(sh) {
  const d = sh.draft;
  if (!d.name.trim()) { showError('Bitte einen Namen für das Rezept eintragen.'); return; }
  if (!d.ingredients.length) { showError('Bitte mindestens eine Zutat hinzufügen.'); return; }
  const own = parseNum(d.cookedWeight);
  if ((d.cookedWeight || '').trim() !== '' && !(own > 0)) { showError('Bitte beim Gewicht nur eine Zahl eintragen – oder leer lassen.'); return; }
  const cw = draftWeight(d);
  if (!(cw > 0)) { showError('Bitte bei den Zutaten Gramm eintragen.'); return; }
  const ingredients = d.ingredients.map((i) => ({
    name: i.name, grams: numOr0(i.grams), kcal: i.kcal, protein: i.protein, carbs: i.carbs, fat: i.fat, sugar: i.sugar, fiber: i.fiber || 0, satFat: i.satFat || 0, salt: i.salt || 0, sugarClass: i.sugarClass,
  }));
  const saved = await guarded(() => api('recipe_save', { id: d.id, name: d.name.trim(), category: d.category || '', ingredients, cookedWeight: cw, reset: !!d.reset }));
  if (!saved) return;
  const idx = S.recipes.findIndex((r) => r.id === saved.id);
  if (idx >= 0) S.recipes.splice(idx, 1);
  S.recipes.unshift(saved);
  if (d.fromDay && d.replace) {
    // Einzeleinträge durch einen Rezept-Eintrag ersetzen (gleiche Nährwerte)
    const { per100, sugarClass } = recipeTotals(saved);
    const v = scale(per100, cw);
    const entry = await guarded(() => api('entry_add', { day: d.fromDay.day, slot: d.fromDay.slot, name: saved.name, grams: r1(cw), ...v, sugarClass, foodId: null, recipeId: saved.id }));
    if (entry) {
      S.entries.push(entry);
      saved.consumedG = (Number(saved.consumedG) || 0) + r1(cw);
      for (const id of d.fromDay.ids) {
        const ok = await guarded(() => api('entry_delete', { id }));
        if (ok) S.entries = S.entries.filter((x) => x.id !== id);
      }
    }
  }
  S.sel = null;
  closeAllSheets();
  render();
  toast(d.fromDay && d.replace ? 'Rezept gespeichert und heute übernommen' : 'Rezept gespeichert');
}

/* ---------- Aktionen (Event-Delegation) ---------- */

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el) return;
  const a = el.dataset.a;
  const sh = topSheet();

  switch (a) {
    case 'err-close': S.error = ''; renderError(); break;
    case 'tab': S.tab = el.dataset.v; render(); window.scrollTo(0, 0); break;
    case 'day': S.stats = false; S.dayOffset = Number(el.dataset.v); render(); break;
    case 'stats': S.stats = true; render(); loadStats(getStatsDays()); break;
    case 'stats-metric': {
      try { localStorage.setItem(STATS_METRIC_KEY, el.dataset.v); } catch (e) { /* egal */ }
      const body = $('#stats-body');
      const x = body ? body.querySelector('.chips') : null; const sl = x ? x.scrollLeft : 0;
      if (body) body.innerHTML = statsBody();
      const x2 = body ? body.querySelector('.chips') : null; if (x2) x2.scrollLeft = sl;
      break;
    }
    case 'stats-bar': {
      const tip = $('#stats-tip');
      if (tip && S.statsBars) tip.textContent = S.statsBars[Number(el.dataset.i)];
      document.querySelectorAll('.chart .hit.sel').forEach((r) => r.classList.remove('sel'));
      el.classList.add('sel');
      break;
    }

    case 'water': {
      const day = dayKey(S.dayOffset);
      const add = Number(el.dataset.v) || 0;
      if (!(add > 0)) break;
      changeWater(day, add);
      toast(`+${n0(add)} ml`, () => changeWater(day, -add), 4000);
      break;
    }
    case 'toast-undo': {
      const fn = toastUndo;
      toastUndo = null;
      $('#toast').hidden = true;
      if (fn) fn();
      break;
    }

    case 'entry-del': await deleteEntry(el.dataset.id); break;
    case 'sel-start': S.sel = { day: dayKey(S.dayOffset), slot: el.dataset.slot, ids: [] }; render(); break;
    case 'sel-cancel': S.sel = null; render(); break;
    case 'entry-sel': {
      const id = el.dataset.id;
      S.sel.ids = S.sel.ids.includes(id) ? S.sel.ids.filter((x) => x !== id) : S.sel.ids.concat(id);
      render(); break;
    }
    case 'sel-recipe': {
      const es = S.sel.ids.map((id) => S.entries.find((x) => x.id === id)).filter(Boolean);
      if (!es.length) break;
      const per = (e, k) => { const g = Number(e.grams) || 0; return g > 0 ? r2((Number(e[k]) || 0) / g * 100) : 0; };
      const ingredients = es.map((e) => ({
        name: e.name, grams: strNum(e.grams),
        kcal: per(e, 'kcal'), protein: per(e, 'protein'), carbs: per(e, 'carbs'), fat: per(e, 'fat'), sugar: per(e, 'sugar'),
        fiber: per(e, 'fiber'), satFat: per(e, 'sat_fat'), salt: per(e, 'salt'), freeSugar: per(e, 'free_sugar'), sugarClass: e.sugar_class || 'n',
      }));
      openSheet({ type: 'recipe', draft: { id: null, name: '', category: '', consumedG: 0, reset: false, cookedWeight: '', ingredients, fromDay: { day: S.sel.day, slot: S.sel.slot, ids: es.map((e) => e.id) }, replace: true } });
      break;
    }
    case 'entry-edit': {
      const e = S.entries.find((x) => x.id === el.dataset.id);
      if (e) openEntryEdit(e);
      break;
    }
    case 'ee-slot': sh.slot = el.dataset.v; renderSheet(); break;
    case 'ee-save': await entryEditSave(sh); break;
    case 'ee-del': if (await deleteEntry(sh.entry.id)) closeAllSheets(); break;

    case 'slot-toggle': toggleCollapsed(dayKey(S.dayOffset), el.dataset.slot); render(); break;
    case 'slot-tab': S.slotSel = { day: dayKey(S.dayOffset), slot: el.dataset.v }; S.sel = null; render(); break;
    case 'sum-toggle': try { localStorage.setItem(SUM_KEY, getSumOpen() ? '0' : '1'); } catch (e) { /* egal */ } render(); break;
    case 'add':
      openSheet({ type: 'pick', mode: 'entry', slot: el.dataset.slot, day: dayKey(S.dayOffset), q: '', local: [], off: [], offState: 'idle' });
      break;

    case 'goals':
      openSheet({ type: 'goals', form: {
        protein: String(S.goals.protein), carbs: String(S.goals.carbs), fat: String(S.goals.fat),
        glass: String(S.waterSizes.glass), bottle: String(S.waterSizes.bottle),
      } });
      break;
    case 'theme':
      setTheme(el.dataset.v);
      $('#theme-seg').innerHTML = themeButtons();
      break;
    case 'font':
      setFont(el.dataset.v);
      $('#font-seg').innerHTML = fontButtons();
      break;
    case 'goals-save': {
      const g = { protein: numOr0(sh.form.protein), carbs: numOr0(sh.form.carbs), fat: numOr0(sh.form.fat) };
      const w = { glass: Math.round(numOr0(sh.form.glass)), bottle: Math.round(numOr0(sh.form.bottle)) };
      if (!(w.glass >= 10 && w.glass <= 3000 && w.bottle >= 10 && w.bottle <= 3000)) {
        showError('Glas und Flasche bitte in ml eintragen (10 bis 3000).');
        break;
      }
      const saved = await guarded(() => api('goals_save', g));
      if (!saved) break;
      S.goals = saved;
      const ws = await guarded(() => api('water_sizes_save', w));
      if (!ws) break;
      S.waterSizes = ws;
      closeAllSheets();
      render();
      toast('Gespeichert');
      break;
    }
    case 'pin-change': {
      const pin = prompt('Neue PIN (4–8 Ziffern):');
      if (pin === null) break;
      const ok = await guarded(() => api('pin_change', { pin: pin.trim() }));
      if (!ok) break;
      S.login.pin = pin.trim();
      try { localStorage.setItem(LS_KEY, JSON.stringify(S.login)); } catch (e) { /* egal */ }
      toast('PIN geändert');
      break;
    }
    case 'logout':
      if (!confirm('Abmelden?')) break;
      try { localStorage.removeItem(LS_KEY); } catch (e) { /* egal */ }
      S.login = null;
      closeAllSheets();
      render();
      break;

    case 'sheet-bg':
      // Rezept-Entwurf nicht durch versehentliches Tippen daneben verlieren
      if (sheets.some((s) => s.type === 'recipe')) break;
      closeAllSheets();
      break;
    case 'sheet-close':
      if (sheets.some((s) => s.type === 'recipe') && topSheet().type !== 'recipe') {
        stopScanner();
        while (topSheet().type !== 'recipe') sheets.pop();
        renderSheet();
        break;
      }
      closeAllSheets();
      break;
    case 'sheet-back': closeSheet(); break;

    case 'off-search': offSearch(sh); break;
    case 'scan': openSheet({ type: 'scan' }); break;
    case 'code-go': {
      const code = ($('#code').value || '').replace(/\D/g, '');
      if (code.length >= 8) handleBarcode(sh, code);
      else showError('Bitte die ganze Nummer unter dem Barcode eintippen (8 oder 13 Ziffern).');
      break;
    }
    case 'manual': openManual(sh, { name: sh.q.trim() }); break;

    case 'pick-item': {
      const i = Number(el.dataset.i);
      let item;
      if (el.dataset.src === 'recipe') {
        let r = openRecipes()[i];
        if (recipeRest(r) <= 0.5) {
          // leer -> neu zubereitet (wieder voll), dann gleich "Alles" vorschlagen
          const saved = await guarded(() => api('recipe_save', { id: r.id, name: r.name, category: r.category || '', ingredients: r.ingredients, cookedWeight: Number(r.cookedWeight), reset: true }));
          if (!saved) break;
          const idx = S.recipes.findIndex((x) => x.id === saved.id);
          if (idx >= 0) S.recipes[idx] = saved;
          r = saved;
          sh.fullRecipe = true;
        }
        const { per100, sugarClass } = recipeTotals(r);
        item = { recipeId: r.id, name: r.name, brand: '', ...per100, sugarClass, rest: recipeRest(r) };
      } else if (el.dataset.src === 'recent') {
        const r = S.recent[i];
        item = { id: r.foodId || null, name: r.name, brand: '', kcal: Number(r.kcal), protein: Number(r.protein), carbs: Number(r.carbs), fat: Number(r.fat), sugar: Number(r.sugar), fiber: Number(r.fiber) || 0, satFat: Number(r.satFat) || 0, salt: Number(r.salt) || 0, freeSugar: r.freeSugar, sugarClass: r.sugarClass, isWater: !!r.isWater, source: 'recent' };
      } else if (el.dataset.src === 'local') {
        item = { ...sh.local[i] };
      } else {
        item = { ...sh.off[i] };
        if ((item.missing || []).includes('kcal')) {
          // keine Nährwerte bei Open Food Facts: Formular mit Name/Marke/Barcode, Zahlen leer
          openManual(sh, { name: item.name, brand: item.brand, barcode: item.barcode, sugarClass: item.sugarClass, source: 'off' },
            'Bei Open Food Facts fehlen die Nährwerte. Trag sie von der Packung ein, dann ist es ab sofort für euch beide gespeichert.');
          break;
        }
      }
      openAmount(sh, item);
      break;
    }

    case 'amount-ok': amountOk(sh); break;
    case 'edit-food': openManual(sh.parent, sh.item); break;

    case 'seg':
      sh.form.sugarClass = el.dataset.v;
      sh.sugarTouched = true;
      $('#seg').innerHTML = segButtons(sh.form.sugarClass);
      break;
    case 'manual-ok': manualOk(sh); break;

    case 'recipe-new': openRecipe(null); break;
    case 'rec-main': setRecFilter({ main: el.dataset.v, sub: '' }); render(); break;
    case 'rec-sub': setRecFilter({ ...getRecFilter(), sub: el.dataset.v }); render(); break;
    case 'recipe-open': openRecipe(S.recipes.find((r) => r.id === el.dataset.id)); break;
    case 'wake':
      if (WL.on) wakeOff(); else await wakeOn();
      renderSheet();
      break;
    case 'ing-add':
      openSheet({ type: 'pick', mode: 'ingredient', recipeSheet: sh, q: '', local: [], off: [], offState: 'idle' });
      break;
    case 'ing-up':
    case 'ing-down': {
      const list = sh.draft.ingredients;
      const i = Number(el.dataset.i);
      const j = a === 'ing-up' ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) break;
      [list[i], list[j]] = [list[j], list[i]];
      renderSheet();
      break;
    }
    case 'ing-swap':
      openSheet({ type: 'pick', mode: 'ingredient', recipeSheet: sh, replaceIdx: Number(el.dataset.i), q: '', local: [], off: [], offState: 'idle' });
      break;
    case 'ing-del':
      sh.draft.ingredients.splice(Number(el.dataset.i), 1);
      renderSheet();
      break;
    case 'recipe-save': recipeSave(sh); break;
    case 'amount-all':
      sh.grams = strNum(r1(Math.max(0, sh.item.rest)));
      sh.fromLast = false;
      renderSheet();
      break;
    case 'recipe-dup': {
      // Kopie als neues Rezept öffnen – angelegt wird erst beim Speichern, Original bleibt unverändert
      const d = sh.draft;
      sheets.pop();
      openSheet({ type: 'recipe', draft: { id: null, name: `${d.name} (Kopie)`, category: d.category || '', consumedG: 0, reset: false, cookedWeight: '', ingredients: d.ingredients.map((i) => ({ ...i })) } });
      toast('Kopie – wird erst beim Speichern angelegt');
      break;
    }
    case 'recipe-reset': {
      const v = prompt('Gewicht fertig (g) – leer = Summe der Zutaten:', sh.draft.cookedWeight);
      if (v === null) break;
      if (v.trim() !== '' && !(parseNum(v) > 0)) { showError('Bitte ein Gewicht in Gramm eintragen – oder leer lassen.'); break; }
      sh.draft.cookedWeight = v.trim();
      sh.draft.reset = true;
      renderSheet();
      break;
    }
    case 'recipe-del': {
      if (!confirm(`Rezept „${sh.draft.name}“ wirklich löschen? Es ist dann auch für die anderen weg.`)) break;
      const ok = await guarded(() => api('recipe_delete', { id: sh.draft.id }));
      if (!ok) break;
      S.recipes = S.recipes.filter((r) => r.id !== sh.draft.id);
      closeAllSheets();
      render();
      break;
    }
    default: break;
  }
});

/* ---------- Start & Tageswechsel ---------- */

// Um Mitternacht (oder nach dem Aufwecken der App) alles neu laden
async function checkDay() {
  if (!S.login) return;
  if (dayKey(0) !== S.today) await start();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !S.login) return;
  if (dayKey(0) !== S.today) { checkDay(); return; }
  // still aktualisieren (z. B. Rezept-Restbestand, den der andere verändert hat)
  if (!sheets.length) guarded(loadAll).then(() => { if (!sheets.length) render(); });
});
setInterval(checkDay, 60 * 1000);

(function init() {
  applyTheme(getTheme());
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (saved && saved.name && saved.pin) S.login = saved;
  } catch (e) { /* kein Speicher verfügbar */ }
  if (S.login) start();
  else render();
})();

// Schnitt-Feld: beim Antippen ganze Zahl markieren, damit die erste Taste ersetzt
let statsFresh = false;
document.addEventListener('focusin', (ev) => {
  if (ev.target.id !== 'stats-n') return;
  statsFresh = true;
  setTimeout(() => { try { ev.target.setSelectionRange(0, ev.target.value.length); } catch (e) { /* egal */ } }, 0);
});
document.addEventListener('click', (ev) => {
  if (ev.target.id !== 'stats-n' || !statsFresh) return;
  statsFresh = false;
  try { ev.target.setSelectionRange(0, ev.target.value.length); } catch (e) { /* egal */ }
});
