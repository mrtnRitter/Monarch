# To-do Monarch – Horde der Minis

Herkunft: Auswertung des Chats „Marathon 2.0 – Release Freigaben & Besitz“ (27.11.2026).
Credits Hauptagent 2219 : Co-Agenten 149 (etwa 15 : 1), Laufzeit eines Releases 3–4 h.

## Erkenntnisse

- Die Kosten des Hauptagenten ergeben sich aus der **Zahl der Weckrunden × Kontextgröße**. Jede Runde liest Chat, Anweisungen, Skill und Diffs neu, ein Co-Agent startet dagegen frisch mit einem kurzen Briefing.
- Treiber der Weckrunden in diesem Release:
  - Pläne prüfen und „GO“ senden: etwa 14 Pakete mit plan-first, je 1–2 Runden extra
  - Reviewer nach jeder Welle selbst starten: 8 Wellen
  - Diffs lesen für die Sachprüfung: 20–40 KB je Welle
  - Wartezeit abgelaufen mit `wait`: mindestens 3×, ein Gesamt-Review abgebrochen (minizilla_32)
  - Fehler in der Testumgebung: 2 Runden (Node fehlte)
  - Spec, README und Taskliste selbst geschrieben
  - Code gelesen, um Briefings zu schreiben
- Laufzeit: 8 Wellen nacheinander, jeder Co-Agent baut die Umgebung neu auf, die Gesamtsuite brauchte drei Reviewer.

## 1. Rollen der Minis

Grundsätze:
- Jede Rolle ist ein eigener Co-Agent mit kurzer Rollenbeschreibung.
- Was für ein Projekt gilt, steht in dessen `AGENTS.md`, nicht in der Rolle.
- Das Briefing enthält nur noch das Paket selbst.
- Die genauen Rollenbeschreibungen entstehen im anderen Thread.

| Rolle | Grobe Aufgabe | Liefert | Schreibt |
|---|---|---|---|
| **Scout-Mini** | Liest Repo, `AGENTS.md`, Spec und Mission-Log. Kartiert betroffene Dateien und Zeilen, Signaturen, Tests, Altverweise und Risiken. Entwirft Paketschnitt und Briefing-Rohfassungen (FILES, INTERFACES consumes, Testdateien). | Bericht und Entwurf für `tasks.md` | nichts |
| **Code-Mini** | Setzt genau ein Paket nach Briefing um, samt Tests. Folgt `AGENTS.md`. Plant nur zuerst (plan-first), wenn das Briefing es verlangt. | Dateien und Bericht | Code und Tests |
| **Debug-Mini** | Bei unklarer Fehlerursache: Fehler nachstellen, Ursache belegen, kleinste Korrektur mit Regressionstest (am Basisstand FAIL, danach PASS). | Ursache, Korrektur, Test | Code und Tests |
| **Test-Mini** | Querschnittsänderungen an Tests (wie T13: Sperr-Token in fünf Testdateien), gemeinsame Fixtures und Helfer, Inventar und Aufräumen der Tests, Testtempo, Testkarte in `AGENTS.md`. | Tests und Inventar | nur Tests |
| **Review-Mini** (technisch) | Startet automatisch nach Worker oder Welle. Führt die DONE-WHEN-Befehle und die betroffenen Tests aus, prüft Build und Diff gegen das Briefing, behebt Kleinigkeiten. Pflichtbericht VERDICT/RUN/FILES/DEVIATIONS/FIXED. | Bericht | nur kleine Korrekturen |
| **Vertrags-Mini** (fachlich) | Prüft gegen Spec und Mission-Log Punkt für Punkt: Texte wörtlich, Rechte- und Fehlerfälle, Wartestellen und Endbedingungen. Liefert eine Checkliste mit Datei:Zeile und markiert nur Abweichungen und Stellen für die Stichprobe des Hauptagenten. Ersetzt das Lesen aller Diffs. | Checkliste | nichts |
| **Integrations-Mini** | Am Release-Ende: Gesamtsuite (bei Bedarf verteilt), Migration hin und zurück, Altverweise im Produktivcode, Build, Konflikte zwischen Paketen. | Bericht | nur kleine Korrekturen |
| **Doku-Mini** | README, Nachträge in der Spec, Haken im Mission-Log, Pflege von `AGENTS.md`. Arbeitet aus den Entscheidungen in `tasks.md`. | Doku-Dateien | nur Doku |

Beim Hauptagenten bleiben:
- Pakete schneiden und entscheiden
- Rückfragen an Martin
- Pläne mit echtem Gestaltungsspielraum freigeben
- Stichprobe an den Stellen, die der Vertrags-Mini markiert
- `commit` und `stopzilla`

## 2. Funktionen in monarch

- [x] **Automatisches Review nach GO (Priorität 1, von Martin bestätigt):** Ein `spawn` mit `AFTER:` auf einen plan-first-Worker ist erlaubt, wenn er in derselben Antwort wie das GO per `send` kommt. Er startet nach `STATUS: done`, ohne den Hauptagenten zu wecken.
- [x] **Rollen zuordnen:** je Rolle eine eigene Co-Agent-ID in der Konfiguration. `spawn` wählt den Co-Agenten über die Rolle (z. B. `ROLE: review`).
- [x] **Kurzer Relay:** Bei `VERDICT: pass` nur Bericht und Dateiliste. Diffs nur für Pakete der Stufe B oder auf Anforderung per `inspect`. `relayDiffMaxKB` deutlich senken.
- [x] **Längeres Relay-Timeout** für Reviewer und Integration (1500–1800 s), am besten je `spawn` einstellbar.
- [x] **Fortschritt immer lesbar:** In diesem Chat kam die Meldung „relayTimeout reached“ zweimal ohne Abschnitt `progress`. Ohne Fortschritt lässt sich `wait` nicht von `cancel` unterscheiden.
- [x] **`AGENTS.md` automatisch anhängen,** wenn das Repo eine hat, so wie den Snapshot.
- [x] **Download im Chat ohne Repo:** ein Ordner in `output/` (z. B. `output/_chat/`), den monarch nicht ins Repo schreibt. Heute landet jede Datei aus `output/` im Repo, auch reine Downloads wie diese Datei.
- [ ] Optional: Statuswechsel (läuft, answered, cancelled) automatisch in `.monarch/tasks.md` vermerken. (nicht umgesetzt)

## 3. Regeln (Skill `monarch-main-agent`, Anweisungen CodeZilla, Rollen)

- [x] **Pflichtenheft streichen.**
  - Eigene Entwicklung des Hauptagenten: nur die README zur Freigabe, oder der Schritt wird übersprungen.
- [x] **`AGENTS.md` ist Pflicht bei Entwicklung mit Minis.** Sie enthält alles, was sonst jedes Briefing wiederholt: Setup, Tests, Konventionen, Ordnerkarte, Testkarte, Grenzen. Der Hauptagent lässt sie vor der ersten Welle anlegen oder aktualisieren (Doku-Mini). Jedes Briefing hängt sie an.
- [x] **Mission-Log ist Pflicht bei mehrstufiger Entwicklung:** geplante Releases, Abnahmen und freie Ideen. Er ist der Fahrplan; die Spec ist der Vertrag. Beide gehören dem Hauptagenten: Er gliedert sie so, wie er sie braucht.
- [x] **plan-first nur bei echtem Spielraum** oder unklarer Fehlerursache, sonst `direct`. Briefings mit festen Schnittstellen und Texten machen das möglich.
- [x] **Sachprüfung** über die Checkliste des Vertrags-Minis und eine Stichprobe des Hauptagenten statt aller Diffs.
- [x] **Pakete der Stufe A gesammelt prüfen** (ein Review für mehrere Wellen), wenn keine spätere Welle auf ihnen aufbaut.
- [x] **Wellen überlappen:** Die nächste Welle startet, sobald die Worker fertig sind, nicht erst nach dem Review, wenn sie nicht vom Ergebnis des Reviews abhängt. Fällt ein Review durch, läuft nur die Korrektur nach.
- [x] **Ein Chat pro Release.** Der Stand steht in `tasks.md` und im Mission-Log; lange Chats machen jede Runde teurer.
- [x] **Kürzere Briefings:** ENVIRONMENT und Konventionen mit „siehe AGENTS.md“, ergänzt nur um Abweichungen.
- [x] **Lehren aus diesem Release:**
  - Den Setup-Befehl im Briefing nie weglassen (minizilla_29 hatte deshalb kein Node).
  - grep-Kriterien gegen Altverweise nur auf den Produktivcode richten (minizilla_33 fiel an gewollten Treffern in Tests durch).

## Reihenfolge

1. Automatisches Review nach GO
2. Rollen in monarch, danach die Rollenbeschreibungen (anderer Thread)
3. Regeln in Skill und CodeZilla-Anweisungen (Pflichtenheft weg, `AGENTS.md` und Mission-Log Pflicht)
4. Kurzer Relay, Timeout, Fortschritt
5. Download-Ordner ohne Repo
