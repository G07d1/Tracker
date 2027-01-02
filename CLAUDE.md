# Tracker

Persönliche Tracker-Apps von Markus (Web-Apps fürs iPhone, GitHub Pages + Supabase).

## Brain
Vor jeder Arbeit das Brain lesen: Repo `G07d1/Brain` (ggf. per add_repo einbinden).
1. `profil.md` und `regeln.md`
2. `projekte/ernaehrung.md` (bei Gym-Themen zusätzlich `projekte/fitness.md`)
3. Bei neuen oder geänderten Tools: `tool-bauplan.md`

Die Regeln dort gelten hier: erst besprechen, dann umsetzen; kleine Schritte statt Neubau; knapp antworten;
alles muss am iPhone funktionieren; WHO-Zuckerklassifikation (freie Zucker / keine freien Zucker / Grauzone).
Änderungen am Brain nur vorschlagen, committen erst nach Markus' Go.

## Aufbau
- Cockpit (Startseite) im Repo-Root (`index.html`, `start.js`, `start.css`): Level-Banner, Kacheln, Schnellknöpfe; gleicher Login (`et_login`) und gleiche Design-/Schrift-Einstellungen wie Yazino. Nach Änderungen `?v=` in `index.html` erhöhen
- `level/` – Level (Erholung & Schlaf): `kurzbefehl.md` (Anleitung Kurzbefehl „Health Level“, Aktion `health_raw` → `lv_ingest` wertet Rohdaten aus), `level-core.js` (Berechnung, auch vom Cockpit genutzt), `level.js`, `level.css`. Daten in `lv_metrics` (Tag + Schlüssel + Wert) über `et_api` Aktionen `health_put` / `level_load` / `level_sleep` (Schlafphasen einer Nacht als [Start, Ende, Phase] aus Tabelle `lv_sleep`, schreibt `lv_ingest`; Zeitleiste in Level „Heute“) / `level_last` (Zeit des letzten Kurzbefehl-Laufs aus `lv_raw`; lief er heute noch nicht, zeigen Cockpit-Kachel und Level „Heute“ keine Werte, sondern „Daten holen“ → shortcuts://run-shortcut?name=Health%20Level); Schlüssel: sleep_min, sleep_deep_min, sleep_rem_min, sleep_core_min, sleep_awake_min, sleep_wakes (Aufwachphasen = Lücken im Schlaf von 1–90 Min.), hrv_ms, rhr_bpm (Tageswert aus Health), rhr_night_bpm (Nacht-Ruhepuls: niedrigster 30-Min-Schnitt der Herzfrequenz-Einzelmessungen im Schlaf; Rohdaten in `lv_raw.hr`, `lv_night_rhr`, Kurzbefehl-Felder `hr_t`/`hr_v` (zwei Listen ohne Schleife, `lv_zip`/`lv_ts` setzen sie zusammen; alt: `hr`); Erholung nutzt ihn, sobald 4 Nächte Basis da sind), energy_active_kcal, energy_rest_kcal (über `lv_energy`, Rohdaten der letzten 5 Läufe in `lv_raw`; rest wird nicht genutzt, zwei Uhren schreiben parallel), weight_kg, waist_cm (von Hand). Schlafwert (Ring „Schlaf“, `LV.compute().sleepScore`/`sleepParts` in `level-core.js`): Dauer 40, Struktur 25 (Tief+REM vs. eigener Median ×1,1), Durchgängigkeit 20, Effizienz 15, ohne Zeitpunkt (Schichtarbeit); fehlende Teile werden hochgerechnet; Erholung nutzt weiter nur die Dauer (`sleep`). Grundumsatz rechnet `level.js` nach Mifflin-St Jeor (Einstellung in localStorage `lv_bmr`)
- `schmiede/` – Schmiede (Krafttraining, PPL schwer/moderat): `schmiede.js`, `schmiede.css`. Tabellen `sm_exercises` (Übungs-Bibliothek: k, name, muscle, link zu liftmanual.com – nur verlinken, Inhalte dort „All rights reserved“), `sm_plans` (Übungen als JSON: k, n, sets, lo, hi, w, side, warm, warmBoth, pair, note; pair = Kurzhantel-Paar, Gewicht je Hantel, Anzeige „kg ×2“; bei side Aufwärmsätze je Seite außer warmBoth), `sm_sessions`, `sm_sets`; `et_api` Aktionen `sm_load`, `sm_start`, `sm_set`, `sm_set_del`, `sm_finish`, `sm_discard`, `sm_ex_save`, `sm_plan_swap` (Übung dauerhaft in allen Plänen tauschen, Gewicht wird neu eingetragen), `sm_cardio` (Cardio-Marker je Tag an/aus: Zeile in `sm_sessions` mit plan_id `cardio`, nur Anzeige in „Letzte 7 Tage“, zählt nicht für die Plan-Reihenfolge). „Nur heute“ tauschen ändert nur das laufende Training (`T.ex`). Jeder Satz wird sofort gespeichert, offline per Warteschlange (`sm_queue`) nachgeschickt; laufendes Training lokal in `sm_open`
- `ernaehrung/` – Ernährungstracker (Vanilla JS, ohne Build): `index.html`, `app.js`, `style.css`,
  `vendor/barcode-detector.min.js` + `vendor/zxing_reader.wasm` (Barcode-Erkennung zxing-wasm, lokal, MIT; eigene Scan-Schleife in `app.js`), `health/` (Cherri-Kurzbefehl für Apple Health)
- Supabase: gemeinsames Projekt, Tabellen mit Prefix `et_`; Zugriff nur über die Funktion `et_api(name, pin, action, data)`
- Lebensmittel und Rezepte sind gemeinsam (Markus + Kerstin), Tagebuch/Wasser/Ziele pro Person
- Rezepte: kein Rest mehr in der Anzeige, stattdessen „zuletzt gekocht“ (`et_recipes.cooked_at`, Liste danach sortiert); „Heute gekocht“ im Rezept = `recipe_save` mit reset (setzt cooked_at auf heute, consumed_g auf 0). consumed_g wird intern weiter mitgezählt, aber nicht angezeigt; ist er 0 (seit „Heute gekocht“ nichts eingetragen), schlägt das Mengenfenster das ganze Rezept vor, sonst die letzte Menge; Knopf „Ganzes Rezept (X g)“
- BLS 4.0 (Max Rubner-Institut, CC BY 4.0, Quellenangabe in den Einstellungen): 7.140 lose Lebensmittel in `et_foods` (source `bls`, `bls_code`); Grundlebensmittel mit BLS-Gegenstück sind `hidden`
- Open Food Facts: Barcode über `world.openfoodfacts.org/api/v2/product/…`, Suche über `search.openfoodfacts.org`
- Nach Änderungen an `app.js`/`style.css` die `?v=` Nummer in `index.html` erhöhen (Cache am iPhone)
