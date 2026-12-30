# Mission-Log – monarch

Fahrplan ab v0.28.0. Je Release: Ziel, Entscheidungen, offene Fragen, Abnahme durch Martin. Ein Chat pro Release; den Stand eines laufenden Releases halten `.monarch/tasks.md` und dieser Log.

Status: `geplant` (Fragen offen) · `bereit` (alles entschieden, kann starten) · `in Arbeit` · `abgenommen` · `geparkt`. Offene Fragen sind durchnummeriert (F1, F2, …); eine Antwort wie „F8: a" reicht. Beantwortete Fragen werden zu Entscheidungen.

## Übersicht

| Release | Thema | Voraussetzung | Review | Status |
|---|---|---|---|---|
| 0.28.0 | Chat entschlacken, Statusleiste, offizielle Rückfragen | – | A, Karten B | bereit |
| 0.29.0 | Fortsetzen nach Neustart | – | B | bereit |
| 0.30.0 | Projektstruktur und Agenten | – | A | bereit |
| 0.31.0 | Repos und Arbeitsbereich | 0.29.0 | B | geplant – F8 |
| 0.32.0 | Einstellungen aufräumen | 0.31.0 | A | bereit |
| 0.33.0 | Dateien löschen und umbenennen, Relay-Warnungen | 0.28.0 | B | bereit |
| 0.34.0 | Fortschrittsleiste für große Läufe | 0.30.0 | Dummy A, Daten B | bereit |
| 0.35.0 | Private Repos | – | B | bereit |
| 0.36.0 | Screenshots einfügen | – | A, Upload B | bereit |

Vor dem ersten UI-Paket: F19.

## Übergreifend

**Regeln** (gelten ab sofort; mit 0.30.0 in den Skills)
- **Abnahme durch Martin** prüft, wie sich etwas anfühlt: Reaktion, verständliche Beschriftung, Layout (nichts sprengt es), klare Klickwege, sortierte Konzepte. Ob eine Funktion tut, was sie soll, belegen die Tests.
- **UI-Regeln:** Bei größeren Anwendungen, besonders mit UI, werden UI- und UX-Regeln vor dem ersten UI-Paket festgelegt; der Hauptagent fragt mindestens einmal danach. Ist unklar, ob eine Anwendung „größer" ist, fragt er.
- **Der Log hält nur Offenes:** Abgenommene Releases und verworfene Ideen werden entfernt; die Git-Historie reicht.

**Offene Fragen**
- F19: UI-Regeln für monarch festlegen? monarch ist eine größere Anwendung, und fast jeder Release baut UI (0.28.0, 0.31.0, 0.33.0, 0.34.0, 0.36.0). Vorschlag: ja. DocZilla leitet `docs/ui-rules.md` aus dem heutigen Stand ab (`vscode/media/chat.css`, Layout, Beschriftungen): Sprache und Länge der Texte, Tooltips, Farben und Abstände nur aus VS-Code-Theme-Variablen, Icons, Verhalten im schmalen Fenster. Du nimmst sie ab; danach gilt sie für jedes UI-Paket. Erstes Paket von 0.28.0. - nein, das UI von Monarch ist sehr einfach und es gibt keine Elemente, die in anderen Ansichten wiederverwendet werden - es gibt nur eine "Seite". Das bekommen wir auch ohne Regeln hin. 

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
4. `docs/mission.md` ersetzt `docs/mission-log.md`: geplante Releases, Abnahme durch Martin, Notizen, Rückfragen; nur Offenes (siehe „Übergreifend"). `docs/spec.md` bleibt der Vertrag.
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
  - Vorschlag: a. - ja, da gehe ich mit. Mein Modus operanti ist, alles in einem Fenster zu haben, da mir das wechseln lästig wurde. Brauche ich mal ein Repo im eigenen Fenster, kann ich das ohne Monarch laden. 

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
1. Ein schmaler Balken über der Linie, mit der die Eingabehöhe verändert wird; er erscheint ab 3 Paketen in der Taskliste und dem ersten Spawn und verschwindet nach `stopzilla`.
2. Ein Schritt ist ein Paket `T<n>` (F14); sein Status (`offen`, `läuft`, `Prüfung`, `fertig`, `geparkt`) erscheint als Icon.
3. Inhalt: aktueller, vorheriger und nächster Schritt, bei mehr Platz mehr Schritte, Zukunft zuerst; Laufzeit, grobes ETA, wer gerade woran arbeitet. Beispiel: `✓ T4 · ▶ T5 Relay-Diff – minizilla_3 4:12 · ▶ T6 … · T7 · T8 | 5/12 · 23 min · ETA ~35 min`; ein Klick klappt alle Pakete auf.
4. Datenquellen: die Taskliste (Vertrag aus 0.30.0) für alle Pakete sowie `fertig` und `geparkt`; die Zeile `TASK: T<n>` im Spawn-Briefing ordnet Co-Agenten den Paketen zu; `läuft` und `Prüfung` leitet monarch aus `ROLE:` ab (Worker: `läuft`, Review und Contract: `Prüfung`) – die feste Abfolge je Paket wie bei einer Lane in Wave Factory. Zeiten misst monarch selbst an Spawn und Antwort.
5. ETA: Median der fertigen Paketdauern × offene Pakete ÷ durchschnittliche Zahl gleichzeitig arbeitender Worker (gemessen, mindestens 1); erst ab 2 fertigen Paketen, auf 5 min gerundet.
6. Die Anzeige ist optionale Arbeit: Sie läuft entkoppelt und hält Relay, Stopp und Abschluss nie auf.
7. **Zuerst ein Dummy** zur UI-Abnahme: die Leiste im Chatfenster mit festen Beispieldaten, aufrufbar über `monarch: Preview progress bar`. Erst nach Martins Abnahme folgt die Anbindung an echte Daten; der Befehl entfällt dann.
8. Der Kontextfüllstand kommt mit 0.28.0 in die Statusleiste (F15).

**Abnahme durch Martin**
- Dummy: Leiste lesbar, Icons ohne Erklärung verständlich, passt in die Breite, Aufklappen fühlt sich natürlich an.
- Echter Lauf mit mindestens 5 Paketen: Die Leiste aktualisiert sich ohne Springen, das ETA wirkt plausibel; ein kleiner Lauf zeigt keinen Balken.

## 0.35.0 – Private Repos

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

## 0.36.0 – Screenshots einfügen

**Ziel:** Ein Screenshot aus der Zwischenablage landet mit Strg+V im Chat, ohne Umweg über eine Datei.

**Entscheidungen**
1. Strg+V mit einem Bild in der Zwischenablage: monarch speichert es als `.monarch/screenshots/<jjjjmmtt-hhmmss>.png` und setzt es wie **Current File** als Datei mit Pfad ins Eingabefeld, ohne Bildvorschau. Text in der Zwischenablage wird wie bisher eingefügt.
2. Beim Senden hängt monarch das Bild an die Nachricht (`attachments` in `POST /agents/threads/{threadId}/messages`); der Hauptagent sieht es als Bild und kann es per `ATTACH: .monarch/screenshots/<datei>` an Co-Agenten weitergeben.
3. Aufräumen: monarch löscht beim Start Screenshots, die älter als 14 Tage sind.

**Technik:** Im ersten Paket klären, ob VS Code das Bild beim Einfügen an das Chatfenster durchreicht (bei Strg+C ist das unzuverlässig). Sonst liest monarch das Bild über das Betriebssystem aus.

**Abnahme durch Martin**
- Screenshot mit dem OS-Werkzeug, Strg+V im Chat: Die Datei erscheint sofort wie bei **Current File**, ist klar erkennbar und lässt sich wieder entfernen; mehrere hintereinander bleiben übersichtlich.

## Notizen

. weitere nachrichten während lauf - bisher geht das nur über notes
. großer lauf: alle geplanten releases aus mission.md umsetzen,
eigenständig neue chats starten, ggf. mit mehreren Chats parallel an
mehreren Releases arbeiten - setzt voraus, dass alle fragen geklärt und
entscheidungen getroffen sind
