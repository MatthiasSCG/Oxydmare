// Kammertext der Werkstatt lesen (F07-S03/AK6, AK7; Editorkonzept,
// Abschnitte „Größengrenzen“ und „Prüfung beim Bauen“; T201).
//
// Eine eigene Kammer ist Text im Kammerformat, getippt von einem Menschen
// oder aus einer fremden Datei geladen. Bevor das Kammerformat oder die
// Lösbarkeitsprüfung sie sehen, prüft dieses Modul in fester Reihenfolge:
//   1. Größe des Texts (Dateigröße),
//   2. Lesbarkeit als JSON, mit Zeile des Fehlers,
//   3. Größengrenzen (Raumkanten, Zahl je Elementart, Namenslänge),
//   4. Kammerformat mit allen Regeln des Spiels.
// So kann kein Tippfehler wie „-160“ statt „-16“ eine Prüfung über
// Milliarden Rasterzellen auslösen (Befund H1 der Prüfung Phase 12).

import { T } from "../texte";
import { Kammerfehler, leseKammer } from "../welt/kammerformat";
import type { Kammer } from "../welt/testkammer";
import { inAlltagssprache, ortAus, type Elementbezug, type Ort } from "./meldungen";

/** Größengrenzen eigener Kammern (Editorkonzept, Tabelle „Größengrenzen“). */
export const GRENZEN = {
  /** Größte Kante des Raums waagrecht (x und z), in Einheiten. */
  raumWaagrecht: 40,
  /** Größte Höhe des Raums (y), in Einheiten. */
  raumHoehe: 20,
  hindernisse: 60,
  muscheln: 24,
  /** Je übrige Elementart; Tore begrenzt das Kammerformat auf 4. */
  jeElementart: 8,
  /** Größe des Texts in Bytes (UTF-8). */
  textBytes: 16 * 1024,
  nameZeichen: 40,
  /**
   * Größter Betrag jeder Zahl im Text. Das Kammerformat begrenzt Radien,
   * Weiten und Längen nicht nach oben; ein Wirbel mit Radius 1e9 wäre
   * gültig. Die Grenze schließt solche Werte für alle Felder auf einmal aus.
   */
  zahl: 1000,
} as const;

/**
 * Erste Zahl im rohen Text, deren Betrag die Grenze übersteigt, mit Feld.
 * Ohne Rekursion: Ein tief verschachtelter Text (etwa 8000 öffnende
 * Klammern in 16 KB) hätte sonst den Aufrufstapel gesprengt, und Lesen,
 * Sichern und Verlassen der Werkstatt wären gescheitert (Befund N6, Prüfung
 * Phase 13).
 */
function zuGrosseZahl(wert: unknown, feld: string): string | null {
  const offen: unknown[] = [wert];
  while (offen.length > 0) {
    const w = offen.pop();
    if (typeof w === "number") {
      if (Math.abs(w) > GRENZEN.zahl) return feld;
    } else if (Array.isArray(w)) offen.push(...w);
    else if (typeof w === "object" && w !== null) offen.push(...Object.values(w));
  }
  return null;
}

/**
 * Gedachter Dateiname eigener Kammern für das Kammerformat: Kapitel 99 liegt
 * jenseits der Kapitel des Spiels, damit alle Elemente erlaubt sind (die
 * Dunkelzone erst ab Kapitel 4); die Kennung beginnt mit „eigene-“ und fällt
 * nie mit einer Kammer des Spiels zusammen.
 */
export function gedachteDatei(id: string): string {
  return `kammern/99-01-eigene-${id.replace(/[^a-z0-9-]/g, "")}.json`;
}

/**
 * Kammertext lesbar formatiert: zwei Leerzeichen Einzug, Listen aus Zahlen
 * in einer Zeile, wie in den Kammerdateien des Spiels.
 */
export function formatiereKammer(roh: unknown): string {
  return JSON.stringify(roh, null, 2).replace(
    /\[\s*(-?[\d.e+-]+(?:,\s*-?[\d.e+-]+)*)\s*\]/g,
    (_, zahlen: string) => `[${zahlen.split(/,\s*/).join(", ")}]`,
  );
}

export type Leseergebnis =
  | { art: "kammer"; roh: Record<string, unknown>; kammer: Kammer }
  | { art: "zu-gross"; meldung: string }
  | { art: "syntax"; zeile: number | null; meldung: string }
  | { art: "grenze"; feld: string; meldung: string }
  /**
   * Verstoß gegen das Kammerformat: Meldung in Alltagssprache, betroffenes
   * Element und sein Ort im Raum, soweit der Text ihn hergibt (F07-S03/AK1).
   */
  | { art: "format"; meldung: string; element: Elementbezug | null; ort: Ort | null };

/** Zeile eines Lesefehlers aus der Meldung von JSON.parse, sofern genannt. */
export function fehlerzeile(text: string, meldung: string): number | null {
  const zeile = /line (\d+)/.exec(meldung);
  if (zeile) return Number(zeile[1]);
  const stelle = /position (\d+)/.exec(meldung);
  if (stelle) return text.slice(0, Number(stelle[1])).split("\n").length;
  // Ende des Texts erreicht, etwa bei einer offenen Klammer: letzte Zeile.
  if (/end of (JSON )?input|Unterminated|Unexpected end/i.test(meldung))
    return text.split("\n").length;
  return null;
}

/** Größengrenzen am rohen Text, vor dem Kammerformat. */
export function pruefeGrenzen(
  roh: Record<string, unknown>,
): { feld: string; meldung: string } | null {
  const W = T.werkstatt.grenze;
  const raum = roh.raum;
  if (
    Array.isArray(raum) &&
    raum.length === 6 &&
    raum.every((z) => typeof z === "number")
  ) {
    const [x0, y0, z0, x1, y1, z1] = raum as number[];
    if (
      Math.abs(x1! - x0!) > GRENZEN.raumWaagrecht ||
      Math.abs(z1! - z0!) > GRENZEN.raumWaagrecht
    )
      return { feld: "raum", meldung: W.raumWaagrecht(GRENZEN.raumWaagrecht) };
    if (Math.abs(y1! - y0!) > GRENZEN.raumHoehe)
      return { feld: "raum", meldung: W.raumHoehe(GRENZEN.raumHoehe) };
  }
  if (typeof roh.name === "string" && [...roh.name].length > GRENZEN.nameZeichen)
    return { feld: "name", meldung: W.name(GRENZEN.nameZeichen) };
  for (const [feld, wert] of Object.entries(roh)) {
    if (
      !Array.isArray(wert) ||
      feld === "raum" ||
      feld === "start" ||
      feld === "dunkelzone"
    )
      continue;
    const grenze =
      feld === "hindernisse"
        ? GRENZEN.hindernisse
        : feld === "muscheln"
          ? GRENZEN.muscheln
          : GRENZEN.jeElementart;
    if (wert.length > grenze) return { feld, meldung: W.anzahl(feld, grenze) };
  }
  for (const [feld, wert] of Object.entries(roh)) {
    const f = zuGrosseZahl(wert, feld);
    if (f) return { feld: f, meldung: W.zahl(f, GRENZEN.zahl) };
  }
  return null;
}

/** Liest den Kammertext in der festen Reihenfolge oben. */
export function leseKammertext(text: string, datei: string): Leseergebnis {
  const W = T.werkstatt;
  if (new TextEncoder().encode(text).length > GRENZEN.textBytes)
    return { art: "zu-gross", meldung: W.grenze.text(GRENZEN.textBytes / 1024) };
  let roh: unknown;
  try {
    roh = JSON.parse(text);
  } catch (fehler) {
    const zeile = fehlerzeile(text, fehler instanceof Error ? fehler.message : "");
    return { art: "syntax", zeile, meldung: W.syntax(zeile) };
  }
  if (typeof roh !== "object" || roh === null || Array.isArray(roh))
    return { art: "syntax", zeile: 1, meldung: W.keinObjekt };
  const grenze = pruefeGrenzen(roh as Record<string, unknown>);
  if (grenze) return { art: "grenze", ...grenze };
  try {
    const kammer = leseKammer(roh, datei);
    // Ohne Muscheln gibt es kein Muschelspiel und nie eine Lösung; die
    // Lösbarkeitsprüfung fände nichts Unerreichbares und hielte die Kammer für
    // lösbar (Befund H1, Prüfung Phase 13). Die Kammern des Spiels haben alle
    // Muscheln; die Regel gilt hier, weil jede eigene Kammer über diesen Weg
    // gelesen wird (Werkstatt, Datei, Spielen), während Tests der Prüflogik
    // bewusst Kammern ohne Muscheln bauen.
    if ((kammer.muscheln ?? []).length === 0)
      return {
        art: "format",
        meldung: T.kammermeldung.keineMuscheln,
        element: null,
        ort: null,
      };
    return { art: "kammer", roh: roh as Record<string, unknown>, kammer };
  } catch (fehler) {
    if (fehler instanceof Kammerfehler) {
      const m = inAlltagssprache(fehler.message);
      return {
        art: "format",
        meldung: m.text,
        element: m.element,
        ort: ortAus(roh, m.element),
      };
    }
    throw fehler;
  }
}
