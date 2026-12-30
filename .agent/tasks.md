# Taskliste – monarch 0.28.0 (Großer Lauf mit Fortschrittsleiste)

## Globale Vorgaben

- Version: `0.28.0` (`vscode/package.json`, VSIX `vscode/monarch-0.28.0.vsix`)
- Verträge: `docs/spec.md` Abschnitte 1–8; Entscheidungen: `docs/mission.md` 0.28.0 Nr. 1–20
- Gestaltung: `docs/ui-mockup.html` (Abschnitt „0.28.0“), Regeln: `docs/ui-rules.md`
- Oberflächentexte Deutsch, Du-Form; Schritt-, Relay- und ORCA-Ergebniszeilen englisch
- Befehle: `monarch.startBigRun` = „monarch: Start big run“, `monarch.stopBigRun` = „monarch: Stop big run“
- Taskliste `.agent/tasks.md`, Lauf-Zustand `.monarch/bigrun.json`, Fahrplan `docs/mission.md`
- Farben und Abstände nur aus VS-Code-Theme-Variablen; Balken 22 px, Strich 2 px, Liste höchstens 45 % Fensterhöhe

## Pakete

| ID | Paket | Dateien | Abhängig von | Modus | Review | Status |
|---|---|---|---|---|---|---|
| T1 | UI-Regeln | docs/ui-rules.md | – | direct | B | fertig |
| T2 | Parser Taskliste und Mission | vscode/src/mission.js, vscode/test/mission_test.js | – | direct | B | fertig |
| T3 | Session: Paketzuordnung, Zeiten, Job, ORCA bigrun | vscode/src/session.js, vscode/test/session_progress_test.js | – | direct | B | fertig |
| T4 | Anzeigemodell und ETA | vscode/src/progress.js, vscode/test/progress_test.js | T2, T3 | direct | B | fertig |
| T5 | Großer Lauf: Ablaufsteuerung | vscode/src/bigrun.js, vscode/test/bigrun_test.js | T2 | direct | B | fertig |
| T6 | Fortschrittsbalken | vscode/media/progress.js, vscode/media/progress.css, vscode/media/chat.js, vscode/src/chat_html.js, vscode/test/webview_progress_test.js, vscode/test/webview_notes_test.js | T1 | direct | B | fertig |
| T7 | Aufklappliste | vscode/media/progress_panel.js, vscode/media/progress.css, vscode/src/chat_html.js, vscode/test/webview_progress_panel_test.js | T6 | direct | B | fertig |
| T8 | Vorschlagskarte | vscode/media/chat.js, vscode/media/chat.css, vscode/test/webview_bigrun_card_test.js | T6 | direct | B | fertig |
| T9 | Chatbereich: Fortschritt, Migration, Lauf-Hooks | vscode/src/chat_view.js, vscode/test/chat_view_progress_test.js | T3, T4 | direct | B | fertig |
| T10 | Großer Lauf anbinden: Panels, Befehle | vscode/src/chat_panels.js, vscode/src/extension.js, vscode/test/bigrun_panels_test.js | T5, T9 | direct | B | fertig |
| T11 | Skills und Prompts umstellen | skills/monarch-main-agent_skill.md, zillas/codezilla.md, zillas/doczilla.md | – | direct | B | fertig |
| T12 | README und AGENTS.md | README.md, AGENTS.md | T10 | direct | B | fertig |
| T13 | Integration und VSIX | vscode/monarch-0.28.0.vsix | T1–T12 | direct | B | läuft |
| T14 | Fortsetzen ohne gespeicherten Chat | vscode/src/chat_view.js, vscode/test/chat_view_progress_test.js | T9 | direct | B | läuft |

## Entscheidungen

- T0: Alles, was der Nutzer sieht, ist Deutsch, intern Englisch (Martin); neue 0.28.0-Texte inklusive Schrittzeilen deutsch, Bestand und Befehlstitel stellt 0.38.0 um – Umfang 0.28.0 nicht sprengen.
- T0: `docs/ui-rules.md` wird mit dem Release abgenommen; UI-Pakete warten nur auf das Review von T1, nicht auf Martin – Lauf ohne Zwischenstopp.
- T0: `docs/mission-log.md` kann monarch noch nicht löschen; Martin entfernt die Datei – `ORCA: delete` kommt erst mit 0.34.0.
- T0: ORCA-Ergebniszeilen bleiben englisch, weil sie auch an den Agenten gehen; Befehlstitel bleiben bis 0.38.0 wie in Entscheidung 14 und 18.
- T3: `stopzilla` setzt alle Co-Agenten auf `cancelled`; `answered`/`ended_at` beendeter Läufe bleiben – die Reviewer-Korrektur (Zustand `answered` behalten) widerspricht Spec §4 und würde nicht weitergeleitete Antworten nach `stopzilla` erneut zustellen.
- T5: Ein Agentenlauf-Ende zählt erst, nachdem der Lauf-Chat im laufenden Release einmal busy war – `new_chat` meldet sonst ein Leerlauf-Ende vor der Startnachricht.
- T6: `vscode/test/webview_notes_test.js` darf die erwartete Skriptliste um `progress.js` ergänzen – der Test prüft die Ladereihenfolge der Skripte.
- T7: Die Panel-Stile liegen schon in `vscode/media/progress.css` (T6); T7 ändert sie nur bei Bedarf.
- T5: `begin` bekommt ein `signal`; nach Zeitablauf bricht BigRun es ab, damit ein spät gestarteter Chat keinen doppelten Release erzeugt (Sachprüfung C2).
- T6: Sichtbarkeit nach Status `run`/`review`, nicht nach `since`; Laufzeiten ticken, solange der Balken sichtbar und der Lauf nicht fertig ist; Tooltips fertiger Pakete mit Dauer und Agenten (Sachprüfung C2).
- T9: Alle Hooks übergeben das gleichbleibende Port-Objekt (spec §9), weil BigRun Chats per Identität vergleicht.
- T5: Der Lauf-Chat wird über das Port-Objekt erkannt, nicht über Repo und Agent – sonst steuert ein zweiter Chat im selben Repo den Lauf mit.
- T5/T9: `thread_id` des Releases wird gespeichert, sobald der Thread existiert – sonst arbeitet der alte Agent nach einem Neustart weiter.
- T5: Pausen `prerequisite` und `staged` lösen sich nach dem nächsten Agentenlauf von selbst, sobald die Bedingung erfüllt ist – Mission 0.28.0 Nr. 17.
- T6/T7: dritte Korrektur am Balken geht mit der Liste an einen neuen Worker – höchstens zwei Korrekturrunden je Paket; Scrollanker, Ticken und Zeilenaufbau hängen zusammen.
- T9/T10: Der Lauf-Chat ist gegen versehentliches Wechseln und Schließen geschützt (Spec §8) – sonst hält der Lauf einen fremden Chat für den Release.
- T11: `skills/monarch-co-agent_skill.md` bleibt unverändert – sie nennt weder Taskliste noch Mission-Log.
- T13: `vscode/package.json` (0.28.0, zwei Befehle) ändert Martin von Hand – der Download scheitert auch beim Hauptagenten; die VSIX entsteht mit der geänderten Fassung.
- T5–T9: Restkorrekturen aus der Sachprüfung gehen gebündelt an einen neuen Worker – zwei Korrekturrunden je Paket sind erreicht.
- T6: Kürzungsreihenfolge bleibt; `detail_for` kürzt zuerst weitere laufende Namen, dann den ersten – die Unklarheit aus der Sachprüfung ist damit geklärt.
- T5: Nach Pause `error` mitten im Release gilt der Weg wie nach einem Neustart – sonst liefe der alte Agent neben dem neuen weiter.
- T11/T12: Startbedingung des Großen Laufs überall wie im Code: mindestens ein Release `bereit`, alle übrigen `umgesetzt`, `abgenommen` oder `geparkt` – Mission 0.28.0 Nr. 15; „alle nicht abgenommenen“ hätte den Vorschlag nach jedem umgesetzten Release verhindert.
- T14: Ein fehlgeschlagener `client.cancel` hält das Fortsetzen nicht auf (nur Log) – beendete Läufe lassen sich nicht abbrechen; ohne gespeicherten Chat käme der Große Lauf sonst nie aus der Pause `error`. Danach VSIX neu bauen.
