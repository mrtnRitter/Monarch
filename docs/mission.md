# Mission – monarch

Fahrplan ab v0.28.0. Je Release: Ziel, Entscheidungen, offene Fragen, Abnahme durch Martin. Ein Chat pro Release; den Stand eines laufenden Releases halten `.agent/tasks.md` und diese Datei.

Status: `geplant` (Fragen offen) · `bereit` (alles entschieden, kann starten) · `in Arbeit` · `umgesetzt` (wartet auf Deine Abnahme) · `abgenommen` · `geparkt`. Offene Fragen sind durchnummeriert (F1, F2, …); eine Antwort wie „F8: a" reicht. Beantwortete Fragen werden zu Entscheidungen.

## Übersicht

| Release | Thema | Voraussetzung | Review | Status |
|---|---|---|---|---|
| 0.28.0 | Großer Lauf mit Fortschrittsleiste (bisher 0.34.0, 0.35.0) | – | B | in Arbeit |
| 0.29.0 | Chat entschlacken, Statusleiste, offizielle Rückfragen (bisher 0.28.0) | – | A, Karten B | bereit |
| 0.30.0 | Fortsetzen nach Neustart (bisher 0.29.0) | 0.28.0 | B | bereit |
| 0.31.0 | Agenten aufräumen (bisher 0.30.0) | – | A | bereit |
| 0.32.0 | Repos und Arbeitsbereich (bisher 0.31.0) | 0.30.0 | B | bereit |
| 0.33.0 | Einstellungen aufräumen (bisher 0.32.0) | 0.32.0 | A | bereit |
| 0.34.0 | Dateien löschen und umbenennen, Relay-Warnungen (bisher 0.33.0) | 0.29.0 | B | bereit |
| 0.35.0 | Private Repos (bisher 0.36.0) | – | B | bereit |
| 0.36.0 | Screenshots einfügen und ansehen (bisher 0.37.0) | – | A, Upload B | bereit |
| 0.37.0 | Nachrichten während eines Laufs (bisher 0.38.0) | 0.29.0 | B | bereit |
| 0.38.0 | Oberfläche auf Deutsch | 0.37.0 | A | bereit |

**Reihenfolge:** 0.28.0 läuft in einem normalen Chat. Danach installierst Du die neue Version und übernimmst die geänderten Skills in awork; dann setzt ein Großer Lauf 0.29.0 – 0.38.0 um, sobald alle `bereit` sind.

## Übergreifend

**Regeln** (gelten ab sofort; mit 0.31.0 in den Skills)
- **Abnahme durch Martin** prüft, wie sich etwas anfühlt: Reaktion, verständliche Beschriftung, Layout (nichts sprengt es), klare Klickwege, sortierte Konzepte. Ob eine Funktion tut, was sie soll, belegen die Tests.
- **UI-Regeln:** Bei größeren Anwendungen, besonders mit UI, werden UI- und UX-Regeln vor dem ersten UI-Paket festgelegt; der Hauptagent fragt mindestens einmal danach. Ist unklar, ob eine Anwendung „größer" ist, fragt er.
- **Mockup:** `docs/ui-mockup.html` ist abgenommen und die Vorlage für jedes UI-Paket; was es nicht zeigt, legen die Entscheidungen des Releases fest.
- **Die Mission hält nur Offenes:** Abgenommene Releases und verworfene Ideen werden entfernt; die Git-Historie reicht.

**UI-Regeln** (F19): `docs/ui-rules.md`, abgeleitet aus dem heutigen Stand und dem Mockup; alles, was der Nutzer sieht, ist Deutsch; intern bleibt Englisch (Umstellung des Bestands: 0.38.0). Du nimmst sie mit 0.28.0 ab; danach gilt sie für jedes UI-Paket.

## 0.28.0 – Großer Lauf mit Fortschrittsleiste (bisher 0.34.0, 0.35.0)

**Ziel:** Stehen alle offenen Releases auf `bereit`, setzt monarch sie ohne Dich nacheinander um, jeden in einem eigenen Chat, damit der Kontext klein bleibt. Eine Fortschrittsleiste zeigt jederzeit, wo ein Lauf steht. Dieser Release selbst läuft noch in einem normalen Chat.

**Technik:** Ein Großer Lauf arbeitet mit der monarch-Version und den Skills, die bei seinem Start gelten; was er an monarch ändert, wirkt erst nach Installation bzw. Übernahme der Skills in awork. Darum legt dieser Release die Dateien und Tabellen fest, die der Lauf liest (bisher Teil von 0.30.0), und kein späterer Release ändert sie.

**Entscheidungen – Projektstruktur** (bisher 0.30.0)
1. `.agent/` für Arbeitsdateien, versioniert (F5); `.monarch/` bleibt lokal und ignoriert. `.agent/tasks.md` hat einen festen Tabellenvertrag: Spalten `ID | Paket | Dateien | Abhängig von | Modus | Review | Status`, Statuswörter `offen`, `läuft (<id>)`, `Prüfung`, `fertig`, `geparkt`.
2. `docs/mission.md` ersetzt `docs/mission-log.md`: geplante Releases, Abnahme durch Martin, Notizen, Rückfragen; nur Offenes (siehe „Übergreifend"). Die Übersichtstabelle hat einen festen Vertrag: Spalten `Release | Thema | Voraussetzung | Review | Status`; der Status beginnt mit einem Statuswort aus dem Kopf dieses Logs, danach darf ` – <Hinweis>` folgen; die Voraussetzung ist `–` oder eine kommagetrennte Liste von Releases. `docs/spec.md` bleibt der Vertrag.
3. **Aufräumregel** (F5): `.agent/` enthält nur den laufenden Release. Bei dessen Abschluss überträgt der Hauptagent bleibende Entscheidungen in `docs/spec.md`, Konventionen in `AGENTS.md` und Offenes in `docs/mission.md` und leert `.agent/tasks.md`. Ältere Stände gibt es nur in der Git-Historie.
4. Gemeinsam umstellen: beide Skills, `.gitignore`-Template, README, Pfad der Taskliste im Code. Eine vorhandene `.monarch/tasks.md` übernimmt monarch einmalig nach `.agent/tasks.md`; diesen Log benennt der Hauptagent in `docs/mission.md` um.

**Entscheidungen – Fortschrittsleiste** (bisher 0.34.0; Gestaltung wie im Mockup)
5. Ein schmaler Balken (22 px) über der Linie, mit der die Eingabehöhe verändert wird. Im Release-Lauf erscheint er ab 3 Paketen in der Taskliste und dem ersten Spawn und verschwindet nach `stopzilla`; im Großen Lauf steht er vom Start bis zum Ende, auch bei kleinen Releases.
6. Ein Schritt ist ein Paket `T<n>` (F14). Status als Icon: Kreis `offen`, Dreieck `läuft`, Lupe `Prüfung`, Haken `fertig`, Pause `geparkt`; Farben nur aus Theme-Variablen.
7. **Inhalt:** links die Pakete, rechts `fertig/gesamt · Laufzeit · ETA`, ganz rechts ein Pfeil; ein 2 px hoher Strich am unteren Rand zeigt den Anteil fertiger Pakete. Beispiel: `✓ T4 · ▶ T5 Relay-Diff – minizilla_3 4:12 · ▶ T6 … · ○ T7 · ○ T8 | 4/12 · 23 min · ETA ~35 min`.
8. **Großer Lauf: ein Balken** (F20): vorn die Nummer des laufenden Releases, bei einer Blockade mit Pause-Icon in Warnfarbe; dahinter dessen Pakete, rechts `4/12 · Lauf 1/9 · Laufzeit · ETA` des Großen Laufs; der Strich zeigt den Anteil des ganzen Laufs. Hat der laufende Release noch keine Taskliste, stehen dort nur Nummer und Lauf-Angaben.
9. **Platz:** Immer sichtbar sind die laufenden und geprüften Pakete, dazu das vorherige und das nächste. Wird es eng, kürzt die Leiste in dieser Reihenfolge: Namen weiterer laufender Pakete (`T6 …`), Name des ersten, Laufzeit rechts, vorheriges Paket, im Großen Lauf zuletzt `Lauf …`. Bei mehr Platz kommen zuerst weitere künftige, dann frühere Pakete dazu. Jedes Element hat einen Tooltip mit allen Angaben.
10. **Aufklappen:** Ein Klick (oder Enter) auf den Balken öffnet darüber eine Liste: im Release-Lauf alle Pakete, im Großen Lauf alle Releases. Jede Zeile mit Inhalt klappt einzeln auf und zu (Pfeil davor; Klick, Enter, Leertaste): ein Release zeigt seine Pakete, ein Paket seine Co-Agenten mit Rolle (Worker, Review, Contract), Status und Dauer bzw. laufender Zeit. Beim Öffnen ist nur der laufende Release aufgeklappt; Releases ohne Taskliste haben keinen Pfeil. Zeilen: Status, ID, Name, Agent bzw. Paketzahl, Dauer; darunter eine Legende der Icons. Höchstens 45 % der Fensterhöhe, sonst scrollbar; Auf- und Zuklappen und neue Daten verschieben die Liste nicht. Erneuter Klick auf den Balken oder Esc schließt.
11. **Datenquellen:** die Taskliste für alle Pakete sowie `fertig` und `geparkt`; die Zeile `TASK: T<n>` im Spawn-Briefing ordnet Co-Agenten den Paketen zu; `läuft` und `Prüfung` leitet monarch aus `ROLE:` ab (Worker: `läuft`, Review und Contract: `Prüfung`), die feste Abfolge je Paket wie bei einer Lane in Wave Factory. Zeiten misst monarch selbst an Spawn und Antwort. Weil `.agent/tasks.md` beim Abschluss geleert wird, hält monarch Pakete, Co-Agenten und Zeiten fertiger Releases eines Großen Laufs in `.monarch/bigrun.json`.
12. **ETA** des Releases: Median der fertigen Paketdauern × offene Pakete ÷ durchschnittliche Zahl gleichzeitig arbeitender Worker (gemessen, mindestens 1), ab 2 fertigen Paketen. Des Großen Laufs: Rest des laufenden Releases + Median der fertigen Release-Dauern × offene Releases, ab einem fertigen Release. Vorher `ETA –`; beide auf 5 min gerundet.
13. Die Anzeige ist optionale Arbeit: Sie läuft entkoppelt und hält Relay, Stopp und Abschluss nie auf.

**Entscheidungen – Großer Lauf** (bisher 0.35.0)
14. **Vorschlag:** Stehen nach einer Aktualisierung von `docs/mission.md` alle nicht abgenommenen Releases auf `bereit`, gibt der Hauptagent `### ORCA: bigrun` aus. monarch zeigt dazu eine Karte in der Bauart der heutigen Rückfragekarte: „Großer Lauf: <n> Releases nacheinander umsetzen (<erster> – <letzter>)?", darunter „Jeder Release bekommt einen eigenen Chat. Anhalten: monarch: Stop big run", Knöpfe **Starten** / **Später**. Jederzeit auch über `monarch: Start big run`.
15. **Umfang:** alle Releases mit `bereit` in Tabellenreihenfolge; `umgesetzt`, `abgenommen` und `geparkt` überspringt der Lauf. Steht ein Release auf `geplant` oder `in Arbeit`, nennt monarch ihn und startet nicht.
16. **Ablauf, zunächst linear:** je Release ein neuer Chat mit demselben Hauptagenten und Repo im selben Chatbereich; der vorige wandert in die History. Die erste Nachricht ist ein fester Auftrag: „Großer Lauf: Setze Release <x> laut `docs/mission.md` um. Frag nur bei einer Blockade." Ein Release startet erst, wenn seine Voraussetzungen `umgesetzt` oder `abgenommen` sind, sonst hält der Lauf an. Der Hauptagent setzt den Release zu Beginn auf `in Arbeit` und in der Antwort mit `commit` und `stopzilla` auf `umgesetzt`.
17. **Weiter oder Blockade:** Ist der Hauptagent fertig und arbeitet kein Co-Agent mehr, liest monarch die Übersichtstabelle: Steht der Release auf `umgesetzt`, startet der nächste. Sonst, und sobald der Hauptagent auf Dich wartet (Rückfrage, Freigabe), hält der Lauf an: Pause-Icon am Release und einmal eine VS-Code-Benachrichtigung mit **Zum Chat**. Nach Deiner Antwort läuft er von selbst weiter.
18. **Anhalten:** `monarch: Stop big run` hält nach dem laufenden Release an. **Stop** im Chat stoppt wie heute nur den Agenten dieses Chats und hält damit auch den Lauf an.
19. **Neustart:** monarch merkt sich den Lauf in `.monarch/bigrun.json` (Releases, Chats, Pakete, Zeiten). Nach einem Neustart von VS Code ist der Lauf angehalten; eine Benachrichtigung bietet **Fortsetzen** (ebenso `monarch: Start big run`). Dann stoppt monarch Agent und Co-Agenten des unterbrochenen Chats wie `stopzilla` und startet den Release in einem neuen Chat: „Großer Lauf: Setze Release <x> laut `docs/mission.md` fort. Der vorige Chat wurde unterbrochen; nicht übernommene Lieferungen fehlen. Gleiche `.agent/tasks.md` mit dem Repo ab." Nahtlos im selben Chat geht es ab 0.30.0.
20. Mehrere Hauptagenten parallel: eigenes Thema (siehe Notizen).

**Nach der Umsetzung:** neue monarch-Version installieren und die geänderten Skills in awork übernehmen; danach den Großen Lauf starten.

**Abnahme durch Martin** (Leiste und Lauf im ersten Großen Lauf)
- Neues Repo mit monarch: `.agent/tasks.md` und `docs/mission.md` liegen dort, wo man sie sucht.
- Leiste: fühlt sich an wie im Mockup, aktualisiert sich ohne Springen, das ETA wirkt plausibel; ein kleiner Release-Lauf außerhalb des Großen Laufs zeigt keinen Balken.
- Liste: Releases und Pakete klappen einzeln auf und zu, ohne dass etwas springt.
- Schmales Chatfenster: Nichts sprengt das Layout, das Wichtigste bleibt lesbar.
- Vorschlagskarte: sofort klar, was startet und wie man es anhält.
- Lauf ohne Eingriff: Chats wechseln von selbst; man sieht jederzeit, welcher Release läuft und wie weit der Lauf ist.
- Blockade: fällt auf, auch wenn man nicht hinschaut; nach der Antwort geht es ohne weiteren Klick weiter.

## 0.29.0 – Chat entschlacken, Statusleiste, offizielle Rückfragen (bisher 0.28.0)

**Ziel:** Im Chat steht nur, was Martin lesen muss. Rückfragen und Freigaben laufen über den offiziellen awork-Weg.

**Entscheidungen**
1. **Ablagebereich beim Verschieben:** Das Ziel gilt, sobald der Zeiger das andere Chatfenster erreicht. Heute erst ein Drittel hinein (`vscode/media/chat_layout.js`, `drag_target(…, fraction = 1 / 3)`).
2. **Zwischenmeldungen ausblenden:** Antworten ohne eigenen Text (nur ORCA-Blöcke, Befehls- und Dateiliste wie `Commands: spawn ×2 · Files: …`) erscheinen nicht als Blase, sondern als Schritt in der Schrittzeile, z. B. `Agent: spawn ×2 · 3 Dateien`; die Dateilinks stehen in den aufgeklappten Schritten. Sichtbar bleiben Beschlüsse, eigene Entscheidungen, Rückfragen, normale Chatnachrichten, Relay- und Agent-Schritte sowie Warn- und Fehlerboxen. Ihre Credits zählen weiter.
3. **Statusleiste über dem Eingabefeld** (ersetzt `Chat …`, `Co-Credits …`, `Co-Agenten …`): Kürzel mit ausgeschriebenem Tooltip, Aussehen wie im Mockup.
   - `C: <Summe> · <Agent> · <Minis>` – nur Zahlen, ohne `c`; Tooltip am Kürzel „Credits dieses Chats: gesamt · Agent · Minis", je Zahl „Credits gesamt", „Agent-Credits", „Mini-Credits".
   - `M: <n>` – nur die gerade arbeitenden Co-Agenten; Tooltip „Minis: gerade arbeitende Co-Agenten".
   - `K: <n> %` – `contextWindowUsageRatio` des Hauptagenten-Threads (`GET /agents/threads/{threadId}`), ab 80 % in Warnfarbe (F15); Tooltip „Kontext: belegter Kontext des Hauptagenten".
   - `R: <n> %` – Restzeit des Credit-Zeitraums (Entscheidung 4); Tooltip „Restzeit: noch <t> von <n> Tagen im Credit-Zeitraum (bis einschließlich <Datum>)".
   - Im schmalen Fenster kürzt sich zuerst der Agentenname daneben; die Angaben brechen erst um, wenn er ganz gekürzt ist.
   - `labels` in `monarch.agents` entfällt samt `stop`; die Texte sind fest.
4. **Restzeit** (Behelf, bis awork den Credit-Verbrauch per API liefert): neue Einstellung `monarch.creditResetDay`, der Tag im Monat, an dem die Credits zurückgesetzt werden (ganze Zahl 1–31; Standard 0 = aus, dann kein `R`). Der Zeitraum läuft vom Tag nach dem vorigen Reset-Tag bis einschließlich Reset-Tag; hat ein Monat diesen Tag nicht, gilt sein letzter Tag. `R` = verbleibende Tage, heute und Reset-Tag eingeschlossen, ÷ Tage des Zeitraums, auf ganze Prozent gerundet; der Wert wechselt um Mitternacht ohne Neustart. Beispiel Reset-Tag 15: am 10. 1. noch 6 von 31 Tagen = `R: 19 %`, am 15. 1. `R: 3 %`, am 16. 1. `R: 100 %`.
5. **Rückfragen über den offiziellen Weg:** `GET /agents/threads/{threadId}` liefert bei `status: "approval_waiting"` `pendingUserQuestion` (`toolCallId`, `userQuestion.question`, `options`, `allowCustomText`, `questions[]` mit `multiSelect`). Antwort: `POST /agents/threads/{threadId}/messages` mit `answerToInterruptId` = `toolCallId`. Der Umweg über die Run-Events entfällt (`vscode/src/session.js`: `_is_question`, `pending_question`). Die Karte kann mehrere Fragen, Mehrfachauswahl und Freitext; der Antworttext hat je Frage eine Zeile `<Frage>: <Antwort>`.
6. **Freigabekarten** (F1): `pendingBatchConfirmation` wird eine Karte in der Bauart der Rückfragekarte mit `confirmationDetails.confirmationQuestionDe` und den Knöpfen `confirmButtonTextDe` / `cancelButtonTextDe` (ohne Angabe „Freigeben" / „Ablehnen"). Antwort mit `answerToInterruptId` = `confirmationId` und dem Knopftext als `content`. `choices` (z. B. „Immer erlauben"), `formFields` sowie Karten für Konnektoren oder Zugangsdaten bietet monarch nicht an; dort zeigt die Karte den Hinweis, in awork zu antworten.

**Technik:** Die API-Doku legt den Antworttext für Freigeben / Ablehnen nicht fest. Erkennt awork den Knopftext nicht, bleibt die Freigabe unentschieden: Nichts wird ausgeführt, der Agent fragt neu.

**Abnahme durch Martin**
- Chat am Repo-Knopf ziehen: Das Ziel wechselt, sobald der Zeiger im Nachbarchat ist; die Markierung ist eindeutig.
- Lauf mit Minis: Der Verlauf bleibt ruhig, die Schrittzeile ist verständlich, nichts Wichtiges fehlt.
- Statusleiste: auf einen Blick lesbar, Tooltips klar, auch im schmalen Chatfenster sauber; `R` passt zu Deinem Abrechnungszeitraum.
- Rückfrage- und Freigabekarte (der Hauptagent löst beide einmal harmlos aus): klar, was jeder Knopf tut; der Klick reagiert sofort; danach zeigt die Karte die Antwort.

## 0.30.0 – Fortsetzen nach Neustart (bisher 0.29.0)

**Ziel:** Nach einem Neustart von VS Code oder **Reload Window** verbinden sich laufende Chats neu und arbeiten weiter. Heute bricht es hart ab.

**Ausgangslage**
- Gespeichert je Chat: Thread, bereitgehaltene Dateien als `{path: {from, url}}`, Job mit Co-Agenten, Zähler (`vscode/src/session.js`, Chat-Defaults).
- Nur im Speicher: Inhalte der bereitgehaltenen Dateien, Polling, Wartestellen, wartende `AFTER:`-Spawns, Relay-Zeit.
- Offene Chatbereiche werden nicht wiederhergestellt; jedes neue Fenster startet mit einem neuen Chat.
- Hauptagent und Co-Agenten laufen in awork weiter, auch wenn VS Code geschlossen ist.

**Entscheidungen**
1. Offene Chatbereiche wiederherstellen: Reihenfolge, Breiten, aktiver Chat.
2. Für jeden Chat mit laufendem Agenten oder offenem Job das Warten wieder aufnehmen: Hauptagent, arbeitende Co-Agenten, wartende `AFTER:`-Spawns.
3. Antworten, die während der Pause fertig wurden, genau einmal und wie gewohnt verarbeiten (F3): eigene Dateien schreiben, ORCA-Befehle ausführen, Relay.
4. Bereitgehaltene Dateien beim Bereithalten sofort lokal unter `.monarch/` sichern, nicht nur ihren Link (ob awork-Downloadlinks ablaufen, ist ungeprüft).
5. Je Thread die zuletzt verarbeitete Nachricht dauerhaft merken, damit nichts doppelt ausgeführt oder gespawnt wird.
6. Relay-Zeit und Laufzeit aus gespeicherten Zeitstempeln weiterrechnen.
7. Neuer Schritt `Relay: resumed after restart (<n> co-agents)`.
8. **Großer Lauf:** läuft nach dem Neustart im selben Chat weiter, statt anzuhalten (0.28.0).

**Abnahme durch Martin**
- VS Code während eines Laufs mit Minis schließen und nach 2 min öffnen: Die Chats stehen wie verlassen da, und man sieht sofort, dass der Lauf weitergeht.
- Dasselbe mit **Reload Window**, während der Hauptagent arbeitet: kein Zwischenzustand, der nach Fehler aussieht.
- Dasselbe während eines Großen Laufs: Er geht ohne Klick weiter.

## 0.31.0 – Agenten aufräumen (bisher 0.30.0)

**Ziel:** Jede Regel steht genau einmal; Agenten und Doku passen zusammen. Die Projektstruktur (`.agent/`, `docs/mission.md`) kommt schon mit 0.28.0.

**Entscheidungen**
1. `AGENTS.md` bleibt im Repo-Root (F6); monarch hängt sie weiter jedem Spawn an.
2. Die Regeln aus „Übergreifend" kommen in den Skill `monarch-main-agent`.
3. **Paketkette** (aus den Lanes von Wave Factory): Worker, Reviewer und bei Stufe B der Contract-Agent werden in einer Antwort per `AFTER:` ausgegeben; der Hauptagent wacht erst zur Sachprüfung oder bei einer Blockade auf.
4. **Agenten aufräumen** nach der Analyse von Q (F4; 9 Dokumente, Stand 4. 12. 2026):
   - Jede Regel steht genau einmal: gemeinsame Co-Agent-Regeln nur im Skill `monarch-co-agent`, Rollenregeln nur in `zillas/<rolle>.md`, Hauptagent-Regeln nur im Skill `monarch-main-agent`. `codezilla.md` behält Rolle, Freigaben und Codingstil; die Freigaben als eine Übersicht „Auftrag → erlaubter Schritt → nötige Freigabe"; ein kurzer Satz, wenn eine Datei nur bereitgehalten ist oder ein Pflichtnachweis fehlt.
   - Einheitlich „nicht bewertet": Fehlen Eingaben oder Pflichtprüfungen, antworten Review, Contract und Integration mit `STATUS: blocked` und `VERDICT: not_assessed` bzw. `RESULT: not_assessed` statt `fail`. Ein Timeout ist kein `pass`; ein Teiltest ist kein Gesamturteil (Integration nennt geprüften Umfang und Urteil getrennt).
   - Nach einer eigenen Korrektur laufen die betroffenen Prüfungen erneut; `pass` gilt nur für die korrigierte Fassung (Review, Integration).
   - `STATUS: blocked` nennt einen festen Grund: `BLOCKED: role | input | access | budget | decision`.
   - Ohne `MODE:` gilt `plan-first`.
   - Testumgebung: Das Setup aus `AGENTS.md` hat Vorrang vor der pytest-Installationszeile. Reine Textänderungen brauchen keinen Testlauf; geänderte Setup- oder Testbefehle werden einmal geprüft.
   - Belege: die maßgebliche Definition lesen, ein Suchtreffer reicht nicht; Unklares benennen statt raten (Doc, Scout).
   - Scout: Reicht das Zeilenlimit nicht, zuerst die entscheidenden Fundstellen, Offenes markieren und einen engeren Auftrag vorschlagen, statt still zu kürzen.
   - Test: beim Aufteilen von Tests alte und neue Test-IDs einander zuordnen.
   - Integration: Migrationen nur gegen eine temporäre lokale Datenbank mit künstlichen Daten, sonst stoppen.
   - Ausstattung der Rollen-Agenten in awork: awork-Zugriff und Websuche aus; ScoutZilla behält die Websuche.
5. Doku angleichen: Die README nennt heute `skills/<name>/SKILL.md` und nur `codezilla.md` und `minizilla.md`; im Repo liegen `skills/<name>_skill.md` und neun Prompts (je Rolle einer, `finzilla.md` = `integration`, `speczilla.md` = `contract`). Das README-Setup führt durch alle Rollen-Agenten.

**Abnahme durch Martin**
- README-Setup: Ein Kollege kommt ohne Rückfrage durch alle Rollen-Agenten.

## 0.32.0 – Repos und Arbeitsbereich (bisher 0.31.0)

**Ziel:** Martin muss sich nie um Arbeitsbereiche kümmern.

**Ausgangslage:** Heute wird ein Einzelordner-Fenster zu einem unbenannten Arbeitsbereich; monarch fragt vorher und erlaubt es nur ohne laufende Arbeit, weil VS Code dabei die Erweiterung neu startet. Das gilt auch, wenn sich der erste Ordner eines Arbeitsbereichs ändert. Ohne 0.30.0 bricht dabei jeder Lauf ab.

**Entscheidungen**
1. Wird ein weiteres Repo gewählt, legt monarch ohne Dialog den Arbeitsbereich `monarch.code-workspace` unter `~/.monarch/workspaces/` an (F7), öffnet ihn und hält ihn aktuell; danach pflegt VS Code die Ordnerliste selbst in der Datei.
2. `monarch.reposRoot` entfällt. Die Repo-Liste bekommt **Öffnen …** (Ordnerdialog), ✕ neben jedem Repo und den Bereich **Letzte** mit den letzten 10 Repos (Klick öffnet und fügt hinzu).
3. ✕ schließt das Repo, entfernt es aus dem Arbeitsbereich und schließt seine offenen Chats; sie bleiben in der History (F9). ✕ ist gesperrt, solange ein Chat dieses Repos arbeitet oder Dateien bereithält; auf dem ersten Repo geht es nur ohne laufende Arbeit, sonst kommt ein kurzer Hinweis.
4. Neue Repos immer hinten anfügen.
5. **Letzte** global speichern; nicht mehr vorhandene Ordner ausblenden.

6. **Ein Arbeitsbereich für alles** (F8): `~/.monarch/workspaces/monarch.code-workspace`. Holst Du in einem zweiten VS-Code-Fenster ein Repo dazu, fügt monarch es dem einen Arbeitsbereich hinzu und holt dessen Fenster nach vorn; zwei monarch-Arbeitsbereiche gleichzeitig gibt es nicht.

**Abnahme durch Martin**
- Im Einzelordner-Fenster ein zweites Repo wählen: kein Dialog, kein spürbarer Abbruch; ein laufender Chat arbeitet sichtbar weiter.
- Repo-Liste: **Öffnen …**, ✕ und **Letzte** sind ohne Erklärung verständlich; nach einem Neustart steht derselbe Arbeitsbereich da.

## 0.33.0 – Einstellungen aufräumen (bisher 0.32.0)

**Ziel:** Alles in der normalen Einstellungsoberfläche, ohne JSON, und nur Einstellungen, die man wirklich ändert.

**Entscheidungen**
1. Eine Crew (F10): Agenten als einzelne Textfelder `monarch.agent` (Hauptagent), `monarch.coAgent` (Standard-Co-Agent) und je Rolle `monarch.roles.code`, `.debug`, `.test`, `.review`, `.contract`, `.integration`, `.doc`, `.scout`. Jedes Feld nimmt die Adresse des Agenten aus der awork-Web-App oder seine ID; monarch liest die ID heraus und zeigt den Namen aus awork. Ein vorhandenes `monarch.agents` übernimmt monarch einmalig.
2. Spawn mit nicht eingerichteter Rolle: `code` und `review` laufen beim Standard-Co-Agenten; alle anderen Rollen lehnt monarch sofort mit Hinweis ab. Heute schickt monarch sie an MiniZilla, die sie mit `STATUS: blocked` zurückgibt.
3. Entfallene Einstellungen werden ganz gestrichen (F11). Von heute 21 Einstellungen bleiben 7 plus die Agentenfelder, dazu kommt `creditResetDay` aus 0.29.0:

| Einstellung | Entscheidung | Grund |
|---|---|---|
| `clientId`, `redirectPort` | bleiben | nur bei abweichender awork-Einrichtung oder Portkonflikt |
| `autoCommit`, `relayTimeout` | bleiben | echte Arbeitsweise |
| `notesPosition`, `actionBarPosition`, `newChatPosition` | bleiben | Layout nach Geschmack |
| `creditResetDay` | bleibt | neu mit 0.29.0, Behelf für die Restzeit, bis awork den Verbrauch liefert |
| `agents` | ersetzt | durch die Agentenfelder; `labels` schon mit 0.29.0 weg |
| `agentFilter` | entfällt | Model-Menü zeigt eigene Agenten zuerst, die übrigen darunter |
| `apiBaseUrl`, `pollInterval`, `syncInterval` | entfallen | feste Werte |
| `maxFolderMB`, `maxSnapshotMB`, `relayDiffMaxKB` | entfallen | feste Werte 20 / 20 / 16 |
| `autoSnapshot` | entfällt | Snapshot immer bei `spawn`, die Briefings verlangen ihn ohnehin |
| `normalizeSuffixCopies`, `normalizeLineEndings` | entfallen | immer an, Warnung bleibt |
| `relayDiff` | entfällt | immer `inline`, große Diffs als Anhang |
| `inputEmptyLines` | entfällt | fest 1 |
| `reposRoot` | entfällt | mit 0.32.0 |

**Abnahme durch Martin**
- Einstellungen öffnen: keine JSON-Felder, alles ohne Suche auffindbar, Beschriftungen klar; ein per Adresse eingetragener Agent zeigt seinen Namen; die bisherige Konfiguration ist übernommen.

## 0.34.0 – Dateien löschen und umbenennen, Relay-Warnungen (bisher 0.33.0)

**Ziel:** Agenten können Dateien löschen und umbenennen, mit Auto-Commit als `git rm` bzw. `git mv`. Das Relay warnt, wenn Tests schwächer werden oder ein Co-Agent eine fremde Lieferung überschreibt.

**Entscheidungen**
1. Hauptagent: `### ORCA: delete` (je Zeile ein Repo-Pfad) und `### ORCA: move` (je Zeile `<alt> -> <neu>`); monarch führt sie nach der Antwort aus wie eigene Dateien.
2. Co-Agenten (F12): dieselben Angaben als `DELETE:`- und `MOVE:`-Zeilen in ihrer Antwort. monarch hält sie bereit wie Dateien, zeigt sie im Relay (`--- <pfad> (staged by <id>, deleted)`) und führt sie erst bei `commit` aus. Der Snapshot berücksichtigt bereitgehaltene Löschungen und Umbenennungen.
3. Als rückgängig machbare Bearbeitung in VS Code; mit `autoCommit` als `git rm` / `git mv`; nicht versionierte Dateien werden nur gelöscht.
4. Bestätigung nur bei nicht versionierten Dateien (F13), als Karte im Chat – dieselbe Karte wie die Freigabekarten aus 0.29.0, Knöpfe „Löschen" / „Behalten".
5. Grenzen: nur bestehende Dateien im Repo, nichts in `.git`, keine Ordner rekursiv (leere Ordner räumt monarch weg); bei `move` darf das Ziel nicht existieren.
6. **Warnung bei schwächeren Tests:** Löscht eine Lieferung eine Testdatei (unter `test/` oder `tests/`, `*_test.*`, `test_*.py`) oder sinkt darin die Zahl der Prüfzeilen (`assert`, `expect(`, `def test_`, `test(`, `it(`), meldet das Relay `warning: tests reduced: <pfad> -<n>`. Dient der Sachprüfung in Stufe A, in der das Relay keine Diffs zeigt.
7. **Warnung bei Überschreiben** (aus Wave Factory: Plan vor dem Start prüfen): Liefert ein Co-Agent einen Pfad, den ein anderer Co-Agent bereithält, ohne dass dieser Pfad an ihn angehängt war, meldet das Relay `warning: <pfad> overwrites staged file of <id>`.

**Abnahme durch Martin**
- Agent löscht eine Datei und benennt eine um: Schrittzeile und Relay zeigen es verständlich; **Rückgängig** fühlt sich an wie bei einer normalen Bearbeitung.
- Löschkarte für eine nicht versionierte Datei: sofort klar, was gelöscht wird.

## 0.35.0 – Private Repos (bisher 0.36.0)

**Ziel:** Eigene, lokal geklonte Repos müssen nicht mehr öffentlich auf GitHub liegen (F17). Fremde, nicht geklonte Repos sind kein Thema.

**Ausgangslage**
- Der Agent in awork sieht VS Code nicht, nur was monarch ihm schickt.
- Der Hauptagent liest das Repo über den Link; der GitHub-Konnektor in awork kann private Repos nicht lesen (getestet).
- Co-Agenten bekommen den Inhalt schon heute über `repo-snapshot.zip`; nur den Basisstand für Diffs holen sie per `git clone` (`AGENTS.md`).
- Andere Repos (`read:`, `repo-snapshot:<repo>`) kommen schon heute von der lokalen Platte.

**Entscheidungen**
1. monarch schickt dem Hauptagenten `repo-snapshot.zip` mit der ersten Nachricht eines Chats und erneut, sobald sich der lokale Stand (HEAD oder lokale Änderungen) seit dem letzten Snapshot geändert hat; bereitgehaltene Dateien kommen wie bisher über das Relay. `[monarch context]` nennt `snapshot: <branch>@<sha7>`; der Link bleibt nur ein Hinweis.
2. Basisstand ohne `git clone`: Der Snapshot enthält unter `.monarch/base/<pfad>` die lokale Fassung jeder überlagerten Datei; `SNAPSHOT.md` nennt das. Die `git clone`-Zeile in `AGENTS.md` entfällt.
3. Skills: Der Hauptagent liest das Repo aus dem Snapshot; die Regel „not online → erst hochladen" entfällt.
4. Grenze: Ein Snapshot über 20 MB wird wie heute mit den 5 größten Ordnern abgelehnt.

**Abnahme durch Martin**
- Privates Repo ohne Push: Der Chat startet ohne Hinweis aufs Hochladen; die Kontextzeile zeigt verständlich, welcher Stand übertragen wurde.

## 0.36.0 – Screenshots einfügen und ansehen (bisher 0.37.0)

**Ziel:** Ein Screenshot aus der Zwischenablage landet mit Strg+V im Chat, ohne Umweg über eine Datei, und ist im Verlauf als Bild zu sehen.

**Entscheidungen**
1. Strg+V mit einem Bild in der Zwischenablage: monarch speichert es als `.monarch/screenshots/<jjjjmmtt-hhmmss>.png` und zeigt es über dem Eingabefeld als Chip mit Pfad, genau wie **Current File** (Klick entfernt ihn). Text in der Zwischenablage wird wie bisher eingefügt.
2. Beim Senden hängt monarch das Bild an die Nachricht (`attachments` in `POST /agents/threads/{threadId}/messages`); der Hauptagent sieht es als Bild und kann es per `ATTACH: .monarch/screenshots/<datei>` an Co-Agenten weitergeben.
3. Screenshots bleiben in `.monarch/screenshots/`; monarch löscht keine.
4. **Vorschau in der Blase:** Die gesendete Nachricht zeigt jedes Bild unter dem Text, höchstens 200 px hoch und höchstens so breit wie die Blase. Das Seitenverhältnis bleibt, kleine Bilder werden nicht vergrößert, mehrere stehen nebeneinander und brechen um.
5. **Großansicht:** Ein Klick auf ein Bild öffnet es über dem Chatverlauf dieses Chats: Verlauf abgedunkelt, 12 px Rand rundum, Bild bei jedem Seitenverhältnis eingepasst (kleine Bilder in Originalgröße), oben links Pfad und Pixelmaße, oben rechts ✕. Schließen mit ✕, Esc oder Klick daneben. Die Großansicht gehört zum Chatfenster: Sie wandert und schrumpft mit; Eingabe, Statusleiste, andere Chats, Terminal und das übrige VS Code bleiben bedienbar.
6. **History:** monarch merkt sich je Nachricht die Pfade ihrer Bilder und zeigt sie beim Laden aus der History aus `.monarch/screenshots/`; fehlt eine Datei, steht dort ein Platzhalter mit dem Dateinamen.

**Technik:** Im ersten Paket klären, ob VS Code das Bild beim Einfügen an das Chatfenster durchreicht (bei Strg+C ist das unzuverlässig); sonst liest monarch das Bild über das Betriebssystem aus. Für die Vorschau braucht das Chatfenster `img-src ${webview.cspSource}` in der Content-Security-Policy (heute nur `data:`, `vscode/src/chat_html.js`) und `.monarch/screenshots/` in `localResourceRoots`.

**Abnahme durch Martin**
- Screenshot mit dem OS-Werkzeug, Strg+V: Der Chip erscheint sofort wie bei **Current File** und lässt sich entfernen; mehrere hintereinander bleiben übersichtlich.
- Verlauf: Bilder sind als Vorschau gut erkennbar; sehr breite, sehr hohe und kleine Bilder sprengen das Layout nicht.
- Großansicht: öffnet sofort, schließt sich so, wie man es erwartet, und verhält sich wie im Mockup, auch beim Verschieben des Fensters und mit zwei Chats nebeneinander.

## 0.37.0 – Nachrichten während eines Laufs (bisher 0.38.0)

**Ziel:** Martin kann jederzeit etwas nachschieben, ohne den Agenten zu stoppen, und sieht, ob der Agent es schon gelesen hat.

**Entscheidungen**
1. **Send oder Stop:** Arbeitet der Agent, zeigt der Knopf **Stop**, solange Eingabefeld und Anhänge leer sind; sobald Text oder ein Anhang drin ist, **Send**; wird alles gelöscht, wieder **Stop**. Enter sendet nur mit Inhalt; Enter bei leerem Feld stoppt nie.
2. **Sofort senden:** monarch schickt die Nachricht gleich ab (`POST /agents/threads/{threadId}/messages`). Läuft der Agent, reiht awork sie ein (`isQueued`, `queuedMessageId`, `queueOrder`), und der Agent liest sie nach seinem aktuellen Schritt. Wartet monarch gerade nur auf Co-Agenten, startet die Nachricht den Agenten sofort; seine Antwort verarbeitet monarch wie jede andere (Text, Dateien, ORCA-Befehle), das Warten auf die Co-Agenten läuft weiter.
3. **Ein Lauf, eine Verarbeitung:** Wird eine Nachricht von Martin oder vom Relay in einen laufenden Lauf eingereiht, wartet monarch auf genau diesen Lauf und verarbeitet seine Antwort genau einmal.
4. **Ungelesen:** Die Nachricht erscheint sofort als eigene Blase am Ende des Verlaufs, verblasst und mit kleiner Stoppuhr direkt vor der Uhrzeit (Tooltip: „Noch nicht gelesen – der Agent liest die Nachricht nach seinem aktuellen Schritt"). Mehrere stehen in ihrer Reihenfolge, jede einzeln markiert.
5. **Gelesen:** Sobald der Agent sie übernommen hat, verschwinden Stoppuhr und Verblassen, ohne dass etwas springt.

**Technik:** Im ersten Paket klären: a) woran monarch „gelesen" erkennt (Vorschlag: Die Nachricht erscheint in `GET /agents/threads/{threadId}/messages`; Zuordnung über `queuedMessageId` oder eine eigene `clientMessageId`), b) was awork bei **Stop** mit eingereihten Nachrichten tut; ungelesen gebliebene bleiben markiert. Heute lehnt `send()` in `vscode/src/session.js` jede Nachricht ab, solange der Chat arbeitet. Nach einem Neustart (0.30.0) stellt monarch die Markierung aus dem awork-Stand wieder her.

**Abnahme durch Martin**
- Während eines Laufs tippen: Der Knopf wechselt sofort und eindeutig; ein versehentlicher Stop passiert nicht.
- Nachgeschobene Nachricht: klar als „noch nicht gelesen" erkennbar, ohne zu stören; die Markierung verschwindet von selbst.
- Nachschieben, während nur Minis arbeiten: Der Agent antwortet gleich, der Lauf geht ohne Lücke weiter.

## 0.38.0 – Oberfläche auf Deutsch

**Ziel:** Alles, was Martin sieht, ist Deutsch; intern bleibt Englisch.

**Entscheidungen**
1. **Deutsch:** alle sichtbaren Texte im Chatfenster (Beschriftungen, Tooltips, Platzhalter, Karten, Warn- und Fehlerboxen), Schritt- und Relay-Zeilen in der Schrittzeile, die angezeigten Ergebniszeilen der ORCA-Befehle, VS-Code-Benachrichtigungen und Dialoge, Befehlstitel der Befehlspalette (auch `monarch: Start big run` / `Stop big run` samt Hinweis der Vorschlagskarte) und Beschreibungen der Einstellungen.
2. **Englisch bleibt** alles, was Agenten lesen oder schreiben: ORCA-Befehle, `[monarch …]`-Marker, die Relay-Nachricht und ihre Ergebniszeilen an den Agenten, der Vorspann `[monarch files]`; dazu Log-Ausgaben, Code, Bezeichner und Einstellungsschlüssel.
3. Die Anzeige übersetzt englische Ergebniszeilen für Martin; der Agent bekommt sie unverändert.
4. Alle sichtbaren Texte stehen an einer Stelle im Code, damit keiner doppelt gepflegt wird.
5. Die Kürzel C, M, K, R der Statusleiste bleiben.

**Abnahme durch Martin**
- Lauf mit Minis: keine englische Zeile im Chat, in Benachrichtigungen oder in der Befehlspalette.
- Schmales Chatfenster: Die längeren deutschen Texte sprengen nichts.

## Notizen

- Mehrere Hauptagenten parallel im Großen Lauf: eigenes Thema, sobald der lineare Lauf steht; nur für Releases ohne gemeinsame Dateien und ohne Abhängigkeit untereinander.
