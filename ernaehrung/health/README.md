# Yazi-No → Apple Health

Kurzbefehl, der die Tagessummen vom Vortag (kcal, Protein, KH, Fett, Zucker, Wasser, Ballaststoffe) nach Health schreibt.

- Quelle: `yazino-health.cherri` (Cherri-App am iPhone). `DEINE_PIN` durch die PIN ersetzen.
- In Cherri: App frisch öffnen und **direkt Export** (Compile vorher löst einen Fehler „Duplicate declaration“ aus).
- Nach dem Import: bei kcal → **Nahrungsenergie** und bei Zucker → Typ über die Suche „zucker“ von Hand wählen; Ballaststoffe prüfen.
- Automationen: täglich 0:05 und 12:00, „Sofort ausführen“, Aktion „Kurzbefehl ausführen“.
- Ablauf: `health_export` liefert nur Neues (Differenz zum schon Übertragenen); erst `health_confirm` am Ende hakt ab.
