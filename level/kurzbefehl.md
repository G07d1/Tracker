# Kurzbefehl „Health → Level“

Liest Schlaf, HRV und Ruhepuls aus Apple Health und schickt sie an Level.
Die Auswertung (Tage, Überschneidungen, Schnitt) macht der Server, der Kurzbefehl schickt nur Rohdaten.

---

## Teil 1: Kurzbefehl aus Cherri

Quelle: `health-level.cherri` (liegt hier im Ordner `level/`).

1. In der Cherri-App eine neue Datei anlegen und den Inhalt von `health-level.cherri` einfügen.
2. `DEINE_PIN` durch deine PIN ersetzen.
3. App frisch öffnen und **direkt Export** (wie beim Yazino-Kurzbefehl: vorher „Compile“ führt zum Fehler „Duplicate declaration“).
4. Kurzbefehl importieren. Er heißt automatisch **Health → Level** – den Namen so lassen, der Knopf in Level ruft ihn darüber auf.

### Das Einzige von Hand: drei Health-Suchen einstellen
Cherri kann den Filter von „Health-Messwerte suchen“ nicht schreiben. Im Kurzbefehl gibt es drei solche Aktionen – bei jeder:

| Aktion (von oben) | Typ | Filter hinzufügen |
|---|---|---|
| 1. *schlafProben* | **Schlafanalyse** | **Startdatum** · **liegt in den letzten** · **3** · **Tage** |
| 2. *hrvProben* | **Herzfrequenzvariabilität** | **Startdatum** · **liegt in den letzten** · **3** · **Tage** |
| 3. *rhrProben* | **Ruheherzfrequenz** | **Startdatum** · **liegt in den letzten** · **3** · **Tage** |

Statt der **3** kannst du die Variable **tage** einsetzen (Feld antippen → Variable). Dann musst du beim ersten Lauf nur oben die Zahl ändern.

Alles andere (Datumsformat, Zeilen bauen, an Level schicken) ist schon fertig verdrahtet.

---

## Teil 2: Erster Lauf – 30 Tage nachholen

1. Oben im Kurzbefehl die Zahl **3** auf **30** setzen (und bei den drei Filtern auch 30, falls du dort keine Variable eingesetzt hast). Dann einmal starten.
2. Beim ersten Start fragt das iPhone nach Health-Zugriff: **Schlafanalyse, Herzfrequenzvariabilität, Ruheherzfrequenz erlauben.**
3. Das kann ein paar Sekunden dauern (viele Messwerte).
4. Level öffnen – die Werte sollten jetzt da sein.
5. Danach alles wieder auf **3** zurück.

Ab dann hat Level sofort eine Basis für die Erholung.

---

## Teil 3: Automation „Ruhezeit aus“

Kurzbefehle → **Automation** → **„+“**
1. **Fokus** → **Ruhezeit** → **„Bei Deaktivierung“**
2. **Sofort ausführen** wählen, „Bei Ausführung benachrichtigen“ aus
3. **Weiter** → Aktion **„Kurzbefehl ausführen“** → *Health → Level*

Dein Scriptable-Setup schaltet die Ruhezeit passend zur Schicht aus – genau dann holt sich Level die Nacht.

---

## Wenn etwas nicht klappt
- **„Name oder PIN falsch“**: PIN in der Cherri-Datei bzw. in der ersten Text-Aktion prüfen.
- **In Level steht nichts**: Typ und Filter der drei Health-Suchen prüfen.
- **Knopf in Level tut nichts**: Name des Kurzbefehls muss exakt `Health → Level` sein.
- Zum Prüfen: hinter „Inhalte von URL abrufen“ kurz „Ergebnis anzeigen“ einfügen und Screenshot an Claude schicken.
