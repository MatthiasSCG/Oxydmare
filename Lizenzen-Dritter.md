# Lizenzen Dritter

Nachweis aller fremden Bestandteile von Oxydmare mit Herkunft und Lizenz. Grundregel: Jeder Bestandteil ist selbst erstellt oder steht unter einer Lizenz, die eine freie Veröffentlichung erlaubt. Material aus bestehenden Spielen wird nicht verwendet.

## In der ausgelieferten Datei enthalten

| Bestandteil | Version | Lizenz | Herkunft | Verwendung |
|---|---|---|---|---|
| three | 0.187.0 | MIT | <https://threejs.org>, npm-Paket `three` | 3D-Darstellung im Browser |
| vite (kleiner Rahmen) | 8.3.8 | MIT | <https://vite.dev>, npm-Paket `vite` | Rahmen, den Vite beim Build einfügt, etwa für den eingebetteten Worker der Prüfung in der Werkstatt |

Die Lizenztexte dieser Bestandteile werden beim Build als Kommentar an den Anfang der ausgelieferten HTML-Datei geschrieben. Die MIT-Lizenz verlangt, dass der Lizenzhinweis jeder Kopie beiliegt.

## Nur Entwicklungswerkzeuge (nicht in der Auslieferung)

| Werkzeug | Lizenz | Zweck |
|---|---|---|
| Vite, vite-plugin-singlefile | MIT | Build zu einer HTML-Datei; der kleine Rahmen von Vite steht oben unter „In der ausgelieferten Datei enthalten“ |
| TypeScript | Apache-2.0 | Programmiersprache und Typprüfung |
| Vitest | MIT | Unit-Tests |
| Playwright | Apache-2.0 | Browsertests |
| Prettier | MIT | Code-Formatierung |
| @types/three, @types/node | MIT | Typbeschreibungen für TypeScript |

Genaue Versionen stehen in `package.json`.

## Selbst erstellt

Programmcode, Spielwelt, Formen, Farben und Texturen sind selbst erstellt, ebenso alle 30 Kammern in `kammern/`. Texturen und Klänge entstehen im Programm (prozedural), es gibt keine eingebundenen Bild- oder Tondateien. Schriften werden nicht mitgeliefert: Die Oberfläche nutzt die Systemschriften des Rechners („Segoe UI“, ersatzweise die Standardschrift des Systems, `src/stil.css`).

Abschließend geprüft mit dem vollständigen Spiel am 2026-11-26.

## Prüfung

`node Werkzeuge/lizenzen.mjs` prüft, dass jede Laufzeitabhängigkeit eine erlaubte Lizenz hat und in der Tabelle oben aufgeführt ist. Die Prüfung ist Teil von `npm run pruefen`. Erlaubte Lizenzen: MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD.
