# Mission-Log – monarch

Fahrplan ab v0.27.0, gesammelt aus `to-do` (Stand 29.12.2026). Je Release: Ziel, Umfang, Vorschläge, offene Fragen, Abnahme durch Martin. Ein Chat pro Release; den Stand eines laufenden Releases halten `.monarch/tasks.md` und dieser Log.

Status: `geplant` · `in Arbeit` · `abgenommen` · `geparkt` · `zur Diskussion`. Offene Fragen sind durchnummeriert (F1, F2, …); eine Antwort wie „F3: ja" reicht.

## Übersicht

| Release | Thema | Voraussetzung | Review | Status |
|---|---|---|---|---|
| 0.28.0 | Chat entschlacken, offizielle Rückfragen | – | A, Rückfragen B | geplant |
| 0.29.0 | Fortsetzen nach Neustart | – | B | geplant |
| 0.30.0 | Projektstruktur und Agenten | – | A | geplant |
| 0.31.0 | Repos und Arbeitsbereich | 0.29.0 | B | geplant |
| 0.32.0 | Einstellungen aufräumen | 0.31.0 | A | geplant |
| 0.33.0 | Dateien löschen und umbenennen | – | B | geplant |
| 0.34.0 | Fortschrittsanzeige für große Läufe | 0.30.0 | B | geplant |
| – | Lokale Tests, private Repos, Ideen aus Wave Factory | – | – | zur Diskussion |

## 0.28.0 – Chat entschlacken, offizielle Rückfragen

**Ziel:** Im Chat steht nur, was Martin lesen muss. Rückfragen und Freigaben laufen über den offiziellen awork-Weg.

**Umfang**
1. **Ablagebereich beim Verschieben:** Das Ziel gilt, sobald der Zeiger das andere Chatfenster erreicht. Heute erst ein Drittel hinein (`vscode/media/chat_layout.js`, `drag_target(…, fraction = 1 / 3)`).
2. **Zwischenmeldungen entfernen:** Antworten ohne eigenen Text (nur ORCA-Blöcke, Befehls- und Dateiliste wie `Commands: spawn ×2 · Files: …`) erscheinen nicht mehr als Blase. Sichtbar bleiben Beschlüsse, eigene Entscheidungen, Rückfragen, normale Chatnachrichten sowie Relay- und Agent-Schritte.
3. **Credits eindeutig benennen.** Antwort auf die Frage aus dem To-Do: **Chat** zeigt heute nur die Credits des Hauptagenten in diesem Chat, ohne Co-Agenten; **Co-Credits** nur die aller Co-Agenten. Eine Gesamtsumme gibt es nicht. Die Beschriftungen kommen aus `labels` in `monarch.agents`.
4. **Rückfragen über den offiziellen Weg:** awork hat den Fehler behoben ([Community-Thread](https://community.awork.com/t/custom-agent-questions-ask-user-question-options-not-available-to-api-clients-pendinguserquestion-is-null-events-returns-401/4938)). `GET /agents/threads/{threadId}` liefert bei `status: "approval_waiting"` jetzt `pendingUserQuestion` (`toolCallId`, `userQuestion.question`, `options`, `allowCustomText`, `questions[]`) und `pendingBatchConfirmation` (`confirmationId`). Geantwortet wird mit `POST /agents/threads/{threadId}/messages` und `answerToInterruptId`. monarch liest die Optionen heute über den Umweg der Run-Events (`vscode/src/session.js`: `_is_question`, `pending_question`).

**Vorschläge**
- Zu 2: Eine ausgeblendete Antwort wird ein Schritt in der Schrittzeile, z. B. `Agent: spawn ×2 · 3 Dateien`; die Dateilinks stehen in den aufgeklappten Schritten. Ihre Credits zählen weiter, Warn- und Fehlerboxen bleiben sichtbar.
- Zu 3: Feste Beschriftung statt `labels`, z. B. `Agent 120c · Co 340c · Σ 460c`. `labels` entfällt mit 0.32.0.
  -ok, aber wir kürzen: "Credits: {Summe} · {Agent} · {Co} (nur die Zahlen, ohne Label). Gehe ich mit der Maus auf eine der Zahlen, kommt ein Tooptip mit "Agent-Credits" und so weiter. "Minis" nennen wir Co-Agenten und wir sehen nur noch die Anzahl der aktuell arbeitenden. 
- Zu 4: Den Umweg über die Run-Events für Rückfragen entfernen. Neu dazu **Freigabekarten** (Freigeben / Ablehnen) über `pendingBatchConfirmation`: Heute behandelt monarch Agentenfreigaben gar nicht, der Lauf wartet dann auf eine Freigabe in der awork-Web-App.

**Offene Fragen**
- F1: Freigabekarten schon in 0.28.0? Vorschlag: ja, gleiche Codestelle wie die Rückfragen. - ja.
- F2: Gesamtsumme zusätzlich anzeigen oder nur eindeutig umbenennen? Vorschlag: Summe anzeigen. Ja, ich habe oben dazu geschreiben.
- Technisch vor dem Paket zu klären, kein Thema für Martin: Inhalt der Antwort für Freigeben / Ablehnen laut aktueller awork-API-Doku.

**Abnahme durch Martin**
- Chat am Repo-Knopf ziehen: Der Nachbarchat wird Ziel, sobald der Zeiger in ihm ist.
- Lauf mit Co-Agenten: keine Blasen mehr, die nur Befehle oder Dateien zeigen; die Schrittzeile nennt sie.
- Rückfrage mit Optionen erscheint als Karte, ein Klick setzt den Lauf fort; Freigaben ebenso (falls F1 = ja).

## 0.29.0 – Fortsetzen nach Neustart

**Ziel:** Nach einem Neustart von VS Code oder **Reload Window** verbinden sich laufende Chats neu und arbeiten weiter. Heute bricht es hart ab.

**Ausgangslage**
- Schon gespeichert je Chat: Thread, bereitgehaltene Dateien als `{path: {from, url}}`, Job mit Co-Agenten, Zähler (`vscode/src/session.js`, Chat-Defaults).
- Nur im Speicher: Inhalte der bereitgehaltenen Dateien, Polling, Wartestellen, wartende `AFTER:`-Spawns, Relay-Zeit.
- Offene Chatbereiche werden nicht wiederhergestellt; jedes neue Fenster startet mit einem neuen Chat.
- Hauptagent und Co-Agenten laufen in awork weiter, auch wenn VS Code geschlossen ist.

**Umfang**
- Offene Chatbereiche wiederherstellen: Reihenfolge, Breiten, aktiver Chat.
- Für jeden Chat mit laufendem Agenten oder offenem Job das Warten wieder aufnehmen: Hauptagent, arbeitende Co-Agenten, wartende `AFTER:`-Spawns.
- Antworten, die während der Pause fertig wurden, genau einmal verarbeiten: ORCA-Befehle, Dateien, Relay.

**Vorschläge**
- Bereitgehaltene Dateien beim Bereithalten sofort lokal unter `.monarch/` sichern, nicht nur ihren Link. Ob awork-Downloadlinks ablaufen, ist ungeprüft.
- Je Thread die zuletzt verarbeitete Nachricht dauerhaft merken, damit nichts doppelt ausgeführt oder gespawnt wird.
- Relay-Zeit und Laufzeit aus gespeicherten Zeitstempeln weiterrechnen.
- Neuer Schritt `Relay: resumed after restart (<n> co-agents)`.
- Ist Voraussetzung für 0.31.0, denn der Wechsel zu einem Arbeitsbereich startet die Erweiterung neu.

**Offene Fragen**
- F3: Antworten, die komplett während der Pause fertig wurden, wie gewohnt verarbeiten (eigene Dateien des Hauptagenten schreiben, ORCA-Befehle ausführen) oder erst nach einem Klick? Vorschlag: wie gewohnt. - wie gewohnt.

**Abnahme durch Martin**
- Lauf mit arbeitenden Co-Agenten starten, VS Code schließen, nach 2 min wieder öffnen: Chats sind offen, der Lauf geht weiter, keine doppelten Spawns, bereitgehaltene Dateien vollständig.
- Dasselbe mit **Reload Window**, während der Hauptagent arbeitet.

## 0.30.0 – Projektstruktur und Agenten

**Ziel:** Feste Orte für die Arbeitsdateien der Agenten und den Fahrplan; aufgeräumte Agenten und Doku.

**Umfang aus dem To-Do**
- `.agent/` mit `agent.md`, `tasks.md` und allem, was monarch, Agenten und Co-Agenten brauchen.
- Immer eine `docs/mission.md`: Mission-Log mit geplanten Releases, Abnahmen durch Menschen, freien Notizen, Rückfragen.
- Agenten aufräumen nach den Docs von Q.

**Vorschläge**
- `AGENTS.md` im Repo-Root lassen: verbreitete Konvention, die auch andere Werkzeuge lesen; monarch hängt sie weiter jedem Spawn an. `.agent/` nur für Arbeitsdateien.
- `.agent/` versionieren: `tasks.md` und Entscheidungen überstehen den Chatwechsel (ein Chat pro Release) und sind im Snapshot für Co-Agenten sichtbar. `.monarch/` bleibt lokal und ignoriert (Downloads, Bereithaltung, Jobzustand).
- `docs/mission.md` ersetzt `docs/mission-log.md` (diese Datei); `docs/spec.md` bleibt der Vertrag bei mehrstufiger Entwicklung.
- Taskliste mit festem Tabellenvertrag (Spaltenfolge, Statuswörter `offen`, `läuft (<id>)`, `Prüfung`, `fertig`, `geparkt`), damit monarch sie lesen kann – Grundlage für 0.34.0.
- Gemeinsam umstellen: beide Skills, `.gitignore`-Template, README, Pfad der Taskliste im Code. Eine vorhandene `.monarch/tasks.md` übernimmt monarch einmalig nach `.agent/tasks.md`.
- Doku angleichen: Die README nennt `skills/<name>/SKILL.md` und nur `codezilla.md` und `minizilla.md`; im Repo liegen `skills/<name>_skill.md` und neun Prompts (je Rolle einer, `finzilla.md` = `integration`, `speczilla.md` = `contract`). Die Rollen-Agenten fehlen in der Setup-Anleitung.

**Offene Fragen**
- F4: Welche „Docs von Q" sind gemeint (Link oder Datei)? Ohne sie bleibt „Agenten aufräumen" offen.
  - Docs von Q sind eine Analyse der Agenten von einem anderen Agenten (Q) - ich hab noch nicht genau reingeschaut, aber beim Überfliegen schon Hinweise auf Redundanzen gefunden. Hier sind alle Links  -  ich hoffe, Du hast Zugriff (sie liegen im Awork und sind "mir mir geteilt":  
https://magenta-breathtaking-masters.awork.com/docs/shared/1b42e738-7d16-4e31-897c-3c4f601d9508  
https://magenta-breathtaking-masters.awork.com/docs/shared/52775a7c-1718-4fb1-af62-e3e90b6be818
https://magenta-breathtaking-masters.awork.com/docs/shared/12c6c255-30ff-4f81-b7df-ef983c24c7e7
https://magenta-breathtaking-masters.awork.com/docs/shared/d51968a8-373d-467e-b01f-7649c3ea4b85
https://magenta-breathtaking-masters.awork.com/docs/shared/d05f4c34-48ac-4d81-b1b9-57fcfbf124d0
https://magenta-breathtaking-masters.awork.com/docs/shared/6d499ecd-a3cb-44ac-a0d0-e8c69a84a8df
https://magenta-breathtaking-masters.awork.com/docs/shared/c465d093-00fd-4578-b190-7da18f7aaba2
https://magenta-breathtaking-masters.awork.com/docs/shared/c4ea9689-be14-4f91-8e16-0a1291aacb00
https://magenta-breathtaking-masters.awork.com/docs/shared/21c8c38b-a3bb-434e-8f70-059c1e599743

- F5: `.agent/` versionieren? Vorschlag: ja. - gern, aber ich möchte nicht zu viele alte Dateien herumliegen haben. Wenn wir Versionieren, dann bitte gleich mit Aufräumregel.
- F6: `AGENTS.md` im Root lassen statt `.agent/agent.md`? Vorschlag: ja. - Ja!

**Abnahme durch Martin**
- Neues Repo mit monarch: `AGENTS.md`, `.agent/tasks.md` und `docs/mission.md` entstehen am richtigen Ort.
- Ein Repo mit alter `.monarch/tasks.md` wird übernommen; README-Setup führt durch alle Rollen-Agenten.

## 0.31.0 – Repos und Arbeitsbereich

**Ziel:** Martin muss sich nie um Arbeitsbereiche kümmern.

**Umfang aus dem To-Do**
- Wird ein weiteres Repo gewählt, legt monarch immer einen Arbeitsbereich an, speichert ihn im monarch-Ordner und hält ihn automatisch aktuell.
- `monarch.reposRoot` entfällt. Die Repo-Liste bekommt **Öffnen …** (Ordnerdialog), ✕ neben jedem Repo (schließt es und entfernt es aus dem Arbeitsbereich) und den Bereich **Letzte** mit den letzten 10 Repos (Klick öffnet und fügt hinzu).

**Ausgangslage**
- Heute wird ein Einzelordner-Fenster zu einem unbenannten Arbeitsbereich; monarch fragt vorher und erlaubt es nur ohne laufende Arbeit, weil VS Code dabei die Erweiterung neu startet. Das gilt auch, wenn sich der erste Ordner eines Arbeitsbereichs ändert. Ohne 0.29.0 bricht dabei jeder Lauf ab.

**Vorschläge**
- Beim ersten weiteren Repo eine Arbeitsbereichsdatei anlegen und öffnen, benannt nach dem ersten Repo, z. B. `Monarch.code-workspace`; danach pflegt VS Code die Ordnerliste selbst in der Datei. 
  - ok, aber wir nennen den Arbeitsbereich immer "monarch.code-workspace"
- Neue Repos immer hinten anfügen. ✕ auf dem ersten Repo nur ohne laufende Arbeit, sonst ein kurzer Hinweis.
- ✕ ist gesperrt, solange ein Chat dieses Repos arbeitet oder Dateien bereithält.
- **Letzte** global speichern; nicht mehr vorhandene Ordner ausblenden.

**Offene Fragen**
- F7: Was ist der „monarch-Ordner": ein fester Ordner im Benutzerverzeichnis (z. B. `~/.monarch/`) oder der interne Speicher der Erweiterung? Vorschlag: `~/.monarch/workspaces/`, damit Martin die Dateien findet. - ok
- F8: Ein Arbeitsbereich je Ausgangsrepo oder einer für alles? VS Code öffnet dieselbe Arbeitsbereichsdatei nur in einem Fenster. Vorschlag: je Ausgangsrepo. - verstehe ich nicht ganz. Die Idee ist: ich mache VS Code auf, gehe zu Monarch, lade über monarch ein repo, lade noch ein Repo und monarch erstellt nun einen Arbeitsbereich. Wenn das noch unklar ist, erkläre mir die Frage.
- F9: Schließt ✕ auch die offenen Chats dieses Repos? Vorschlag: ja, sie bleiben in der History. - ok, ja.

**Abnahme durch Martin**
- Im Einzelordner-Fenster ein zweites Repo wählen: kein Dialog, Arbeitsbereich gespeichert, ein laufender Chat arbeitet weiter.
- ✕ entfernt das Repo, **Letzte** zeigt bis zu 10 Repos, **Öffnen …** fügt einen Ordner hinzu; nach Neustart öffnet sich derselbe Arbeitsbereich.

## 0.32.0 – Einstellungen aufräumen

**Ziel:** Alles in der normalen Einstellungsoberfläche, ohne JSON, und nur Einstellungen, die man wirklich ändert.

**Umfang aus dem To-Do**
- Agenten mit ihrer Adresse direkt in den Einstellungen, kein Bearbeiten der JSON.
- Technische Einstellungen prüfen: Haben sie Sinn, je geändert zu werden?

**Vorschläge**
- Agenten als einzelne Textfelder: `monarch.agent` (Hauptagent), `monarch.coAgent` (Standard-Co-Agent) und je Rolle `monarch.roles.code`, `.debug`, `.test`, `.review`, `.contract`, `.integration`, `.doc`, `.scout`. Jedes Feld nimmt die Adresse des Agenten aus der awork-Web-App oder seine ID; monarch liest die ID heraus und zeigt den Namen aus awork. Ein vorhandenes `monarch.agents` übernimmt monarch einmalig.
- Von heute 21 Einstellungen bleiben 7 plus die Agentenfelder:

| Einstellung | Vorschlag | Grund |
|---|---|---|
| `clientId`, `redirectPort` | bleiben | nur bei abweichender awork-Einrichtung oder Portkonflikt |
| `autoCommit`, `relayTimeout` | bleiben | echte Arbeitsweise |
| `notesPosition`, `actionBarPosition`, `newChatPosition` | bleiben | Layout nach Geschmack |
| `agents` | ersetzt | durch die Agentenfelder |
| `agentFilter` | entfällt | Model-Menü zeigt eigene Agenten zuerst, die übrigen darunter |
| `apiBaseUrl`, `pollInterval`, `syncInterval` | entfallen | feste Werte |
| `maxFolderMB`, `maxSnapshotMB`, `relayDiffMaxKB` | entfallen | feste Werte 20 / 20 / 16 |
| `autoSnapshot` | entfällt | Snapshot immer bei `spawn`, die Briefings verlangen ihn ohnehin |
| `normalizeSuffixCopies`, `normalizeLineEndings` | entfallen | immer an, Warnung bleibt |
| `relayDiff` | entfällt | immer `inline`, große Diffs als Anhang |
| `inputEmptyLines` | entfällt | fest 1 |
| `reposRoot` | entfällt | mit 0.31.0 |

**Offene Fragen**
- F10: Braucht es mehrere Hauptagenten mit eigener Co-Agenten-Crew (heute über die Liste `monarch.agents` möglich) oder reicht eine Crew? Vorschlag: eine Crew. - ja, eine Crew. Die zu managen ist schon Arbeit genug!
- F11: Entfallene Einstellungen ganz streichen oder als undokumentierte Notfallwerte weiter lesen? Vorschlag: streichen. - streichen, die Werte habe ich nie angefasst und hatte nie den Eindruck, dass ich sie sinnvoll anpassen könnte.

**Abnahme durch Martin**
- Einstellungen öffnen: keine JSON-Felder; ein Agent per Adresse eingetragen zeigt seinen Namen; die bisherige Konfiguration ist übernommen.

## 0.33.0 – Dateien löschen und umbenennen

**Ziel:** Agenten können Dateien löschen und umbenennen, mit Auto-Commit als `git rm` bzw. `git mv`.

**Vorschläge**
- Hauptagent: neue Befehle `### ORCA: delete` (je Zeile ein Repo-Pfad) und `### ORCA: move` (je Zeile `<alt> -> <neu>`); monarch führt sie nach der Antwort aus wie eigene Dateien.
- Co-Agenten: dieselben Angaben als `DELETE:`- und `MOVE:`-Zeilen in ihrer Antwort. monarch hält sie bereit wie Dateien, zeigt sie im Relay (`--- <pfad> (staged by <id>, deleted)`) und führt sie erst bei `commit` aus. Der Snapshot berücksichtigt bereitgehaltene Löschungen und Umbenennungen.
- Als rückgängig machbare Bearbeitung in VS Code; mit `autoCommit` als `git rm` / `git mv`, nicht versionierte Dateien werden nur gelöscht.
- Grenzen: nur bestehende Dateien im Repo, nichts in `.git`, keine Ordner rekursiv (leere Ordner räumt monarch weg); bei `move` darf das Ziel nicht existieren.

**Offene Fragen**
- F12: Dürfen Co-Agenten Löschungen und Umbenennungen liefern oder nur der Hauptagent? Vorschlag: beide, bei Co-Agenten nur bereitgehalten bis `commit`. - ja, genau so.
- F13: Bestätigung in monarch vor dem Löschen? Vorschlag: nur bei nicht versionierten Dateien, alles andere ist per Git und Rückgängig wiederherstellbar. - ja, genau so. Die Bestätigung kommt dann direkt im Chat, entweder als Card vom Agenten oder als UI Element überhalb des Chatfensters.

**Abnahme durch Martin**
- Agent löscht eine Datei und benennt eine um: Repo und Git-Status stimmen, **Rückgängig** stellt beides wieder her.
- Eine Co-Agent-Löschung erscheint im Relay und erst nach `commit` im Repo.

## 0.34.0 – Fortschrittsanzeige für große Läufe

**Ziel:** In großen Läufen (bisher bis 22 Pakete, ohne Obergrenze) sieht Martin auf einen Blick, wo der Lauf steht.

**Umfang aus dem To-Do**
- Ein schmaler Balken über der Linie, mit der die Eingabehöhe verändert wird; nur bei einem großen Lauf mit Taskliste und Co-Agenten.
- Aktueller, vorheriger und nächster Schritt; bei mehr Platz mehr Schritte, Zukunft zuerst.
- Laufzeit, grobes ETA, wer gerade woran arbeitet.

**Vorschläge**
- Ein Schritt ist ein Paket der Taskliste (`T<n>`); sein Status (`offen`, `läuft`, `Prüfung`, `fertig`, `geparkt`) als Symbol.
- Datenquellen: die Taskliste (Vertrag aus 0.30.0); die Zeile `TASK: T<n>` im Spawn-Briefing ordnet Co-Agenten den Paketen zu; Zeiten misst monarch selbst an Spawn und Antwort, nicht der Agent.
- Erscheint ab 3 Paketen und dem ersten Spawn, verschwindet nach `stopzilla`.
- Beispielzeile: `✓ T4 · ▶ T5 Relay-Diff – minizilla_3 4:12 · ▶ T6 … · T7 · T8 | 5/12 · 23 min · ETA ~35 min`; ein Klick klappt alle Pakete auf. - liefere mir die Leiste als Dummy vorhab, ich muss das UI abnehmen.
- ETA: Median der fertigen Paketdauern × offene Pakete ÷ parallele Worker (höchstens 3); erst ab 2 fertigen Paketen, auf 5 min gerundet.  
    -> das ist ok, aber warum haben wir höchstens nur 3 Worker?
- Kontextfüllstand: awork liefert je Thread `contextWindowUsageRatio`; ein Warnzeichen beim Hauptagenten ab 80 %, bevor sein Kontext verdichtet wird.
- Die Anzeige ist optionale Arbeit: Sie läuft entkoppelt und hält Relay, Stopp und Abschluss nie auf.
- Entwicklung mit dem Demo-Modus (siehe Wave Factory), damit Oberflächentests ohne Credits laufen.

**Offene Fragen**
- F14: Ist ein „Step" ein Paket (`T<n>`) oder eine Phase (Spawn → Review → Sachprüfung → Commit)? Vorschlag: Paket, die Phase steckt im Status.  - ja, ein Step ist ein Paket, das Paket hat verschiedenen Status, die wir darstellen, gerne einfach als Icons
- F15: Kontextfüllstand mit aufnehmen? Vorschlag: ja. - unbedingt, den Füllstand nehmen wir aber als generelles Element in der Leiste über den Chatinput auf (dort, wo Credits stehen). Der Copilot stellt es als Ring dar, der sich füllt. Wir sind in dieser Leiste eher textlich unterwegs, dann wäre eine % Angabe konsequent. Diese steht dann mit im Satz Credits und Anzahl der Co-Agenten.

**Abnahme durch Martin**
- Lauf mit mindestens 5 Paketen: Balken erscheint, zeigt laufende Pakete mit Co-Agent und Laufzeit, aktualisiert sich, ETA plausibel, verschwindet am Ende.
- Kleiner Lauf: kein Balken.

## Zur Diskussion

### Lokale Tests statt Sandbox – spart das Credits?

Idee aus dem To-Do: wie bei Copilot erzeugt der Agent Befehle und Skripte, sie laufen in VS Code, der Agent sieht die Ergebnisse.

- Einschätzung (Annahme, nicht gemessen): Credits entstehen vor allem pro Modellschritt, weil jeder Werkzeugschritt den Kontext erneut verarbeitet. Lokale Läufe sparen die Setup- und Testschritte in der Sandbox (Node-Download, jsdom), kosten aber je Ergebnis eine weitere Runde. Geht diese an den Hauptagenten (hohes Modell, großer Kontext), kann sie teurer sein als die Co-Agent-Schritte.
- Vorschlag: erst messen. Dasselbe Review einmal mit Sandbox-Tests und einmal mit lokalem Lauf, Credits aus dem Relay vergleichen.
- Lohnt es sich: `### ORCA: run` mit Befehlszeilen; monarch zeigt jeden Befehl als Karte (Ausführen / Ablehnen), führt ihn mit Zeitlimit im Repo aus und schickt Exit-Code und die letzten 200 Zeilen an den anfragenden Agenten oder per `send` an einen Co-Agenten.
- Sicherheit: Die Befehle laufen mit Martins Rechten auf seinem Rechner, also nie ohne Bestätigung, ohne Netzwerkzugriffe und nie gegen Produktivsysteme.
- F16: Messung zuerst? Und später Bestätigung je Befehl oder eine Liste erlaubter Befehle (z. B. `node test/*_test.js`)?

    . entscheidung: nein, wir verwerfen das komplett und bleiben beim verhalten von heute.


### Private Repos

- Ausgangslage: Der Hauptagent liest das Repo über den Link, Co-Agenten holen den Basisstand per `git clone` (`AGENTS.md`). Beides geht bei privaten Repos nicht ohne Zugang. Ob der in awork verbundene GitHub-Konnektor private Repos lesen kann, ist ungeprüft; ein Test mit einem privaten Repo klärt das. - doch, das ist getestet und es geht nicht - daher kommt der Wunsch.
- Vorschlag ohne GitHub App: monarch ist die Brücke, das lokale git hat den Zugang schon.
  - Der Snapshot bringt den Basisstand mit, z. B. als `BASE.patch` mit den lokalen Änderungen gegen `HEAD`; Co-Agenten brauchen kein `git clone` mehr.
  - Für nicht geklonte Repos `ATTACH: gh:<owner>/<repo>:<pfad>` über die in VS Code eingebaute GitHub-Anmeldung. Das Token bleibt in VS Code, kein Agent sieht es.
- GitHub App: nicht empfohlen. Sie braucht einen eigenen Server für ihren privaten Schlüssel und müsste Tokens an die awork-Agenten weiterreichen.
- Alternative ohne Änderung an monarch: ein rein lesender, auf einzelne Repos beschränkter GitHub-Token als Zugangsdaten eines awork-Skills. Risiko: Das Token liegt in der Sandbox der Agenten.
- F17: Geht es nur um lokal geklonte Repos (dann reicht der Basisstand im Snapshot) oder auch um fremde, nicht geklonte private Repos?
  - es geht nur um eigene, lokal geclonte Repos. Diese habe ich jetzt immer öffentlich auf Github hochgeladen, damit der Agent den Repo-Stand sehen kann, würde ich gerne aber nicht mehr machen. Der Agent kann im Grunde sehen, was ich im VSCode offen habe, der stand dort ist ja identisch mit dem Online Stand. Monarch müsste dann das Repo aber zugänglich machen, der Agent bleibt ja weiterhin extern in der Cloud. Wie kann man das realisieren?

### Ideen aus Wave Factory

Quelle: [georgwinter89-cloud/wave-factory](https://github.com/georgwinter89-cloud/wave-factory#look-first-without-a-wave). Für monarch passend:

1. **Demo-Modus** („Look first, without a wave"): `monarch: Demo` spielt einen erfundenen Lauf mit Spawns, Relay, Rückfragen und Fortschritt gegen ein nachgebautes awork ab – zum Ausprobieren für Kollegen und zum Entwickeln der Oberfläche ohne Credits. - nein, brauch ich nicht.
2. **Tests nicht unbemerkt aufweichen:** Das Relay warnt, wenn bereitgehaltene Dateien Tests löschen oder Prüfungen entfernen, z. B. `warning: tests changed: vscode/test/x_test.js -12`. - brauch ICH nicht, aber wenn das für den Agenten oder Co-Agenten wichtig ist, dann gern.
3. **Antwort auf jeden Befund:** Der Reviewer-Bericht bekommt `FINDINGS:` mit „behoben", „abgelehnt mit Grund" oder „später" – nichts fällt still weg (Änderung im Skill). - prüf bitte nochmal, ob das sinnvoll ist. Ich brauch in der Regel keine Historie, warum irgendwas abgelehnt wurde oder was behoben wurde. Alles, was noch nicht umgesetzt ist, steht weiter inn der mission.md, alles andere ist kein problem mehr und ploppt wieder auf, wenn es zu einem wird. 
4. **Liste zum Ausprobieren:** je Release, was Martin eintippt oder klickt und was er sehen soll – hier schon als **Abnahme** je Release. - ja, das ist sinnvoll. bei vielen Releases weiß ich selbst nicht mehr, was alles verändert wurde und komplexe apps sind nicht schnell geprüft. Wichtig für diese liste ist mir aber: ich möchte nicht prüfen, ob button x macht, was button x laut code machen soll. Dafür haben wir tests. Ich möchte prüfen, ob button x sich richtig anfühlt, responsiv ist, im Buttontext klar, oder ob der das Layout sprengt. Ich möchte prüfen, ob klickwege klar sind und anwendungskonzepte sortiert. Das ist ein extra punkt, aber wir sollten gleich mit aufnehmen: wenn wir größere Anwendungen bauen (falls der Agent unsicher ist, was eine größere Anwendung ist, soll er fragen, ob dies jetzt eine ist), besonders mit UI, dann muss das UI und UX von anfang an auf regeln basieren. Diese müssen zuerst definiert werden. Ich versuche auch daran zu denken, aber lass es uns verbindlich als Regel festhalten: spätestens wenn wir UI bauen, müssen UI regeln definiert werden, zumindest muss der Agent einmal nachfragen, ob wir Regeln definieren wollen.
5. **`monarch: Doctor`:** prüft Anmeldung, Agenten-IDs, Client-App, Port und git im PATH und nennt Fehler mit Abhilfe; hilft Kollegen beim Einrichten. - nein, dann habe ich lieber eine gute Doku
6. **Commit nennt seine Agenten:** Auto-Commit mit einer Zeile wie `Co-agents: minizilla_3, reviewzilla_4`. - ich sehe nicht, was das bringt - bitte erklären.
7. **Suche nach Zugangsdaten vor `commit` und `push`:** bereitgehaltene Dateien auf Token-Muster prüfen und warnen. - nein, wie geschrieben, lieber eine gute Doku

Nicht passend: eigene Arbeitsordner je Paket, Rust-spezifische Prüfungen, Speicherlimits für Builds – die Co-Agenten laufen in awork, nicht auf Martins Rechner.

- F18: Welche davon übernehmen? Vorschlag: 1 mit 0.34.0, 2 und 5 als kleine Pakete in einem der nächsten Releases.  
So gut wie keine. Schade!  
Was ist mit der "Lane", mir schien, dass die nötigen Schritte pro Welle und Paket vordefinierte schritte haben. Können wir da noch was lernen und übernehmen? 
  
  
Screenshots UI: das ist noch eine ergänzung: ich habe viele Runde gedreht und das UI meiner App im detail angepasst. Das war aufwendig zu beschreiben und abzustimmen. Manchmal gab es nach 4 Runden noch fehler. Ich denke, manchmal wäre ein Screenshot klarer, aber ich kann über monarch heute keine Bilder dem Chat hinzufügen. Diese Option sollten wir prüfen. Wenn Bilder hinzugefügt werden können, sollten diese aus der Zwischenablage kommen können. Der Usecase ist, ich mache ein Screenshot mit dem OS Tool und drücke STRG+V im Chat und der Screenshot wir eingefügt. Es reicht, wenn er als Dateipfad im Chatfenster steht (so als hätte ich Current File gedrückt). Als Bildvorschau brauch ich ihn erstmal nicht.