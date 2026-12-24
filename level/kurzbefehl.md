# Kurzbefehl „Health → Level“

Liest Schlaf, HRV und Ruhepuls aus Apple Health und schickt sie an Level.
Die Auswertung (Tage, Überschneidungen, Schnitt) macht der Server, der Kurzbefehl schickt nur Rohdaten.

---

## Teil 1: Kurzbefehl bauen

In der Kurzbefehle-App: **„+“**, oben den Namen auf **`Health → Level`** setzen.
Der Name muss genau so heißen (mit Pfeil →), sonst findet der Knopf „↻ Health holen“ in Level ihn nicht.
Den Pfeil kannst du aus dieser Datei kopieren.

### Schritt 1 – Anzahl Tage
- Aktion **„Zahl“** → `3`
- Darunter Aktion **„Variable festlegen“** → Name `Tage`, Wert: *Zahl*

### Schritt 2 – Schlaf
1. Aktion **„Health-Messwerte suchen“**
   - Typ: **Schlafanalyse**
   - „Filter hinzufügen“ → **Startdatum** · **liegt in den letzten** · Variable **Tage** · **Tage**
     (lässt sich keine Variable einsetzen: einfach `3` eintippen)
   - Sortieren nach: Startdatum · Limit: aus
2. Aktion **„Wiederholen mit jedem“** → Eingabe: *Health-Messwerte*
3. Innerhalb der Wiederholung Aktion **„Text“**, Inhalt genau so (ohne Leerzeichen):
   `[Wiederholungsobjekt → Startdatum]|[Wiederholungsobjekt → Enddatum]|[Wiederholungsobjekt → Wert]`
   - Die Variable „Wiederholungsobjekt“ einfügen, antippen und die Eigenschaft wählen (Startdatum / Enddatum / Wert).
   - **Wichtig bei Start- und Enddatum:** Variable antippen → Datumsformat **ISO 8601**, „Zeit einschließen“ an.
   - Die `|` sind senkrechte Striche (Zahlentastatur → #+= → |).
4. Nach „Ende der Wiederholung“: Aktion **„Text kombinieren“** → *Wiederholungsergebnisse* mit **Neue Zeile**
5. Aktion **„Variable festlegen“** → Name `Schlaf`, Wert: *Kombinierter Text*

### Schritt 3 – HRV
Wie Schritt 2, mit diesen Unterschieden:
- Typ: **Herzfrequenzvariabilität**
- Text in der Wiederholung: `[Wiederholungsobjekt → Startdatum]|[Wiederholungsobjekt → Wert]` (Startdatum wieder **ISO 8601**)
- Variable am Ende: `HRV`

### Schritt 4 – Ruhepuls
Wie Schritt 3:
- Typ: **Ruheherzfrequenz**
- Variable am Ende: `Ruhepuls`

### Schritt 5 – an Level schicken
Aktion **„Inhalte von URL abrufen“**:
- URL: `https://reithvwizkydktydpwni.supabase.co/rest/v1/rpc/et_api`
- Methode: **POST**
- Header (zwei Einträge):
  - `apikey` → `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlaXRodndpemt5ZGt0eWRwd25pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MjgyNTQsImV4cCI6MjExMDAwNDI1NH0.qZb4pyBQHPK488Y7YwlhrGdfEDGOIHH_IjQKeF12T0w`
  - `Authorization` → `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlaXRodndpemt5ZGt0eWRwd25pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MjgyNTQsImV4cCI6MjExMDAwNDI1NH0.qZb4pyBQHPK488Y7YwlhrGdfEDGOIHH_IjQKeF12T0w`
- Haupttext anfordern: **JSON**, Einträge:
  - `p_name` · Text · `Markus`
  - `p_pin` · Text · *deine PIN*
  - `p_action` · Text · `health_raw`
  - `p_data` · **Wörterbuch**, darin:
    - `sleep` · Text · Variable *Schlaf*
    - `hrv` · Text · Variable *HRV*
    - `rhr` · Text · Variable *Ruhepuls*
    - `tage` · Zahl · Variable *Tage*

### Schritt 6 – nur zum ersten Test
Aktion **„Ergebnis anzeigen“** → *Inhalte von URL*.
Erwartet wird etwas wie `{"ok": true, "werte": 7, "tage": 2, "heute": {...}}`.
Wenn alles passt, diese Aktion wieder löschen (sonst poppt sie jedes Mal auf).

---

## Teil 2: Erster Lauf – 30 Tage nachholen

1. In Schritt 1 die Zahl auf `30` setzen und den Kurzbefehl einmal starten.
2. Beim ersten Start fragt das iPhone nach Health-Zugriff: **Schlafanalyse, Herzfrequenzvariabilität, Ruheherzfrequenz erlauben.**
3. Das kann ein paar Sekunden dauern (viele Messwerte).
4. Danach die Zahl wieder auf `3` zurück.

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
- **„Name oder PIN falsch“**: PIN in Schritt 5 prüfen.
- **Schlaf fehlt, HRV/Ruhepuls da**: In Schritt 2 das Datumsformat (ISO 8601) bei Start- *und* Enddatum prüfen.
- **Knopf in Level tut nichts**: Name des Kurzbefehls muss exakt `Health → Level` sein.
- Screenshot vom Ergebnis (Schritt 6) an Claude schicken.
