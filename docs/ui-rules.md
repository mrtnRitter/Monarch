# UI-Regeln

## 1 Sprache und Ton
- Alles, was der Nutzer sieht, ist Deutsch, direkte Du-Ansprache: Beschriftungen, Tooltips, Platzhalter, Karten, Warn- und Fehlerboxen, Schritt- und Relay-Zeilen, Benachrichtigungen.
- Intern bleibt Englisch: was Agenten lesen oder schreiben (ORCA-Befehle, `[monarch …]`-Marker, Relay-Nachricht und Ergebniszeilen an den Agenten), Log-Ausgaben, Code, Bezeichner und Einstellungsschlüssel.
- Bestand: Heute englische Texte stellt Release 0.38.0 um, ebenso die Befehlstitel der Befehlspalette; bis dahin sind neue und geänderte Texte deutsch.
- Die Statusleisten-Kürzel `C`, `M`, `K` und `R` bleiben erhalten.
- Nicht festgelegt: eine darüber hinausgehende Wortwahl- oder Höflichkeitsregel.

## 2 Textlänge und Beschriftung
- Beschriftungen kurz und eindeutig halten; vollständige Angaben der Fortschrittsleiste gehören in Tooltips.
- Nicht festgelegt: allgemeine Zeichen- oder Wortgrenzen sowie feste Regeln für mehrzeilige Beschriftungen.

## 3 Tooltips
- Jedes Element der Fortschrittsleiste erhält einen Tooltip mit allen zugehörigen Angaben.
- Nicht festgelegt: Tooltip-Verhalten und -Darstellung außerhalb der Fortschrittsleiste.

## 4 Farben
- Farben ausschließlich mit `var(--vscode-…)` ausdrücken; keine eigenen festen Farbwerte.
- Text: `--vscode-foreground`; Flächen: `--vscode-sideBar-background`, `--vscode-editorWidget-background`, `--vscode-input-background`.
- Eingaben und Rahmen: `--vscode-input-foreground`, `--vscode-input-border`, `--vscode-panel-border`; Menüs: `--vscode-dropdown-background`, `--vscode-dropdown-foreground`, `--vscode-dropdown-border`.
- Bedienelemente: `--vscode-button-background`, `--vscode-button-foreground`, `--vscode-button-hoverBackground`, `--vscode-button-secondaryBackground`, `--vscode-button-secondaryForeground`, `--vscode-toolbar-hoverBackground`, `--vscode-toolbar-activeBackground`.
- Fokus: `--vscode-focusBorder`; Größenänderungsgriffe: `--vscode-sash-hoverBorder`; Auswahl: `--vscode-list-hoverBackground`, `--vscode-list-activeSelectionBackground`; Links: `--vscode-textLink-foreground`; Codeflächen: `--vscode-textCodeBlock-background`.
- Fortschritt: `--vscode-progressBar-background`; Status offen: `--vscode-descriptionForeground`, läuft: `--vscode-charts-blue`, Prüfung: `--vscode-charts-purple`, fertig: `--vscode-testing-iconPassed`.
- Warnfarbe, auch für Blockaden: `--vscode-editorWarning-foreground`; Warnflächen/-rahmen: `--vscode-inputValidation-warningBackground`, `--vscode-inputValidation-warningBorder`. Fehler: `--vscode-inputValidation-errorBackground`, `--vscode-inputValidation-errorForeground`, `--vscode-inputValidation-errorBorder`.
- Nicht festgelegt: konkrete Farbwerte; sie kommen vom VS-Code-Theme.

## 5 Abstände, Größen, Schrift
- Schriftfamilie und Grundgröße aus `var(--vscode-font-family)` und `var(--vscode-font-size)` beziehen.
- Bestehende Bezugswerte: `--pad: 12px`, `--radius: 8px`, `--avatar: 24px`; Nachrichtenabstand `12px`.
- Nachrichtenblasen: `padding: 8px 12px`, `border-radius: 12px`, `line-height: 1.5`; Rückfragekarte: `gap: 6px`.
- Icon-Schaltflächen: `36px × 36px`, kleine Icon-Schaltflächen: `24px × 24px`; sekundärer Schritttext: `0.8em`.
- Nicht festgelegt: ein globales Abstands- oder Größenraster über diese vorhandenen Werte hinaus.

## 6 Icons
- Inline-SVG mit `viewBox="0 0 16 16"`; Konturstriche mit `stroke="currentColor"`, das gefüllte Dreieck mit `fill="currentColor"`.
- Vorhandene SVG-Größen: `21px × 21px`, `18px × 18px`, `16px × 16px`; Status-Icons und Pfeil im Mockup: `12px × 12px`.
- Status-Icons der Fortschrittsleiste: Kreis offen, Dreieck läuft, Lupe Prüfung, Haken fertig, Pause geparkt oder Blockade.
- Nicht festgelegt: Formen und Größen weiterer, hier nicht gezeigter Icons.

## 7 Bedienung
- Fortschrittsleiste per Klick oder Enter auf-/zuklappen; aufklappbare Zeilen per Klick, Enter oder Leertaste bedienen.
- Esc schließt die geöffnete Fortschrittsliste.
- Tastaturfokus sichtbar markieren: `:focus-visible` mit `1px solid var(--vscode-focusBorder)`.
- Nicht festgelegt: weitere Tastenkürzel und Fokusreihenfolge.

## 8 Schmales Fenster
- Vor dem Umbruch kürzen; einzeilige Inhalte mit Ellipse (`…`) abschließen.
- Laufende und geprüfte Pakete sowie das vorherige und nächste Paket sichtbar halten. In dieser Reihenfolge kürzen: Namen weiterer laufender Pakete (`T6 …`), Name des ersten laufenden Pakets, Laufzeit rechts, vorheriges Paket; im Großen Lauf zuletzt `Lauf …`.
- Bei mehr Platz zuerst weitere künftige, dann frühere Pakete ergänzen.
- Nicht festgelegt: Breakpoints und Mindestbreiten.

## 9 Ruhe
- Auf- und Zuklappen sowie neue Daten dürfen die Liste nicht springen lassen; Fokus und Scrollposition erhalten.
- Laufzeiten aktualisieren, ohne die Anzeige neu aufzubauen.
- Nicht festgelegt: Aktualisierungsintervall.

## 10 Karten
- Rückfragen und Vorschlagskarte „Großer Lauf“ verwenden die Bauart von `.question`: linksbündig, höchstens `min(85%, calc(100% - var(--avatar) - 8px))`, links um `calc(var(--avatar) + 8px)` eingerückt, Innenabstand `8px 12px`, Eckenradius `12px`, Spaltenlayout und `6px` Abstand; Rahmen `1px solid var(--vscode-focusBorder)`.
- Aufbau: hervorgehobener Fragetext, linksbündige Antwortknöpfe; je nach Frage optional eigenes Antwortfeld und Hinweis; bei gesammelten Antworten ein Absende-Knopf.
- Nicht festgelegt: allgemeine Höchstzahl oder Maximallänge der Optionen.
