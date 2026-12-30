# Mission-Log – monarch

Fahrplan ab v0.28.0. Je Release: Ziel, Entscheidungen, offene Fragen, Abnahme durch Martin. Ein Chat pro Release; den Stand eines laufenden Releases halten `.monarch/tasks.md` und dieser Log.

Status: `geplant` (Fragen offen) · `bereit` (alles entschieden, kann starten) · `in Arbeit` · `umgesetzt` (wartet auf Deine Abnahme) · `abgenommen` · `geparkt`. Offene Fragen sind durchnummeriert (F1, F2, …); eine Antwort wie „F8: a" reicht. Beantwortete Fragen werden zu Entscheidungen.

## Übersicht

| Release | Thema | Voraussetzung | Review | Status |
|---|---|---|---|---|
| 0.28.0 | Chat entschlacken, Statusleiste, offizielle Rückfragen | – | A, Karten B | bereit |
| 0.29.0 | Fortsetzen nach Neustart | – | B | bereit |
| 0.30.0 | Projektstruktur und Agenten | – | A | bereit |
| 0.31.0 | Repos und Arbeitsbereich | 0.29.0 | B | geplant – F8 |
| 0.32.0 | Einstellungen aufräumen | 0.31.0 | A | bereit |
| 0.33.0 | Dateien löschen und umbenennen, Relay-Warnungen | 0.28.0 | B | bereit |
| 0.34.0 | Fortschrittsleiste für große Läufe | 0.30.0 | B | geplant – Mockup |
| 0.35.0 | Großer Lauf (neu) | 0.29.0, 0.30.0, 0.34.0 | B | geplant – F20, Mockup |
| 0.36.0 | Private Repos (bisher 0.35.0) | – | B | bereit |
| 0.37.0 | Screenshots einfügen und ansehen (bisher 0.36.0) | – | A, Upload B | geplant – Mockup |
| 0.38.0 | Nachrichten während eines Laufs (neu) | 0.28.0 | B | geplant – Mockup |

Vor dem ersten UI-Paket: F19. Ab 0.35.0 kann ein Großer Lauf die übrigen Releases umsetzen, sobald alle `bereit` sind.

## Übergreifend

**Regeln** (gelten ab sofort; mit 0.30.0 in den Skills)
- **Abnahme durch Martin** prüft, wie sich etwas anfühlt: Reaktion, verständliche Beschriftung, Layout (nichts sprengt es), klare Klickwege, sortierte Konzepte. Ob eine Funktion tut, was sie soll, belegen die Tests.
- **UI-Regeln:** Bei größeren Anwendungen, besonders mit UI, werden UI- und UX-Regeln vor dem ersten UI-Paket festgelegt; der Hauptagent fragt mindestens einmal danach. Ist unklar, ob eine Anwendung „größer" ist, fragt er.
- **Der Log hält nur Offenes:** Abgenommene Releases und verworfene Ideen werden entfernt; die Git-Historie reicht.

**Offen**
- **Mockup-Abnahme:** `ui-mockup.html` (in `.monarch/downloads/mockups/`) zeigt die Statusleiste (0.28.0), die Fortschrittsleiste (0.34.0, 0.35.0), Screenshots (0.37.0) und Nachrichten während eines Laufs (0.38.0). Deine Abnahme legt die Gestaltung fest; was Du nicht ansprichst, gilt wie voreingestellt. Danach kommt es als `docs/ui-mockup.html` ins Repo und ist die Vorlage für die UI-Pakete.
- F19: UI-Regeln für monarch festlegen? monarch ist eine größere Anwendung, und fast jeder Release baut UI (0.28.0, 0.31.0, 0.33.0, 0.34.0, 0.35.0, 0.37.0, 0.38.0). Vorschlag: ja. DocZilla leitet `docs/ui-rules.md` aus dem heutigen Stand ab (`vscode/media/chat.css`, Layout, Beschriftungen): Sprache und Länge der Texte, Tooltips, Farben und Abstände nur aus VS-Code-Theme-Variablen, Icons, Verhalten im schmalen Fenster. Die Oberfläche ist heute englisch, die Statusleiste aus 0.28.0 und das Mockup sind deutsch; die Regeln legen die Sprache fest, das abgenommene Mockup fließt ein. Du nimmst sie ab; danach gilt sie für jedes UI-Paket. Erstes Paket von 0.28.0.

## 0.28.0 – Chat entschlacken, Statusleiste, offizielle Rückfragen

**Ziel:** Im Chat steht nur, was Martin lesen muss. Rückfragen und Freigaben laufen über den offiziellen awork-Weg.

**Entscheidungen**
1. **Ablagebereich beim Verschieben:** Das Ziel gilt, sobald der Zeiger das andere Chatfenster erreicht. Heute erst ein Drittel hinein (`vscode/media/chat_layout.js`, `drag_target(…, fraction = 1 / 3)`).
2. **Zwischenmeldungen ausblenden:** Antworten ohne eigenen Text (nur ORCA-Blöcke, Befehls- und Dateiliste wie `Commands: spawn ×2 · Files: …`) erscheinen nicht als Blase, sondern als Schritt in der Schrittzeile, z. B. `Agent: spawn ×2 · 3 Dateien`; die Dateilinks stehen in den aufgeklappten Schritten. Sichtbar bleiben Beschlüsse, eigene Entscheidungen, Rückfragen, normale Chatnachrichten, Relay- und Agent-Schritte sowie Warn- und Fehlerboxen. Ihre Credits zählen weiter.
3. **Statusleiste über dem Eingabefeld** (ersetzt `Chat …`, `Co-Credits …`, `Co-Agenten …`):
   - `Credits: <Summe> · <Agent> · <Minis>` – nur Zahlen, ohne Label und ohne `c`; Tooltip je Zahl: „Credits gesamt", „Agent-Credits", „Mini-Credits".
   - `Minis: <n>` – nur die gerade arbeitenden Co-Agenten.
   - `Kontext: <n> %` – `contextWindowUsageRatio` des Hauptagenten-Threads (`GET /agents/threads/{threadId}`), ab 80 % in Warnfarbe (F15).
   - `labels` in `monarch.agents` entfällt samt `stop`; die Texte sind fest.
   - Aussehen wie im Mockup.
4. **Rückfragen über den offiziellen Weg:** `GET /agents/threads/{threadId}` liefert bei `status: "approval_waiting"` `pendingUserQuestion` (`toolCallId`, `userQuestion.question`, `options`, `allowCustomText`, `questions[]` mit `multiSelect`). Antwort: `POST /agents/threads/{threadId}/messages` mit `answerToInterruptId` = `toolCallId`. Der Umweg über die Run-Events entfällt (`vscode/src/session.js`: `_is_question`, `pending_question`). Die Karte kann mehrere Fragen, Mehrfachauswahl und Freitext; der Antworttext hat je Frage eine Zeile `<Frage>: <Antwort>`.
5. **Freigabekarten** (F1): `pendingBatchConfirmation` wird eine Karte mit `confirmationDetails.confirmationQuestionDe` und den Knöpfen `confirmButtonTextDe` / `cancelButtonTextDe` (ohne Angabe „Freigeben" / „Ablehnen"). Antwort mit `answerToInterruptId` = `confirmationId` und dem Knopftext als `content`. `choices` (z. B. „Immer erlauben"), `formFields` sowie Karten für Konnektoren oder Zugangsdaten bietet monarch nicht an; dort zeigt die Karte den Hinweis, in awork zu antworten.

**Technik:** Die API-Doku legt den Antworttext für Freigeben / Ablehnen nicht fest. Erkennt awork den Knopftext nicht, bleibt die Freigabe unentschieden: Nichts wird ausgeführt, der Agent fragt neu.

**Vor dem Start:** F19.

**Abnahme durch Martin**
- Chat am Repo-Knopf ziehen: Das Ziel wechselt, sobald der Zeiger im Nachbarchat ist; die Markierung ist eindeutig.
- Lauf mit Minis: Der Verlauf bleibt ruhig, die Schrittzeile ist verständlich, nichts Wichtiges fehlt.
- Statusleiste: auf einen Blick lesbar, Tooltips klar, auch im schmalen Chatfenster sauber.
- Rückfrage- und Freigabekarte (der Hauptagent löst beide einmal harmlos aus): klar, was jeder Knopf tut; der Klick reagiert sofort; danach zeigt die Karte die Antwort.

## 0.29.0 – Fortsetzen nach Neustart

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

**Abnahme durch Martin**
- VS Code während eines Laufs mit Minis schließen und nach 2 min öffnen: Die Chats stehen wie verlassen da, und man sieht sofort, dass der Lauf weitergeht.
- Dasselbe mit **Reload Window**, während der Hauptagent arbeitet: kein Zwischenzustand, der nach Fehler aussieht.

## 0.30.0 – Projektstruktur und Agenten

**Ziel:** Feste Orte für die Arbeitsdateien der Agenten und den Fahrplan; aufgeräumte Agenten und Doku.

**Entscheidungen**
1. `AGENTS.md` bleibt im Repo-Root (F6); monarch hängt sie weiter jedem Spawn an.
2. `.agent/` für Arbeitsdateien, versioniert (F5): `tasks.md` mit festem Tabellenvertrag (Spalten `ID | Paket | Dateien | Abhängig von | Modus | Review | Status`, Statuswörter `offen`, `läuft (<id>)`, `Prüfung`, `fertig`, `geparkt`), damit monarch sie lesen kann (Grundlage für 0.34.0). `.monarch/` bleibt lokal und ignoriert.
3. **Aufräumregel** (F5): `.agent/` enthält nur den laufenden Release. Bei dessen Abschluss überträgt der Hauptagent bleibende Entscheidungen in `docs/spec.md`, Konventionen in `AGENTS.md` und Offenes in `docs/mission.md` und leert `.agent/tasks.md`. Ältere Stände gibt es nur in der Git-Historie.
4. `docs/mission.md` ersetzt `docs/mission-log.md`: geplante Releases, Abnahme durch Martin, Notizen, Rückfragen; nur Offenes (siehe „Übergreifend"). Die Übersichtstabelle bekommt einen festen Vertrag (Spalten `Release | Thema | Voraussetzung | Review | Status`, Statuswörter wie oben), damit monarch sie lesen kann (Grundlage für 0.35.0). `docs/spec.md` bleibt der Vertrag.
5. Gemeinsam umstellen: beide Skills, `.gitignore`-Template, README, Pfad der Taskliste im Code. Eine vorhandene `.monarch/tasks.md` übernimmt monarch einmalig nach `.agent/tasks.md`.
6. Die Regeln aus „Übergreifend" kommen in den Skill `monarch-main-agent`.
7. **Paketkette** (aus den Lanes von Wave Factory): Worker, Reviewer und bei Stufe B der Contract-Agent werden in einer Antwort per `AFTER:` ausgegeben; der Hauptagent wacht erst zur Sachprüfung oder bei einer Blockade auf.
8. **Agenten aufräumen** nach der Analyse von Q (F4; 9 Dokumente, Stand 4. 12. 2026):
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
9. Doku angleichen: Die README nennt heute `skills/<name>/SKILL.md` und nur `codezilla.md` und `minizilla.md`; im Repo liegen `skills/<name>_skill.md` und neun Prompts (je Rolle einer, `finzilla.md` = `integration`, `speczilla.md` = `contract`). Das README-Setup führt durch alle Rollen-Agenten.

**Abnahme durch Martin**
- Neues Repo mit monarch: `AGENTS.md`, `.agent/tasks.md` und `docs/mission.md` liegen dort, wo man sie sucht.
- README-Setup: Ein Kollege kommt ohne Rückfrage durch alle Rollen-Agenten.

## 0.31.0 – Repos und Arbeitsbereich

**Ziel:** Martin muss sich nie um Arbeitsbereiche kümmern.

**Ausgangslage:** Heute wird ein Einzelordner-Fenster zu einem unbenannten Arbeitsbereich; monarch fragt vorher und erlaubt es nur ohne laufende Arbeit, weil VS Code dabei die Erweiterung neu startet. Das gilt auch, wenn sich der erste Ordner eines Arbeitsbereichs ändert. Ohne 0.29.0 bricht dabei jeder Lauf ab.

**Entscheidungen**
1. Wird ein weiteres Repo gewählt, legt monarch ohne Dialog den Arbeitsbereich `monarch.code-workspace` unter `~/.monarch/workspaces/` an (F7), öffnet ihn und hält ihn aktuell; danach pflegt VS Code die Ordnerliste selbst in der Datei.
2. `monarch.reposRoot` entfällt. Die Repo-Liste bekommt **Öffnen …** (Ordnerdialog), ✕ neben jedem Repo und den Bereich **Letzte** mit den letzten 10 Repos (Klick öffnet und fügt hinzu).
3. ✕ schließt das Repo, entfernt es aus dem Arbeitsbereich und schließt seine offenen Chats; sie bleiben in der History (F9). ✕ ist gesperrt, solange ein Chat dieses Repos arbeitet oder Dateien bereithält; auf dem ersten Repo geht es nur ohne laufende Arbeit, sonst kommt ein kurzer Hinweis.
4. Neue Repos immer hinten anfügen.
5. **Letzte** global speichern; nicht mehr vorhandene Ordner ausblenden.

**Offene Fragen**
- F8 (neu gefasst): Dein Ablauf – VS Code mit Monarch öffnen, Repos über monarch dazuholen – braucht genau einen Arbeitsbereich; das ist geklärt. Offen ist nur der Fall, dass Du ein **zweites VS-Code-Fenster** mit einem anderen Repo öffnest (z. B. nur Marathon) und dort ebenfalls ein Repo dazuholst. VS Code kann eine Arbeitsbereichsdatei nur in einem Fenster gleichzeitig öffnen.
  - a) **Einer für alles:** `~/.monarch/workspaces/monarch.code-workspace`. monarch fügt die Repos dem einen Arbeitsbereich hinzu und holt dessen Fenster nach vorn; zwei monarch-Arbeitsbereiche gleichzeitig gibt es nicht.
  - b) **Einer je Start-Repo:** `~/.monarch/workspaces/<Start-Repo>/monarch.code-workspace`. Zwei Fenster mit getrennten Repo-Listen sind möglich; beide heißen in der Titelleiste „monarch".
  - Vorschlag: a. - ja, ok. Grundidee ist, alles in einem Fenster zu haben, zweites Fenster kann repo trotzdem ja auch immer ohne Monarch laden

**Abnahme durch Martin**
- Im Einzelordner-Fenster ein zweites Repo wählen: kein Dialog, kein spürbarer Abbruch; ein laufender Chat arbeitet sichtbar weiter.
- Repo-Liste: **Öffnen …**, ✕ und **Letzte** sind ohne Erklärung verständlich; nach einem Neustart steht derselbe Arbeitsbereich da.

## 0.32.0 – Einstellungen aufräumen

**Ziel:** Alles in der normalen Einstellungsoberfläche, ohne JSON, und nur Einstellungen, die man wirklich ändert.

**Entscheidungen**
1. Eine Crew (F10): Agenten als einzelne Textfelder `monarch.agent` (Hauptagent), `monarch.coAgent` (Standard-Co-Agent) und je Rolle `monarch.roles.code`, `.debug`, `.test`, `.review`, `.contract`, `.integration`, `.doc`, `.scout`. Jedes Feld nimmt die Adresse des Agenten aus der awork-Web-App oder seine ID; monarch liest die ID heraus und zeigt den Namen aus awork. Ein vorhandenes `monarch.agents` übernimmt monarch einmalig.
2. Spawn mit nicht eingerichteter Rolle: `code` und `review` laufen beim Standard-Co-Agenten; alle anderen Rollen lehnt monarch sofort mit Hinweis ab. Heute schickt monarch sie an MiniZilla, die sie mit `STATUS: blocked` zurückgibt.
3. Entfallene Einstellungen werden ganz gestrichen (F11). Von heute 21 Einstellungen bleiben 7 plus die Agentenfelder:

| Einstellung | Entscheidung | Grund |
|---|---|---|
| `clientId`, `redirectPort` | bleiben | nur bei abweichender awork-Einrichtung oder Portkonflikt |
| `autoCommit`, `relayTimeout` | bleiben | echte Arbeitsweise |
| `notesPosition`, `actionBarPosition`, `newChatPosition` | bleiben | Layout nach Geschmack |
| `agents` | ersetzt | durch die Agentenfelder; `labels` schon mit 0.28.0 weg |
| `agentFilter` | entfällt | Model-Menü zeigt eigene Agenten zuerst, die übrigen darunter |
| `apiBaseUrl`, `pollInterval`, `syncInterval` | entfallen | feste Werte |
| `maxFolderMB`, `maxSnapshotMB`, `relayDiffMaxKB` | entfallen | feste Werte 20 / 20 / 16 |
| `autoSnapshot` | entfällt | Snapshot immer bei `spawn`, die Briefings verlangen ihn ohnehin |
| `normalizeSuffixCopies`, `normalizeLineEndings` | entfallen | immer an, Warnung bleibt |
| `relayDiff` | entfällt | immer `inline`, große Diffs als Anhang |
| `inputEmptyLines` | entfällt | fest 1 |
| `reposRoot` | entfällt | mit 0.31.0 |

**Abnahme durch Martin**
- Einstellungen öffnen: keine JSON-Felder, alles ohne Suche auffindbar, Beschriftungen klar; ein per Adresse eingetragener Agent zeigt seinen Namen; die bisherige Konfiguration ist übernommen.

## 0.33.0 – Dateien löschen und umbenennen, Relay-Warnungen

**Ziel:** Agenten können Dateien löschen und umbenennen, mit Auto-Commit als `git rm` bzw. `git mv`. Das Relay warnt, wenn Tests schwächer werden oder ein Co-Agent eine fremde Lieferung überschreibt.

**Entscheidungen**
1. Hauptagent: `### ORCA: delete` (je Zeile ein Repo-Pfad) und `### ORCA: move` (je Zeile `<alt> -> <neu>`); monarch führt sie nach der Antwort aus wie eigene Dateien.
2. Co-Agenten (F12): dieselben Angaben als `DELETE:`- und `MOVE:`-Zeilen in ihrer Antwort. monarch hält sie bereit wie Dateien, zeigt sie im Relay (`--- <pfad> (staged by <id>, deleted)`) und führt sie erst bei `commit` aus. Der Snapshot berücksichtigt bereitgehaltene Löschungen und Umbenennungen.
3. Als rückgängig machbare Bearbeitung in VS Code; mit `autoCommit` als `git rm` / `git mv`; nicht versionierte Dateien werden nur gelöscht.
4. Bestätigung nur bei nicht versionierten Dateien (F13), als Karte im Chat – dieselbe Karte wie die Freigabekarten aus 0.28.0, Knöpfe „Löschen" / „Behalten".
5. Grenzen: nur bestehende Dateien im Repo, nichts in `.git`, keine Ordner rekursiv (leere Ordner räumt monarch weg); bei `move` darf das Ziel nicht existieren.
6. **Warnung bei schwächeren Tests:** Löscht eine Lieferung eine Testdatei (unter `test/` oder `tests/`, `*_test.*`, `test_*.py`) oder sinkt darin die Zahl der Prüfzeilen (`assert`, `expect(`, `def test_`, `test(`, `it(`), meldet das Relay `warning: tests reduced: <pfad> -<n>`. Dient der Sachprüfung in Stufe A, in der das Relay keine Diffs zeigt.
7. **Warnung bei Überschreiben** (aus Wave Factory: Plan vor dem Start prüfen): Liefert ein Co-Agent einen Pfad, den ein anderer Co-Agent bereithält, ohne dass dieser Pfad an ihn angehängt war, meldet das Relay `warning: <pfad> overwrites staged file of <id>`.

**Abnahme durch Martin**
- Agent löscht eine Datei und benennt eine um: Schrittzeile und Relay zeigen es verständlich; **Rückgängig** fühlt sich an wie bei einer normalen Bearbeitung.
- Löschkarte für eine nicht versionierte Datei: sofort klar, was gelöscht wird.

## 0.34.0 – Fortschrittsleiste für große Läufe

**Ziel:** In großen Läufen (bisher bis 22 Pakete, ohne Obergrenze) sieht Martin auf einen Blick, wo der Lauf steht.

**Entscheidungen**
1. Ein schmaler Balken (22 px) über der Linie, mit der die Eingabehöhe verändert wird; er erscheint ab 3 Paketen in der Taskliste und dem ersten Spawn und verschwindet nach `stopzilla`.
2. Ein Schritt ist ein Paket `T<n>` (F14). Status als Icon: Kreis `offen`, Dreieck `läuft`, Lupe `Prüfung`, Haken `fertig`, Pause `geparkt`; Farben nur aus Theme-Variablen.
3. Inhalt: links die Pakete, rechts `fertig/gesamt · Laufzeit · ETA`, ganz rechts ein Pfeil; ein 2 px hoher Strich am unteren Rand zeigt den Anteil fertiger Pakete. Beispiel: `✓ T4 · ▶ T5 Relay-Diff – minizilla_3 4:12 · ▶ T6 … · ○ T7 · ○ T8 | 4/12 · 23 min · ETA ~35 min`.
4. **Platz:** Immer sichtbar sind die laufenden und geprüften Pakete, dazu das vorherige und das nächste. Wird es eng, kürzt die Leiste in dieser Reihenfolge: Namen weiterer laufender Pakete (`T6 …`), Name des ersten, Laufzeit rechts, vorheriges Paket. Bei mehr Platz kommen zuerst weitere künftige, dann frühere Pakete dazu. Jedes Element hat einen Tooltip mit allen Angaben.
5. **Aufklappen:** Ein Klick (oder Enter) öffnet über dem Balken die Liste aller Pakete mit Status, ID, Name, Agent und Dauer bzw. laufender Zeit sowie einer Legende der Icons; höchstens 45 % der Fensterhöhe, sonst scrollbar. Erneuter Klick oder Esc schließt.
6. Datenquellen: die Taskliste (Vertrag aus 0.30.0) für alle Pakete sowie `fertig` und `geparkt`; die Zeile `TASK: T<n>` im Spawn-Briefing ordnet Co-Agenten den Paketen zu; `läuft` und `Prüfung` leitet monarch aus `ROLE:` ab (Worker: `läuft`, Review und Contract: `Prüfung`) – die feste Abfolge je Paket wie bei einer Lane in Wave Factory. Zeiten misst monarch selbst an Spawn und Antwort.
7. ETA: Median der fertigen Paketdauern × offene Pakete ÷ durchschnittliche Zahl gleichzeitig arbeitender Worker (gemessen, mindestens 1); erst ab 2 fertigen Paketen (vorher `ETA –`), auf 5 min gerundet.
8. Die Anzeige ist optionale Arbeit: Sie läuft entkoppelt und hält Relay, Stopp und Abschluss nie auf.
9. **Mockup statt Dummy:** Das Mockup legt die Gestaltung fest. Nach Deiner Abnahme entfällt der Dummy samt `monarch: Preview progress bar`; 0.34.0 baut die Leiste gleich mit echten Daten.
10. Der Kontextfüllstand kommt mit 0.28.0 in die Statusleiste (F15).

**Abnahme durch Martin**
- Echter Lauf mit mindestens 5 Paketen: Die Leiste fühlt sich an wie im Mockup, aktualisiert sich ohne Springen, das ETA wirkt plausibel; ein kleiner Lauf zeigt keinen Balken.
- Schmales Chatfenster: Nichts sprengt das Layout, das Wichtigste bleibt lesbar.

## 0.35.0 – Großer Lauf

**Ziel:** Stehen alle offenen Releases auf `bereit`, setzt monarch sie ohne Dich nacheinander um. Jeder Release bekommt einen eigenen Chat, damit der Kontext klein bleibt.

**Entscheidungen**
1. **Vorschlag:** Stehen nach einer Aktualisierung von `docs/mission.md` alle nicht abgenommenen Releases auf `bereit`, gibt der Hauptagent `### ORCA: bigrun` aus. monarch zeigt eine Karte wie die Freigabekarten aus 0.28.0: „Großer Lauf: <n> Releases nacheinander umsetzen (<erster> – <letzter>)?" mit **Starten** / **Später**. Jederzeit auch über `monarch: Start big run`; ist ein Release noch nicht `bereit`, nennt monarch ihn und startet nicht.
2. **Ablauf, zunächst linear:** monarch liest die Übersichtstabelle (Vertrag aus 0.30.0) und legt je Release in Tabellenreihenfolge einen neuen Chat mit demselben Hauptagenten und Repo an, im selben Chatbereich; der vorige wandert in die History. Die erste Nachricht ist ein fester Auftrag: „Großer Lauf: Setze Release <x> laut `docs/mission.md` um. Frag nur bei einer Blockade." Ein Release startet erst, wenn seine Voraussetzungen `umgesetzt` oder `abgenommen` sind.
3. **Ende eines Releases:** Nach `commit` und `stopzilla` setzt der Hauptagent den Release auf `umgesetzt` und committet `docs/mission.md`; dann startet monarch den nächsten.
4. **Blockade:** Kommt eine Rückfrage- oder Freigabekarte oder bricht ein Release ab, hält der Lauf an: Pause-Icon am Release und einmal eine VS-Code-Benachrichtigung. Nach Deiner Antwort läuft er von selbst weiter.
5. **Anhalten:** `monarch: Stop big run` hält nach dem laufenden Release an. **Stop** im Chat stoppt wie heute nur den Agenten dieses Chats und hält damit auch den Lauf an.
6. **Fortschritt:** ETA des Großen Laufs = Rest des laufenden Releases + Median der fertigen Release-Dauern × offene Releases; vor dem ersten fertigen Release `ETA –`. Darstellung: F20.
7. **Nach Neustart** (0.29.0): monarch merkt sich den Lauf in `.monarch/bigrun.json` (Releases, Chats, Zeiten) und setzt ihn fort.
8. Mehrere Hauptagenten parallel: eigenes Thema (siehe Notizen).

**Offene Fragen**
- F20 (Deine Entscheidung nach dem Mockup): Fortschritt im Großen Lauf als
  - a) **ein Balken:** die Pakete des laufenden Releases, davor seine Nummer, rechts `4/12 · Lauf 1/7 · Laufzeit · ETA` des Großen Laufs; ein Klick zeigt alle Releases mit den Paketen des laufenden.
  - b) **zwei Balken:** oben `Lauf` mit den Releases, eigener Laufzeit und ETA, darunter die Pakete wie in 0.34.0; jeder Balken klappt für sich auf.
  - Vorschlag: b – trennt Lauf und Release eindeutig, kostet 22 px Höhe.

**Abnahme durch Martin**
- Vorschlagskarte: sofort klar, was startet und wie man es anhält.
- Lauf ohne Eingriff: Chats wechseln von selbst; man sieht jederzeit, welcher Release läuft und wie weit der Lauf ist.
- Blockade: fällt auf, auch wenn man nicht hinschaut; nach der Antwort geht es ohne weiteren Klick weiter.

## 0.36.0 – Private Repos (bisher 0.35.0)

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

## 0.37.0 – Screenshots einfügen und ansehen (bisher 0.36.0)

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

## 0.38.0 – Nachrichten während eines Laufs

**Ziel:** Martin kann jederzeit etwas nachschieben, ohne den Agenten zu stoppen, und sieht, ob der Agent es schon gelesen hat.

**Entscheidungen**
1. **Send oder Stop:** Arbeitet der Agent, zeigt der Knopf **Stop**, solange Eingabefeld und Anhänge leer sind; sobald Text oder ein Anhang drin ist, **Send**; wird alles gelöscht, wieder **Stop**. Enter sendet nur mit Inhalt; Enter bei leerem Feld stoppt nie.
2. **Sofort senden:** monarch schickt die Nachricht gleich ab (`POST /agents/threads/{threadId}/messages`). Läuft der Agent, reiht awork sie ein (`isQueued`, `queuedMessageId`, `queueOrder`), und der Agent liest sie nach seinem aktuellen Schritt. Wartet monarch gerade nur auf Co-Agenten, startet die Nachricht den Agenten sofort; seine Antwort verarbeitet monarch wie jede andere (Text, Dateien, ORCA-Befehle), das Warten auf die Co-Agenten läuft weiter.
3. **Ein Lauf, eine Verarbeitung:** Wird eine Nachricht von Martin oder vom Relay in einen laufenden Lauf eingereiht, wartet monarch auf genau diesen Lauf und verarbeitet seine Antwort genau einmal.
4. **Ungelesen:** Die Nachricht erscheint sofort als eigene Blase am Ende des Verlaufs, verblasst und mit kleiner Stoppuhr direkt vor der Uhrzeit (Tooltip: „Noch nicht gelesen – der Agent liest die Nachricht nach seinem aktuellen Schritt"). Mehrere stehen in ihrer Reihenfolge, jede einzeln markiert.
5. **Gelesen:** Sobald der Agent sie übernommen hat, verschwinden Stoppuhr und Verblassen, ohne dass etwas springt.

**Technik:** Im ersten Paket klären: a) woran monarch „gelesen" erkennt (Vorschlag: Die Nachricht erscheint in `GET /agents/threads/{threadId}/messages`; Zuordnung über `queuedMessageId` oder eine eigene `clientMessageId`), b) was awork bei **Stop** mit eingereihten Nachrichten tut; ungelesen gebliebene bleiben markiert. Heute lehnt `send()` in `vscode/src/session.js` jede Nachricht ab, solange der Chat arbeitet. Nach einem Neustart (0.29.0) stellt monarch die Markierung aus dem awork-Stand wieder her.

**Abnahme durch Martin**
- Während eines Laufs tippen: Der Knopf wechselt sofort und eindeutig; ein versehentlicher Stop passiert nicht.
- Nachgeschobene Nachricht: klar als „noch nicht gelesen" erkennbar, ohne zu stören; die Markierung verschwindet von selbst.
- Nachschieben, während nur Minis arbeiten: Der Agent antwortet gleich, der Lauf geht ohne Lücke weiter.

## Notizen

- Mehrere Hauptagenten parallel im Großen Lauf: eigenes Thema, sobald der lineare Lauf steht; nur für Releases ohne gemeinsame Dateien und ohne Abhängigkeit untereinander. - verwerfen wir erstmal

- vorschlag: großer lauf als ersten release, damit alle anderen releases danach durchlaufen können. 
- zusätzlich zur Kontextfenster zeigen wir noch eine Prozentanzeige, die wiedergibt, wieviel "Monat" in Prozet übrig ist. Dazu stellen wir in den Settings den Reset-Tag des Creditzählers ein (inklusive) und rechnen dann von heute bis zu diesem Tag und geben es in % aus. Das als Workaround, bis wir den aktuellen Verbrauch über die API lesen können. 
- 