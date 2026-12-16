// Urteil der Prüfung beim Bauen (F07-S03/AK2, AK4; T203).
//
// Freigegeben werden darf nur, was den Regeln genügt, lösbar ist und keine
// mögliche Falle enthält; das ist dieselbe Regel wie für die Kammern des
// Spiels („kein dauerhaftes Aussperren“, Kammergestaltung; Befund M8 der
// Prüfung Phase 12).

import { T } from "../texte";
import type { PruefErgebnis } from "./hintergrundpruefung";
import { inAlltagssprache, unerreichbar, type Elementbezug } from "./meldungen";
import { ZUSTANDSGRENZE } from "../welt/erreichbarkeit";

/** Urteil mit Meldung; `element` ist die Stelle, die im Raum aufleuchten soll (F07-S03/AK1, AK2). */
export type Urteil =
  | { art: "loesbar"; meldung: string }
  | { art: "unloesbar"; meldung: string; element: Elementbezug }
  | { art: "falle"; meldung: string }
  | { art: "fehler"; meldung: string; element: Elementbezug | null }
  | { art: "abgebrochen" };

export function urteil(e: PruefErgebnis): Urteil {
  const P = T.werkstatt.pruefung;
  if (e.art === "abgebrochen") return { art: "abgebrochen" };
  if (e.art === "fehler") {
    if (e.meldung.includes(ZUSTANDSGRENZE))
      return { art: "fehler", meldung: P.zuVerwickelt, element: null };
    // Abbrüche der Lösbarkeitsprüfung in Alltagssprache, etwa „Startpunkt
    // liegt nicht frei“ (T204). Alles andere, etwa ein Speicherfehler im
    // Worker, erscheint nicht technisch, sondern als unerwarteter Abbruch
    // (Befund N2, Prüfung Phase 13).
    const m = inAlltagssprache(e.meldung);
    if (!m.element)
      return { art: "fehler", meldung: T.kammermeldung.unerwartet, element: null };
    return { art: "fehler", meldung: m.text, element: m.element };
  }
  const r = e.ergebnis;
  // Unerreichbare Muscheln mit Namen; die erste leuchtet im Raum auf.
  if (r.muscheln.length > 0)
    return {
      art: "unloesbar",
      meldung: unerreichbar(r.muscheln),
      element: { art: "muscheln", index: r.muscheln[0]! },
    };
  if (r.aussperrungen > 0) return { art: "falle", meldung: P.falle };
  return { art: "loesbar", meldung: P.loesbar };
}

/** Darf eine Kammer mit diesem Urteil freigegeben werden? */
export const freigebbar = (u: Urteil | null): boolean => u?.art === "loesbar";
