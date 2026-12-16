// Eigene Kammer als Datei sichern und laden (F07-S06, T205).
//
// Eine Datei kann von irgendwoher stammen (Editorkonzept, „Sicherheit beim
// Laden fremder Dateien“). Geprüft wird in derselben Reihenfolge wie beim
// Tippen in der Werkstatt (kammertext.ts): Größe, Lesbarkeit, Grenzen,
// Kammerformat. Übernommen werden nur die Felder des Kammerformats, neu
// formatiert, nur als Daten; unbekannte Felder der obersten Ebene entfallen
// (F07-S06/AK4, Befund M7 der Prüfung Phase 13). Der Name wird nur als Text
// dargestellt. Eine geladene Kammer ist zunächst „in
// Arbeit“: Lösbarkeit und Falle prüft erst die Werkstatt vor der Freigabe.

import { T } from "../texte";
import { jetzt, neueId, type EigeneKammer } from "./eigenekammern";
import { formatiereKammer, gedachteDatei, GRENZEN, leseKammertext } from "./kammertext";

/** Felder der obersten Ebene, die das Kammerformat liest (src/welt/kammerformat.ts). */
export const KAMMERFELDER = [
  "name",
  "beschreibung",
  "raum",
  "start",
  "hindernisse",
  "muscheln",
  "stroemungen",
  "tore",
  "schalter",
  "roehren",
  "wirbel",
  "licht",
  "spiegel",
  "augen",
  "steine",
  "sockel",
  "dunkelzone",
] as const;

/** Nur die Felder des Kammerformats, in dessen Reihenfolge. */
export function nurKammerfelder(roh: Record<string, unknown>): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const f of KAMMERFELDER) if (Object.hasOwn(roh, f)) r[f] = roh[f];
  return r;
}

export type Ladeergebnis =
  { art: "geladen"; kammer: EigeneKammer } | { art: "abgewiesen"; meldung: string };

/** Dateiname zum Sichern: aus dem Namen, nur Kleinbuchstaben, Ziffern, Bindestriche. */
export function dateiname(k: Pick<EigeneKammer, "name">): string {
  return `${neueId(k.name, [])}.json`;
}

/** Ist die Datei schon vor dem Lesen zu groß? Bytes wie beim Text. */
export const zuGrosseDatei = (bytes: number): boolean => bytes > GRENZEN.textBytes;

/** Prüft den Text einer geladenen Datei und legt daraus eine eigene Kammer an. */
export function kammerAusDatei(text: string, vorhanden: readonly string[]): Ladeergebnis {
  const L = T.werkstatt.liste;
  const e = leseKammertext(text, gedachteDatei("laden"));
  if (e.art !== "kammer")
    return { art: "abgewiesen", meldung: L.dateiAbgewiesen(e.meldung) };
  // leseKammertext hat den Namen schon als Zeichenkette in den Grenzen geprüft.
  const name = String(e.roh.name).trim() || "Kammer";
  return {
    art: "geladen",
    kammer: {
      id: neueId(name, vorhanden),
      name,
      text: formatiereKammer(nurKammerfelder(e.roh)),
      freigegeben: false,
      geloest: false,
      geaendert: jetzt(),
    },
  };
}
