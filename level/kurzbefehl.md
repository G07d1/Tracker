# Kurzbefehl „Health Level“

Liest Schlaf, HRV und Ruhepuls aus Apple Health und schickt sie an Level.
Die Auswertung (Tage, Überschneidungen, Schnitt) macht der Server, der Kurzbefehl schickt nur Rohdaten.

---

> **Stand Dez. 2026:** `health-level.cherri` arbeitet ohne Schleifen. Typ und Zeitraum der fünf Suchen sind schon in der Datei hinterlegt
> (Schlaf/HRV/Ruhepuls 3 Tage, aktive Energie 14 Tage nach Tag gruppiert in kcal, Herzfrequenz 2 Tage). Nach dem Import nur PIN eintragen und kurz prüfen.
> Felder an den Server: sleep_s/sleep_e/sleep_v, hrv_t/hrv_v, rhr_t/rhr_v, active_t/active_v, hr_t/hr_v (je eine Zeile pro Messung).

## Teil 1: Kurzbefehl aus Cherri

Quelle: `health-level.cherri` (liegt hier im Ordner `level/`).

1. In der Cherri-App eine neue Datei anlegen und den Inhalt von `health-level.cherri` einfügen.
2. `DEINE_PIN` durch deine PIN ersetzen.
3. App frisch öffnen und **direkt Export** (wie beim Yazino-Kurzbefehl: vorher „Compile“ führt zum Fehler „Duplicate declaration“).
4. Kurzbefehl importieren. Er heißt automatisch **Health Level** – den Namen so lassen, der Knopf in Level ruft ihn darüber auf.

### Das Einzige von Hand: fünfmal den Typ wählen
Cherri kann den Typ von „Health-Messungen suchen“ nicht setzen. Im Kurzbefehl gibt es fünf solche Aktionen.
Bei jeder: auf **„Typ ist Steps“** tippen und den Typ auswählen. Den Rest (Startdatum, Neueste zuerst, Beschränken) so lassen.

| Aktion (von oben) | Typ | zusätzlich |
|---|---|---|
| 1. *schlafProben* | **Schlaf** | – |
| 2. *hrvProben* | **Herzfrequenzvariabilität** | Startdatum letzte **60 Tage**, Beschränken **aus** |
| 3. *rhrProben* | **Ruheherzfrequenz** | Startdatum letzte **60 Tage**, Beschränken **aus** |
| 4. *aktivProben* | **Aktive Energie** | Gruppieren nach **Tag**, Einheit **kcal**, Startdatum „letzten **14** Tage“, **Beschränken aus** |
| 5. *ruheProben* | **Herzfrequenz** | Gruppieren **ohne**, **kein** Wert-Filter (sonst kommt nichts), Startdatum „letzten **1** Tag“ (= heute + gestern), **Beschränken aus**. Ohne Schleife: danach *Details abrufen* (Startdatum) → *Text kombinieren* (neue Zeilen) → Variable **hrZeit**, dasselbe mit Wert → **hrWert**; im Wörterbuch **hr_t** = hrZeit, **hr_v** = hrWert (Nacht-Ruhepuls) |

Kein Datumsfilter nötig: Der Kurzbefehl nimmt automatisch die neuesten Einträge (ca. 2 Wochen), der Server wertet aus.
Die Aktionen „Variable probe auf Objekt wiederholen festlegen“ sind von Cherri und dürfen bleiben.

Beim ersten Start fragt das iPhone nach Health-Zugriff: alles erlauben. Danach Level öffnen – die Werte sollten da sein.

---

## Teil 3: Automation „Ruhezeit aus“

Kurzbefehle → **Automation** → **„+“**
1. **Fokus** → **Ruhezeit** → **„Bei Deaktivierung“**
2. **Sofort ausführen** wählen, „Bei Ausführung benachrichtigen“ aus
3. **Weiter** → Aktion **„Kurzbefehl ausführen“** → *Health Level*

Dein Scriptable-Setup schaltet die Ruhezeit passend zur Schicht aus – genau dann holt sich Level die Nacht.

---

## Wenn etwas nicht klappt
- **„Name oder PIN falsch“**: PIN in der Cherri-Datei bzw. in der ersten Text-Aktion prüfen.
- **In Level steht nichts**: Typ und Filter der drei Health-Suchen prüfen.
- **Knopf in Level tut nichts**: Name des Kurzbefehls muss exakt `Health Level` sein.
- Zum Prüfen: hinter „Inhalte von URL abrufen“ kurz „Ergebnis anzeigen“ einfügen und Screenshot an Claude schicken.

---

## Zweiter Kurzbefehl „Körper Level“ (Gewicht + Taillenumfang)
Gewicht und Bauchumfang trägst du in **Health** ein; dieser Kurzbefehl schickt sie an Level. Er läuft am Ende von „Health Level“ mit – also bei ↻, um 12 Uhr und bei „Schlafen aus“.

1. `koerper-level.cherri` in Cherri einfügen, `DEINE_PIN` durch deine PIN ersetzen, exportieren.
2. Bei den zwei „Health-Messungen suchen“ einstellen:

| Aktion (von oben) | Typ | zusätzlich |
|---|---|---|
| 1. *gewProben* | **Gewicht** | Einheit **kg**, Startdatum „letzten **60** Tage“, **nicht** gruppieren, Beschränken aus |
| 2. *bauchProben* | **Taillenumfang** | Einheit **cm**, Startdatum „letzten **60** Tage“, **nicht** gruppieren, Beschränken aus |

3. Im Kurzbefehl **„Health Level“** ganz unten eine Aktion **„Kurzbefehl ausführen“** → **„Körper Level“** anhängen.
