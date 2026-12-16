# Oxydmare

**[Jetzt im Browser spielen](https://matthiasscg.github.io/Oxydmare/)**, ohne Installation und ohne Anmeldung.

Wer lieber ohne Internet spielt, lädt die Datei [`Oxydmare.html`](https://github.com/MatthiasSCG/Oxydmare/releases/latest/download/Oxydmare.html) herunter und startet sie per Doppelklick. Sie enthält das ganze Spiel. Alle Fassungen mit ihren Änderungen stehen unter [Releases](https://github.com/MatthiasSCG/Oxydmare/releases).

> **In English:** Oxydmare is a calm 3D puzzle and dexterity game set in the deep sea, styled in black and gold. You steer a floating pearl through 30 chambers and wake pairs of matching shells to bring the oxygen back. Play it [in your browser](https://matthiasscg.github.io/Oxydmare/) with mouse, trackball, keyboard or gamepad, or download the single file [`Oxydmare.html`](https://github.com/MatthiasSCG/Oxydmare/releases/latest/download/Oxydmare.html) and play offline. The game, its source code and its comments are in German. Released under the MIT License.

## Worum es geht

Oxydmare ist ein ruhiges 3D-Geschicklichkeits- und Rätselspiel in der Tiefsee, gestaltet in Schwarz und Gold. Du steuerst eine schwebende Perle durch Kammern am Meeresgrund und weckst Atemmuscheln, damit wieder Sauerstoff strömt.

Jede Kammer enthält Muscheln, die paarweise dasselbe Zeichen tragen. Berührt die Perle eine Muschel, öffnet sie sich und zeigt ihr Zeichen. Berührst du danach die Muschel mit demselben Zeichen, erwachen beide und bleiben offen. Ist es ein anderes Zeichen, schließt sich die erste wieder. Sind alle Paare erwacht, ist die Kammer gelöst, und es geht in die nächste. Es gibt keinen Zeitdruck.

Die 30 Kammern verteilen sich auf fünf Kapitel. Jedes Kapitel bringt neue Elemente:

| Kapitel | Neu in diesem Kapitel |
|---|---|
| 1 Muschelgrund | Atemmuscheln in Weite und Höhe, enge Durchgänge zwischen Riffen |
| 2 Strömungsfelder | Strömungen, gläserne Strömungsröhren als Einbahnwege, Wirbel |
| 3 Torgarten | Schalter und Tore, Wechselschalter, die Tore auch wieder schließen |
| 4 Glasriff | Glasglocken, die sich nur bei sanfter Berührung heben; Dunkelzonen |
| 5 Lichtgrund | Lichtstrahlen, aufklappbare Spiegelmuscheln, Lichtaugen, Leuchtsteine und Sockel |

Wer alle Kammern kennt, baut in der eingebauten Werkstatt eigene: im Pausenmenü unter „Eigene Kammern“.

## Steuerung

Klicken oder die Eingabetaste drücken, um abzutauchen. Beim Klick übernimmt das Spiel den Mauszeiger; Escape gibt ihn zurück und öffnet die Pause.

| Eingabe | Wirkung |
|---|---|
| Trackball oder Maus bewegen | Perle anstoßen, bezogen auf die Blickrichtung |
| Linke / rechte Taste | auftauchen / abtauchen |
| Mausrad oder Scrollring | Blickrichtung drehen |
| W A S D, Pfeil hoch und runter | bewegen |
| Leertaste / Umschalt, R / F | auftauchen / abtauchen |
| Q / E, Pfeil links und rechts | Blickrichtung drehen |
| T / G, Bild ↑ / Bild ↓ | Blick heben / senken |
| Escape | Pause mit Einstellungen und Kammerauswahl |
| N | Kammer von vorn beginnen |
| H, F1 | Hilfe |

Ein Gamepad in Xbox-Anordnung funktioniert ebenfalls: linker Stick bewegt, rechter Stick lenkt den Blick, RT und LT tauchen auf und ab, A startet. Der Browser meldet das Gamepad erst nach dem ersten Tastendruck. Die Tasten für Bewegung und Blick lassen sich in den Einstellungen ändern, beim Gamepad die Tasten für Auftauchen, Abtauchen und Hilfe.

Fortschritt, Einstellungen und eigene Kammern speichert der Browser nur auf deinem Rechner. Das Spiel selbst sendet keine Daten; wer es im Browser spielt, ruft dafür wie bei jeder Webseite eine Seite bei GitHub ab. Die Seite im Browser und die heruntergeladene Datei speichern getrennt voneinander.

Gespielt und geprüft ist Oxydmare in Microsoft Edge; die automatischen Tests laufen in Chromium. Andere Browser sind nicht geprüft. Ruckelt die Darstellung, hilft eine niedrigere Grafikqualität in den Einstellungen.

## Selbst bauen

Voraussetzung ist Node.js 22 (ab 22.12) oder 24 mit npm.

```sh
npm ci
npm run build
```

Das Ergebnis ist eine einzige Datei, `dist/index.html`. `npm run dev` startet den Entwicklungsserver.

| Befehl | Wirkung |
|---|---|
| `npm run pruefen` | Typprüfung, Formatprüfung und Lizenzprüfung |
| `npm test` | Logiktests |
| `npm run test:e2e` | Browsertests in einem Docker-Container; dafür muss Docker laufen |
| `npm run alles` | alles zusammen |

Die Browsertests starten absichtlich nur im Container, weil das Spiel den Mauszeiger einfängt.

| Ordner | Inhalt |
|---|---|
| `src/` | Quellcode in TypeScript: Physik, Spielregeln, Darstellung, Werkstatt, Bedienung |
| `kammern/` | die 30 Kammern und die Kapitel als JSON |
| `tests/` | Logiktests und Browsertests |
| `docs/` | die fertige Spieldatei, zugleich die Seite zum Spielen |
| `Versionen.md` | alle Fassungen mit ihren Änderungen |

Quellcode und Kommentare sind deutsch. Angaben wie „T184“, „E54“, „F05-S04/AK1“, „Befund M8“ oder „Lernlog L013“ in Kommentaren und Testnamen verweisen auf das interne Projektprotokoll, das nicht veröffentlicht ist. Das gilt auch für Konzepte wie „Elementkatalog“, „Kammergestaltung“ und „Editorkonzept“. Zum Verständnis des Codes sind sie nicht nötig.

## Lizenz

Oxydmare steht unter der [MIT-Lizenz](LICENSE). Du darfst das Spiel und seinen Quellcode nutzen, verändern und weitergeben, auch kommerziell. Bedingung ist nur, dass der Urheberhinweis und der Lizenztext erhalten bleiben. Eine Gewährleistung gibt es nicht.

Das Spiel enthält [three.js](https://threejs.org) und einen kleinen Rahmen von [Vite](https://vite.dev), beide ebenfalls unter der MIT-Lizenz. Den vollständigen Nachweis führt [Lizenzen-Dritter.md](Lizenzen-Dritter.md).
