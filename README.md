# Tracker

Persönliche Tracker-Apps (Web-Apps fürs iPhone, GitHub Pages + Supabase).

- `index.html`, `start.js`, `start.css` – Cockpit (Startseite): Level-Banner (Erholung/Schlaf), Kacheln Yazino und Training (bald),
  Schnellknöpfe Essen/Wasser. Login wird mit Yazino geteilt.

- `ernaehrung/` – Yazino, schlanker Ernährungstracker: Gestern/Heute/Morgen, Makros, Wasser,
  gemeinsame Lebensmittel-Datenbank (eigene Einträge, Barcode-Scan, Open Food Facts)
  und gemeinsame Rezepte mit Restbestand.

Datenbank: Supabase-Tabellen mit Prefix `et_`, Zugriff nur über die Funktion `et_api` (Name + PIN).
