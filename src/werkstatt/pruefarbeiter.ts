// Hintergrund-Thread der Kammerprüfung (F07-S03/AK3, Spike S1 in T198).
//
// Läuft als Web Worker, eingebettet in die eine HTML-Datei (Vite, Endung
// „?worker&inline“). Er liest eine Kammer aus dem Kammerformat und rechnet
// die Lösbarkeitsprüfung, ohne die Darstellung im Hauptthread anzuhalten.
// Abgebrochen wird von außen, indem der Hauptthread den Worker beendet.
import { erreichbarkeit } from "../welt/erreichbarkeit";
import { leseKammer } from "../welt/kammerformat";
import { schwierigkeit } from "../welt/schwierigkeit";
import type { PruefAuftrag, PruefAntwort } from "./hintergrundpruefung";

self.onmessage = (e: MessageEvent<PruefAuftrag>) => {
  const { nr, roh, datei, mass } = e.data;
  const beginn = performance.now();
  let antwort: PruefAntwort;
  try {
    const kammer = leseKammer(roh, datei);
    const ergebnis = erreichbarkeit(kammer);
    // Schwierigkeitsmaß nur auf Wunsch (F07-S03/AK5): es kostet das Zwei-
    // bis Dreifache der Prüfung (T193).
    const wert = mass ? schwierigkeit(kammer).wert : undefined;
    antwort = { nr, art: "ergebnis", ergebnis, wert, ms: performance.now() - beginn };
  } catch (fehler) {
    antwort = {
      nr,
      art: "fehler",
      meldung: fehler instanceof Error ? fehler.message : String(fehler),
      ms: performance.now() - beginn,
    };
  }
  self.postMessage(antwort);
};
