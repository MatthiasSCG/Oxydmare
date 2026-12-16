// Strömungsröhre (F06-S04, Elementkatalog K2): ein geschlossener Kanal mit
// einer Strömung, gegen die die Perle nicht ankommt. Die Röhre liegt
// achsparallel und hat einen quadratischen Querschnitt. Beim Laden entstehen
// daraus vier gewöhnliche Wände und eine gewöhnliche Strömung; Physik,
// Kamera, Lichtstrahl und Lösbarkeitsprüfung brauchen deshalb nichts Neues.
//
// Gestaltungsregel aus T097: Die Strömung reicht um die Randzone über die
// Innenflächen und beide Öffnungen hinaus. Sonst wirkt sie am Rand der
// Öffnung nur abgeschwächt, und die Perle käme dort gegen den Strom zurück.

import { standardwerte } from "../einstellungen";
import type { Quader } from "../physik/kollision";
import { RANDZONE, unueberwindbarAb, type Stroemung } from "../physik/stroemung";
import { v3, type V3 } from "../physik/vektor";

/** Wanddicke der Röhre in Einheiten. */
export const ROEHRE_WAND = 0.4;

/** Kleinste lichte Weite, wie bei engen Durchgängen (F06-S03). */
export const ROEHRE_MINDESTWEITE = 1.2;

/** Lichte Weite, wenn die Kammerdatei keine angibt. */
export const ROEHRE_STANDARDWEITE = 2;

/**
 * Das Wasser fließt um diesen Faktor schneller, als die Perle gegenüber dem
 * Wasser schwimmen kann (Grenze aus F06-S01). Mit Abstand über 1, damit
 * auch der weiche Rand an der Öffnung noch sicher unüberwindbar ist.
 */
export const ROEHRE_GRENZFAKTOR = 1.25;

export type Achse = "x" | "y" | "z";

export interface Roehre {
  /** Mitte der Öffnung, an der die Strömung eintritt. */
  von: V3;
  /** Mitte der Öffnung, an der die Strömung austritt. */
  nach: V3;
  /** Lichte Weite des quadratischen Querschnitts. */
  weite: number;
  /** Achse, entlang der die Röhre liegt. */
  achse: Achse;
  /** +1, wenn die Strömung zu größeren Koordinaten fließt, sonst −1. */
  vorzeichen: 1 | -1;
  /** Innenraum des Kanals (für die Darstellung). */
  innen: Quader;
  /** Außenmaß einschließlich der Wände. */
  aussen: Quader;
  /** Die vier Wände; sie stehen auch in `Kammer.hindernisse`. */
  waende: Quader[];
  /** Die Strömung; sie steht auch in `Kammer.stroemungen`. */
  stroemung: Stroemung;
}

const ACHSEN: readonly Achse[] = ["x", "y", "z"];

function quader(lo: Record<Achse, number>, hi: Record<Achse, number>): Quader {
  return { min: v3(lo.x, lo.y, lo.z), max: v3(hi.x, hi.y, hi.z) };
}

/**
 * Achse einer Röhre von `von` nach `nach`, oder `null`, wenn die beiden
 * Punkte sich nicht in genau einer Koordinate unterscheiden.
 */
export function roehrenachse(von: V3, nach: V3): Achse | null {
  const verschieden = ACHSEN.filter((a) => von[a] !== nach[a]);
  return verschieden.length === 1 ? verschieden[0]! : null;
}

/** Baut eine Röhre; `von` und `nach` müssen sich in genau einer Koordinate unterscheiden. */
export function baueRoehre(von: V3, nach: V3, weite = ROEHRE_STANDARDWEITE): Roehre {
  const achse = roehrenachse(von, nach);
  if (achse === null) throw new Error("Röhre muss achsparallel sein");
  const [b, c] = ACHSEN.filter((a) => a !== achse) as [Achse, Achse];
  const h = weite / 2;
  const W = ROEHRE_WAND;
  const lo = Math.min(von[achse], nach[achse]);
  const hi = Math.max(von[achse], nach[achse]);
  const bereich = (
    rand: number,
    laengsVor: number,
  ): [Record<Achse, number>, Record<Achse, number>] => {
    const u = { x: 0, y: 0, z: 0 };
    const o = { x: 0, y: 0, z: 0 };
    u[achse] = lo - laengsVor;
    o[achse] = hi + laengsVor;
    u[b] = von[b] - h - rand;
    o[b] = von[b] + h + rand;
    u[c] = von[c] - h - rand;
    o[c] = von[c] + h + rand;
    return [u, o];
  };
  const innen = quader(...bereich(0, 0));
  const aussen = quader(...bereich(W, 0));
  // Zwei Wände über die volle Breite in c, zwei dazwischen in b.
  const wand = (achseQuer: Achse, seite: -1 | 1, voll: boolean): Quader => {
    const [u, o] = bereich(0, 0);
    const andere = achseQuer === b ? c : b;
    if (seite < 0) {
      o[achseQuer] = u[achseQuer];
      u[achseQuer] -= W;
    } else {
      u[achseQuer] = o[achseQuer];
      o[achseQuer] += W;
    }
    if (voll) {
      u[andere] -= W;
      o[andere] += W;
    }
    return quader(u, o);
  };
  const waende = [
    wand(b, -1, true),
    wand(b, 1, true),
    wand(c, -1, false),
    wand(c, 1, false),
  ];
  const vorzeichen = nach[achse] > von[achse] ? 1 : -1;
  const richtung = v3();
  richtung[achse] = vorzeichen;
  const stroemung: Stroemung = {
    bereich: quader(...bereich(RANDZONE, RANDZONE)),
    richtung,
    staerke: ROEHRE_GRENZFAKTOR * unueberwindbarAb(standardwerte()),
    grenzfaktor: ROEHRE_GRENZFAKTOR,
  };
  return { von, nach, weite, achse, vorzeichen, innen, aussen, waende, stroemung };
}
