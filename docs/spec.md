# Spec – monarch

Vertrag für Dateien, Formate und Abläufe, die monarch liest oder schreibt. Abschnitte mit „fest“ ändert kein späterer Release (Großer Lauf, `docs/mission.md` 0.28.0 „Technik“).

## 1. Projektstruktur (fest, ab 0.28.0)

- `.agent/` ist versioniert und enthält nur den laufenden Release: `.agent/tasks.md`.
- `.monarch/` bleibt lokal und ignoriert: `.monarch/bigrun.json`, `.monarch/downloads/`.
- `docs/mission.md` (Fahrplan, ersetzt `docs/mission-log.md`), `docs/spec.md` (dieser Vertrag), `docs/ui-rules.md` (UI-Regeln), `AGENTS.md` (Konventionen).
- Migration: Fehlt `.agent/tasks.md` und gibt es `.monarch/tasks.md`, verschiebt monarch die Datei einmalig nach `.agent/tasks.md` (Umbenennen, Inhalt unverändert).

## 2. `.agent/tasks.md` (fest)

- Maßgeblich ist die erste Markdown-Tabelle, deren Kopfzeile genau diese Zellen hat (getrimmt): `ID | Paket | Dateien | Abhängig von | Modus | Review | Status`. Sie endet an der ersten Zeile, die nicht mit `|` beginnt.
- Zellen werden getrimmt; `\|` ist ein wörtlicher senkrechter Strich. Zeilen mit leerer `ID` werden übersprungen.
- `ID`: `T<n>`. `Abhängig von`: `–`, `-` oder leer = keine; sonst kommagetrennte IDs.
- `Status` beginnt mit einem Statuswort: `offen`, `läuft`, `Prüfung`, `fertig`, `geparkt` (Groß-/Kleinschreibung egal). `läuft (<co_agent_id>)` nennt den Co-Agenten. Unbekannt = `null` (zählt wie `offen`).
- Aufräumregel: Beim Abschluss eines Releases leert der Hauptagent die Datei (Abschnitt bleibt leer oder Datei ohne Tabelle).

## 3. `docs/mission.md` – Übersichtstabelle (fest)

- Maßgeblich ist die erste Markdown-Tabelle mit der Kopfzeile `Release | Thema | Voraussetzung | Review | Status` (Regeln wie Abschnitt 2).
- `Status` beginnt mit einem Statuswort: `geplant`, `bereit`, `in Arbeit`, `umgesetzt`, `abgenommen`, `geparkt`; danach darf ` – <Hinweis>` folgen (Gedankenstrich oder `-`). Unbekannt = `null`.
- `Voraussetzung`: `–`, `-` oder leer = keine; sonst kommagetrennte Release-Nummern.
- Der Hauptagent setzt einen Release zu Beginn auf `in Arbeit` und in der Antwort mit `commit` und `stopzilla` auf `umgesetzt`.

## 4. Spawn-Briefing und Paketzuordnung (fest)

- Die erste Zeile `TASK: T<n>` eines Spawn-Briefings ordnet den Co-Agenten dem Paket `T<n>` zu (Regex `^\s*TASK:\s*(T\d+)\b`, mehrzeilig, Groß-/Kleinschreibung egal, gespeichert als `T<n>`). Ohne Zeile: kein Paket.
- Rolle → Phase: `review`/`reviewer` → Rolle `Review`, `contract` → `Contract`, alle anderen und ohne `ROLE:` → `Worker`. Arbeitet ein `Worker`: Paket `läuft`; arbeitet `Review` oder `Contract`: Paket `Prüfung`.
- Zeiten misst monarch: `first_started_at` (erster Start), `started_at` (letzter Start, auch nach `send`), `ended_at` (Ende des letzten Laufs), `answered` (letzter Lauf erfolgreich beantwortet). `stopzilla` und `cancel` ändern `ended_at` und `answered` eines beendeten Laufs nicht.
- Job: `job_open` wird beim ersten `spawn` eines Chats `true` und mit `stopzilla` `false`.

## 5. Paketstatus in der Anzeige

Interne Schlüssel: `open`, `run`, `review`, `done`, `parked` (Anzeige: Kreis, Dreieck, Lupe, Haken, Pause).

1. Taskliste `fertig` → `done`, `geparkt` → `parked`.
2. Sonst arbeitet ein Co-Agent des Pakets: `review`, wenn ein arbeitender `Review`/`Contract` dabei ist, sonst `run`; `who` = dieser Co-Agent (bei mehreren der zuletzt gestartete), `since` = sein `started_at`.
3. Sonst Taskliste `Prüfung` → `review`, `läuft` → `run`; Taskliste `offen`/`null` mit Co-Agenten → nach der Rolle des zuletzt gestarteten (`review` oder `run`); ohne Co-Agenten → `open`. In diesem Fall `since = null`.
- Paketdauer (nur `done`): frühestes `first_started_at` bis spätestes `ended_at` seiner Co-Agenten; ohne Co-Agenten `null`.
- Co-Agent-Status: arbeitet → `run`, wartet auf `AFTER:` → `open`, `answered` → `done`, sonst `cancelled`.

## 6. Fortschrittsleiste

- Release-Lauf: sichtbar, wenn die Taskliste mindestens 3 Pakete hat und `job_open` gilt; sonst verborgen.
- Großer Lauf: sichtbar im Chatbereich des Laufs vom Start bis zum Ende, auch ohne Taskliste.
- Release-Laufzeit: ab frühestem `first_started_at` der Co-Agenten (Großer Lauf: `started_at` des Releases).
- **ETA Release** (Minuten): ab 2 `done`-Paketen mit Dauer: Median der Dauern × offene Pakete (nicht `done`/`parked`) ÷ Parallelität; vorher `null`, ohne offene Pakete `0`. Parallelität = Summe der Laufzeiten aller `Worker`-Läufe ÷ Länge der Vereinigung dieser Zeitintervalle (laufende bis jetzt), mindestens 1.
- **ETA Großer Lauf**: `null`, solange kein Release fertig ist oder die Release-ETA `null` ist; sonst Release-ETA + Median der fertigen Release-Dauern × offene Releases; ohne Rest `0`.
- Rundung: `max(5, round(m / 5) * 5)`, `0` bleibt `0`. Anzeige `ETA –`, `ETA ~<m>`, bei `0` `fertig`.
- Strich: Release-Lauf `fertig/gesamt`; Großer Lauf `(fertige Releases + fertig/gesamt des laufenden) ÷ Releases`.
- Die Anzeige ist optionale Arbeit: entkoppelt, entprellt, mit Zeitlimit beim Lesen; sie hält Relay, Stopp und Abschluss nie auf.

### Anzeigemodell (Host → Chatfenster, `{type: 'progress', model}`; `model = null` blendet aus)

```text
model = { mode: 'release'|'bigrun', now, release: {id, name, blocked}, packages: [Package], done, total,
          started_at, eta_min, fill, run: null | {done, total, started_at, eta_min, releases: [ReleaseRow]} }
Package    = {id, name, status, who, since, duration_ms, agents: [Agent]}
Agent      = {id, role: 'Worker'|'Review'|'Contract', status: 'open'|'run'|'done'|'cancelled', started_at, ended_at}
ReleaseRow = {id, name, status: 'open'|'run'|'blocked'|'done', package_count, duration_ms, started_at, packages: [Package]|null}
```
Zeiten in ms seit Epoche; `release.id/name` im Release-Lauf `null`.

## 7. ORCA `bigrun` (fest)

- `### ORCA: bigrun` ohne Ziel und Body. Der Hauptagent gibt ihn aus, wenn nach einer Aktualisierung von `docs/mission.md` mindestens ein Release auf `bereit` steht und alle übrigen `umgesetzt`, `abgenommen` oder `geparkt` sind.
- monarch prüft den Umfang (Abschnitt 8) und zeigt bei Erfolg die Vorschlagskarte; Ergebniszeile `bigrun: proposed <n> releases (<erster> – <letzter>)`, sonst abgelehnt mit `bigrun: <release> is <status>` bzw. `bigrun: no release is bereit`.

## 8. Großer Lauf

- **Umfang:** alle Releases mit `bereit` in Tabellenreihenfolge; `umgesetzt`, `abgenommen`, `geparkt` werden übersprungen; ein Release mit `geplant`, `in Arbeit` oder unbekanntem Status verhindert den Start.
- **Vorschlagskarte:** „Großer Lauf: <n> Releases nacheinander umsetzen (<erster> – <letzter>)?“, Hinweis „Jeder Release bekommt einen eigenen Chat. Anhalten: monarch: Stop big run“, Knöpfe **Starten** / **Später**. Befehl `monarch: Start big run` zeigt dieselbe Karte im aktiven Chat oder setzt einen angehaltenen bzw. unterbrochenen Lauf fort.
- **Ablauf:** je Release ein neuer Chat im selben Chatbereich mit demselben Hauptagenten und Repo. Vorher: Voraussetzungen `umgesetzt`/`abgenommen` (sonst Pause `prerequisite`), keine bereitgehaltenen Dateien (sonst Pause `staged`).
- Startnachricht: `Großer Lauf: Setze Release <x> laut \`docs/mission.md\` um. Frag nur bei einer Blockade.`
- Fortsetzen nach Neustart: zuerst Agent und Co-Agenten des unterbrochenen Chats stoppen wie `stopzilla`, dann neuer Chat mit `Großer Lauf: Setze Release <x> laut \`docs/mission.md\` fort. Der vorige Chat wurde unterbrochen; nicht übernommene Lieferungen fehlen. Gleiche \`.agent/tasks.md\` mit dem Repo ab.`
- **Fortsetzen nach Pause `error`:** Lief der Release schon (`status: running`), gilt der Weg wie nach einem Neustart (alten Chat stoppen, Fortsetzungsnachricht); scheiterte schon sein Start, steht er wieder auf `open` und startet normal.
- **Weiter oder Pause:** Endet ein Agentenlauf des Lauf-Chats (busy → idle), liest monarch die Übersichtstabelle: `umgesetzt`/`abgenommen` und kein Co-Agent arbeitet oder wartet → Release fertig, nächster startet; sonst Pause `blocked` mit genau einer Benachrichtigung je Pause. Wird der Chat wieder busy (Antwort von Martin), läuft der Lauf weiter. Bei Pause `prerequisite` oder `staged` prüft monarch nach jedem Ende eines Agentenlaufs in diesem Chat die Bedingung neu: erfüllt → der Release startet; sonst bleibt die Pause ohne neue Benachrichtigung.
- **Stop im Chat:** Pause `manual`, ohne Benachrichtigung; eine neue Nachricht setzt fort.
- **`monarch: Stop big run`:** läuft ein Release, hält der Lauf nach ihm an (`stop_after_current`); ist er angehalten oder unterbrochen, endet er sofort.
- **Neustart von VS Code:** `running`/`paused` wird `interrupted`; Benachrichtigung mit **Fortsetzen**.
- Ein Großer Lauf je VS-Code-Fenster. Er gehört zu genau einem Chatbereich (Vergleich über das Port-Objekt, nicht über Repo oder Agent).
- **Schutz des Lauf-Chats:** Solange der Lauf aktiv ist, lehnt monarch in seinem Chatbereich Neuer Chat, Chat öffnen, Chat übernehmen, Löschen des laufenden Chats, Wechsel von Agent oder Repo und Schließen des Bereichs ab: `In diesem Chat läuft ein Großer Lauf. Zuerst beenden: monarch: Stop big run`.
- **Klick auf Starten, während der Agent noch arbeitet:** Der Lauf startet, sobald dieser Agentenlauf endet.

Texte für den Nutzer (Deutsch). Ergebniszeilen der ORCA-Befehle (z. B. `bigrun: proposed …`) bleiben englisch, weil sie auch an den Agenten gehen; ihre Anzeige stellt 0.38.0 um.

| Anlass | Benachrichtigung | Knopf |
|---|---|---|
| Pause `blocked` | `Großer Lauf angehalten: <x> wartet auf Deine Antwort.` | Zum Chat |
| Pause `prerequisite` | `Großer Lauf angehalten: <x> braucht <y> (Status: <s>).` | Zum Chat |
| Pause `staged` | `Großer Lauf angehalten: Im Chat von <x> sind noch Dateien bereitgehalten.` | Zum Chat |
| Pause `error` | `Großer Lauf angehalten: <x> konnte nicht starten (<grund>).` | Zum Chat |
| Neustart | `Großer Lauf unterbrochen bei <x>.` | Fortsetzen |
| Stop angefordert | `Großer Lauf hält nach <x> an.` | – |
| angehalten | `Großer Lauf angehalten nach <x>.` | – |
| fertig | `Großer Lauf fertig: <n> Releases umgesetzt.` | – |
| Stop ohne Lauf | `Kein Großer Lauf aktiv.` | – |
| Start abgelehnt | `Großer Lauf startet nicht: <x> steht auf <status>.` / `Großer Lauf startet nicht: Kein Release steht auf bereit.` / `Großer Lauf startet nicht: docs/mission.md ist nicht lesbar.` / `Ein Großer Lauf läuft bereits.` Unbekannter Status: `unbekannt`. | – |

Schrittzeilen: `Großer Lauf: gestartet (<n> Releases)`, `Großer Lauf: <x> gestartet`, `Großer Lauf: <x> fertig`, `Großer Lauf: angehalten (<grund>)`, `Großer Lauf: fortgesetzt`, `Großer Lauf: beendet`, `Großer Lauf: fertig`. Der `<grund>` in der Benachrichtigung zu `error` ist deutsch, z. B. `Zeitlimit überschritten`, `Der Agent arbeitet noch`. In den Schrittzeilen gilt für `<grund>`: `blocked` → `wartet auf Antwort`, `manual` → `Stop`, `prerequisite` → `Voraussetzung fehlt`, `staged` → `Dateien bereitgehalten`, `error` → `Fehler`, `restart` → `Neustart`.

### `.monarch/bigrun.json` (fest, `version: 1`)

```json
{
  "version": 1,
  "state": "running | paused | interrupted | stopped | done",
  "pause": null,
  "stop_after_current": false,
  "repo": "<Ordnername>", "repo_path": "<Pfad>", "agent_id": "<Hauptagent>",
  "started_at": 0, "ended_at": null, "current": 0,
  "releases": [
    { "id": "0.29.0", "name": "<Thema>", "requires": ["0.28.0"], "status": "open | running | done",
      "thread_id": null, "started_at": null, "ended_at": null, "packages": null }
  ]
}
```
- `pause`: `null` oder `{reason: 'blocked'|'manual'|'prerequisite'|'staged'|'error'|'restart', release, since, detail, notified}`.
- `packages`: zuletzt bekannte, nicht leere Paketliste des Releases im Format `Package` (Abschnitt 6). Bei Abschluss eines Releases werden nicht geparkte Pakete auf `done` gesetzt und die Liste eingefroren.
- `thread_id`: gespeichert, sobald der Thread des Release-Chats existiert, nicht erst am Ende des Laufs; sonst ließe sich der Chat nach einem Neustart nicht stoppen.
- Unbekannte, unvollständige oder beschädigte Datei (ein Feld fehlt oder hat den falschen Typ): kein Lauf (Warnung im Log), nie Absturz. Fehlende Datei: kein Lauf, keine Warnung.

## 9. Chat-Port und Hooks (Chatbereich ↔ Großer Lauf)

- Jeder Chatbereich liefert genau ein gleichbleibendes Port-Objekt: `{view, repo: {name, path}, agent_id, thread_id(), staged_count(), co_agents_active(), busy(), begin(text, {signal}), stop_thread(thread_id, {signal}), reveal()}`. `co_agents_active()` zählt Co-Agenten in `working` oder `waiting`; `busy()` = der Hauptagent dieses Chats arbeitet.
- `begin`: bricht bei abgebrochenem `signal` ohne Wirkung ab; sonst neuer Chat, Nachricht senden ohne auf die Antwort zu warten. Ein Abbruch vor dem Absenden verhindert das Absenden, ein späterer stoppt den Agenten dieses Chats, ohne `on_manual_stop` auszulösen.
- `stop_thread`: lädt den gespeicherten Chat dieses Threads und stoppt Agent und Co-Agenten wie `stopzilla`; ohne gespeicherten Chat nur Abbruch des Threads; scheitert dieser Abbruch (beendete Läufe lassen sich nicht abbrechen), wird das nur geloggt und das Fortsetzen geht weiter. Bei schon abgebrochenem `signal` ohne Wirkung; ein begonnener Stopp läuft zu Ende.
- Hooks des Chatbereichs (alle mit dem Port, nie abgewartet, Fehler nur geloggt): `on_busy` (Wechsel idle → busy), `on_idle` (busy → idle), `on_manual_stop` (vor Stop im Chat), `on_progress(port, model)`, `on_bigrun_command(port, {signal}) → {ok, line, card?}`, `on_bigrun_start(port)`, `on_bigrun_later(port)`, `bigrun_for(port) → Zustand|null`, `reveal(port)`.
- Vorschlagskarte im Chatfenster: Nachricht `{type: 'message', item: {role: 'bigrun', count, first, last}}`; Knöpfe senden `{type: 'bigrun_start'}` bzw. `{type: 'bigrun_later'}`.
- `read_mission({signal, repo: {name, path}})` liest `docs/mission.md` des Repos aus dem Lauf, ohne aktiven Lauf des vorschlagenden Chats. `propose` liefert bei Ablehnung zusätzlich `text`, die deutsche Meldung aus Abschnitt 8.
- Schrittzeilen zu einem Start (`gestartet`, `fortgesetzt`) gibt BigRun erst nach `begin` aus, weil `begin` den Verlauf leert. `record_packages` löst kein `on_change` aus, sonst entsteht eine Schleife mit `on_progress`.
