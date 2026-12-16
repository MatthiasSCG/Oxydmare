// Eigenschaftsfeld des Editors (F07-S04/AK4, T234).
//
// Je Elementart die Werte, die sich neben dem Raum einstellen lassen, mit den
// Grenzen des Kammerformats. Reine Funktionen: welche Felder es gibt, was ein
// Feld gerade zeigt, und wie eine Eingabe den rohen Kammertext ändert. Eine
// Eingabe außerhalb der Grenzen wird auf die Grenze gesetzt. Lage und Größe
// regeln Ziehen, Pfeiltasten und Griffe (T229, T232), Torverweise das
// Verbinden (T233); sie stehen hier nicht.

import { hoechsteWirbelstaerke } from "../welt/kammerformat";
import { ROEHRE_MINDESTWEITE } from "../welt/roehre";
import type { Elementbezug } from "./meldungen";

type Roh = Record<string, unknown>;

/** Richtungen als Auswahl: die sechs Achsrichtungen, beim Spiegel auch die vier waagrechten Diagonalen. */
export const ACHSRICHTUNGEN: readonly (readonly [number, number, number])[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
export const DIAGONALEN: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [1, 0, -1],
  [-1, 0, 1],
  [-1, 0, -1],
];

export type Feld =
  | {
      schluessel: string;
      art: "zahl";
      min: number;
      max: number;
      schritt: number;
      /** Fehlt der Wert im Text, gilt dieser (etwa die Standardweite der Röhre). */
      standard?: number;
    }
  | {
      schluessel: string;
      art: "richtung";
      richtungen: readonly (readonly [number, number, number])[];
    }
  | { schluessel: string; art: "schalter"; standard: boolean };

/** Achse eines Wirbels aus seinem Text, für die Grenze seiner Stärke. */
function wirbelachse(w: Roh): "x" | "y" | "z" {
  const a = Array.isArray(w.achse) ? (w.achse as unknown[]) : [];
  return a[0] ? "x" : a[2] ? "z" : "y";
}

/** Felder eines Elements; leer, wenn es nichts einzustellen gibt. */
export function felder(roh: Roh, e: Elementbezug): Feld[] {
  const w = wertVon(roh, e);
  if (!w) return [];
  switch (e.art) {
    case "muscheln":
      // Eine Glocke gibt es nur über einer Muschel „auf“ einer Fläche.
      return "auf" in w
        ? [{ schluessel: "glocke", art: "schalter", standard: false }]
        : [];
    case "stroemungen":
      return [
        { schluessel: "richtung", art: "richtung", richtungen: ACHSRICHTUNGEN },
        { schluessel: "staerke", art: "zahl", min: 0.5, max: 15, schritt: 0.5 },
      ];
    case "roehren":
      return [
        {
          schluessel: "weite",
          art: "zahl",
          min: ROEHRE_MINDESTWEITE,
          max: 4,
          schritt: 0.1,
          standard: 2,
        },
      ];
    case "wirbel": {
      const hoechst = Math.floor(hoechsteWirbelstaerke(wirbelachse(w)) * 10) / 10;
      return [
        { schluessel: "achse", art: "richtung", richtungen: ACHSRICHTUNGEN },
        { schluessel: "radius", art: "zahl", min: 0.5, max: 10, schritt: 0.5 },
        { schluessel: "staerke", art: "zahl", min: 0.1, max: hoechst, schritt: 0.1 },
        { schluessel: "laenge", art: "zahl", min: 1, max: 40, schritt: 0.5 },
      ];
    }
    case "licht":
      return [{ schluessel: "richtung", art: "richtung", richtungen: ACHSRICHTUNGEN }];
    case "spiegel":
      return [
        {
          schluessel: "normale",
          art: "richtung",
          richtungen: [...ACHSRICHTUNGEN.filter((r) => r[1] === 0), ...DIAGONALEN],
        },
        { schluessel: "offen", art: "schalter", standard: true },
      ];
    case "sockel":
      // Ein Sockel öffnet ein Tor oder sendet Licht (F07-S04/AK3). Die Wahl
      // steht im Feld „sendet Licht“, auch wenn schon ein Tor existiert
      // (Befund M3 der Prüfung Phase 14, T246); mit Licht folgt die Richtung.
      return [
        { schluessel: "strahl", art: "schalter", standard: false },
        ...("richtung" in w
          ? [
              {
                schluessel: "richtung",
                art: "richtung",
                richtungen: ACHSRICHTUNGEN,
              } as const,
            ]
          : []),
      ];
    default:
      return [];
  }
}

function wertVon(roh: Roh, e: Elementbezug): Roh | null {
  if (e.index === null) return null;
  const l = roh[e.art];
  const w = Array.isArray(l) ? l[e.index] : null;
  return w && typeof w === "object" && !Array.isArray(w) ? (w as Roh) : null;
}

/** Index der passenden Richtung, -1 wenn der Text eine andere enthält (etwa eine schräge Normale). */
export function richtungsIndex(
  wert: unknown,
  richtungen: readonly (readonly number[])[],
): number {
  if (!Array.isArray(wert) || wert.length !== 3) return -1;
  return richtungen.findIndex((r) => r.every((z, i) => z === wert[i]));
}

/** Aktueller Wert eines Felds für die Anzeige. */
export function leseFeld(roh: Roh, e: Elementbezug, f: Feld): number | boolean | null {
  const w = wertVon(roh, e);
  if (!w) return null;
  // „sendet Licht“ steht nicht als Feld im Text: Ein Lichtsockel hat eine Richtung.
  if (f.schluessel === "strahl") return "richtung" in w;
  const v = w[f.schluessel];
  if (f.art === "zahl") return typeof v === "number" ? v : (f.standard ?? null);
  if (f.art === "schalter") return typeof v === "boolean" ? v : f.standard;
  const i = richtungsIndex(v, f.richtungen);
  return i;
}

/** Rundet auf die Schrittweite und setzt auf die Grenzen. */
export function begrenze(f: Extract<Feld, { art: "zahl" }>, wert: number): number {
  if (!Number.isFinite(wert)) return f.min;
  const gerastert = Math.round(wert / f.schritt) * f.schritt;
  return Math.round(Math.min(Math.max(gerastert, f.min), f.max) * 1000) / 1000;
}

/**
 * Setzt ein Feld im rohen Text. Zahlen werden begrenzt, Richtungen aus der
 * Auswahl genommen (Index), Schalter ein- oder ausgeschaltet; eine
 * ausgeschaltete Glocke entfällt ganz. Ein Wechsel der Wirbelachse begrenzt
 * die Stärke auf das Höchstmaß der neuen Achse.
 */
export function setzeFeld(
  roh: Roh,
  e: Elementbezug,
  schluessel: string,
  eingabe: number | boolean,
): Roh {
  const neu = structuredClone(roh);
  const w = wertVon(neu, e);
  const f = w && felder(neu, e).find((x) => x.schluessel === schluessel);
  if (!w || !f) return neu;
  if (f.art === "zahl" && typeof eingabe === "number")
    w[schluessel] = begrenze(f, eingabe);
  else if (
    f.art === "schalter" &&
    typeof eingabe === "boolean" &&
    schluessel === "strahl"
  ) {
    // Lichtsockel: Richtung statt Tor; Torsockel: das zuletzt gesetzte Tor.
    // Ohne Tor fehlt der Verweis, und die Werkstatt meldet es wie beim Tippen.
    const tore = Array.isArray(neu.tore) ? neu.tore.length : 0;
    if (eingabe) {
      delete w.tor;
      if (!Array.isArray(w.richtung)) w.richtung = [1, 0, 0];
    } else {
      delete w.richtung;
      if (tore > 0 && typeof w.tor !== "number") w.tor = tore - 1;
    }
  } else if (f.art === "schalter" && typeof eingabe === "boolean") {
    if (schluessel === "glocke" && !eingabe) delete w.glocke;
    else w[schluessel] = eingabe;
  } else if (f.art === "richtung" && typeof eingabe === "number") {
    const r = f.richtungen[eingabe];
    if (!r) return neu;
    w[schluessel] = [...r];
    if (e.art === "wirbel" && schluessel === "achse") {
      const staerke = felder(neu, e).find((x) => x.schluessel === "staerke");
      if (staerke?.art === "zahl" && typeof w.staerke === "number")
        w.staerke = begrenze(staerke, w.staerke);
    }
  }
  return neu;
}
