# Tracker

Persönliche Tracker-Apps (Web-Apps fürs iPhone, GitHub Pages + Supabase).

- `ernaehrung/` – Yazi-No, schlanker Ernährungstracker: Gestern/Heute/Morgen, Makros, Wasser,
  gemeinsame Lebensmittel-Datenbank (eigene Einträge, Barcode-Scan, Open Food Facts)
  und gemeinsame Rezepte mit Restbestand.

Datenbank: Supabase-Tabellen mit Prefix `et_`, Zugriff nur über die Funktion `et_api` (Name + PIN).
