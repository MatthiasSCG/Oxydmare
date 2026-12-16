// Schlichte Testkammer für Phase 1 (T018). Sie bietet Bezugspunkte für
// Bewegung und Höhe: Säulen, eine niedrige Schwelle zum Überwinden, einen
// schwebenden Balken zum Unter- und Überqueren, ein Tor und eine Engstelle,
// die genau gesteuert werden will. Eine Einheit entspricht dem Durchmesser
// der Perle.

import type { Quader, Welt } from "../physik/kollision";
import type { Stroemung } from "../physik/stroemung";
import { v3, type V3 } from "../physik/vektor";
import type { Wirbel } from "../physik/wirbel";
import type { Roehre } from "./roehre";

export const PERLE_RADIUS = 0.5;

const q = (
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
): Quader => ({
  min: v3(x0, y0, z0),
  max: v3(x1, y1, z1),
});

/** Platz einer Atemmuschel: Mittelpunkt und Richtung, in die sie sich öffnet. */
export interface MuschelPlatz {
  pos: V3;
  normale: V3;
  /** Glasglocke über der Muschel (F06-S07); nur bei Muscheln auf einer Fläche. */
  glocke?: boolean;
}

/** Radius des Kollisionskörpers einer Atemmuschel. */
export const MUSCHEL_RADIUS = 0.7;

/**
 * Radius der Glasglocke um den Muschelmittelpunkt (F06-S07/AK1). Die Perle
 * berührt eine Muschel ab 0,5 + 0,7 + 0,06 = 1,26 Abstand; an der Glocke
 * bleibt sie bei 0,5 + 1,1 = 1,6. Die Muschel ist darunter unberührbar.
 */
export const GLOCKE_RADIUS = 1.1;

/** Radius des Kollisionskörpers eines Schalters. */
export const SCHALTER_RADIUS = 0.45;

/** Tor: geschlossen ein festes Hindernis, geöffnet frei passierbar (F06-S02). */
export interface Tor {
  bereich: Quader;
}

/** Schalter: Platz wie bei einer Muschel und das Tor, das er öffnet. */
export interface SchalterPlatz extends MuschelPlatz {
  /** Index des Tors in `Kammer.tore`; beim Wechselschalter das erste seiner Tore. */
  tor: number;
  /**
   * Wechselschalter (F06-S06): Indizes der Tore, deren Zustand jede Berührung
   * umkehrt. Fehlt das Feld, öffnet der Schalter nur sein Tor.
   */
  wechselt?: number[];
}

/** Alle Tore, die ein Schalter betätigt. */
export function toreVon(s: SchalterPlatz): number[] {
  return s.wechselt ?? [s.tor];
}

export interface Kammer extends Welt {
  name: string;
  /**
   * Dauerhafte Kennung für den gespeicherten Fortschritt: Dateiname ohne
   * Reihenfolgenummer und Endung, z. B. „hoehen“ für `02-hoehen.json`.
   */
  kennung?: string;
  /** Kapitel, zu dem die Kammer gehört (F04-S04), aus dem Dateinamen. */
  kapitel?: number;
  start: V3;
  /** Plätze der Atemmuscheln; ihre Anzahl ist gerade (Paare). */
  muscheln?: MuschelPlatz[];
  /** Strömungen, die die Perle treiben (F06-S01). */
  stroemungen?: Stroemung[];
  /** Tore, die Schalter öffnen (F06-S02). */
  tore?: Tor[];
  /** Schalter; jeder öffnet ein Tor. */
  schalter?: SchalterPlatz[];
  /**
   * Strömungsröhren (F06-S04). Ihre Wände stehen zusätzlich in
   * `hindernisse`, ihre Strömungen in `stroemungen`; die Darstellung
   * zeichnet sie gesondert.
   */
  roehren?: Roehre[];
  /** Wirbel (F06-S05); sie wirken zusätzlich zu den Strömungen. */
  wirbel?: Wirbel[];
  /**
   * Dunkelzone (F06-S08): trübes Wasser, in dem man nur nahe der Perle
   * etwas sieht. Höchstens eine je Kammer; ohne Wirkung auf die Physik.
   */
  dunkelzone?: Quader;
  /** Leuchtquallen, die je einen Lichtstrahl senden (F06-S09). */
  lichter?: Lichtquelle[];
  /** Spiegelmuscheln (F06-S09); Körper hinter den Schaltern in `kugeln`. */
  spiegel?: SpiegelPlatz[];
  /** Lichtaugen (F06-S09); ein getroffenes öffnet sein Tor. */
  augen?: Lichtauge[];
  /** Leuchtsteine (F06-S10): Anfangsorte; ohne eigenen Körper. */
  steine?: V3[];
  /** Sockel (F06-S10); Körper hinter den Spiegelmuscheln in `kugeln`. */
  sockel?: SockelPlatz[];
}

/**
 * Sockel (F06-S10/AK2): Mit eingesetztem Stein öffnet er sein Tor, oder er
 * sendet als Lichtquelle einen Strahl in `richtung`.
 */
export interface SockelPlatz {
  pos: V3;
  tor?: number;
  richtung?: V3;
}

/** Radius eines Leuchtsteins und eines Sockels. */
export const STEIN_RADIUS = 0.3;
export const SOCKEL_RADIUS = 0.5;

/**
 * Abstand des Strahlbeginns vom Mittelpunkt der Quelle, bei der Leuchtqualle
 * und beim Lichtsockel. Gemeinsam für Spiel und Lösbarkeitsprüfung (T137).
 */
export const LICHT_STARTABSTAND = 0.4;
export const SOCKEL_STARTABSTAND = SOCKEL_RADIUS + 0.1;

/** Leuchtqualle: Ort und Richtung des Strahls (F06-S09/AK1). */
export interface Lichtquelle {
  pos: V3;
  richtung: V3;
}

/** Spiegelmuschel (F06-S09/AK2): Scheibe mit Normale, anfangs auf- oder zugeklappt. */
export interface SpiegelPlatz {
  pos: V3;
  /** Normale der spiegelnden Vorderseite, Länge 1. */
  normale: V3;
  offen: boolean;
}

/** Lichtauge (F06-S09/AK3): kugelförmiges Ziel, das ein Tor öffnet. */
export interface Lichtauge {
  pos: V3;
  tor: number;
}

/** Radius der Spiegelscheibe und ihres Berührkörpers. */
export const SPIEGEL_RADIUS = 0.8;
export const SPIEGEL_KOERPER = 0.5;
/** Radius eines Lichtauges. */
export const AUGE_RADIUS = 0.45;

/**
 * Welt für die Physik: Muscheln und Schalter werden zu festen Kugelkörpern,
 * geschlossene Tore zu Hindernissen. Die Kugeln stehen in fester Reihenfolge:
 * zuerst alle Muscheln (Index wie in `muscheln`), danach alle Schalter
 * (Index `muscheln.length + i`). Eine Muschel unter geschlossener Glocke
 * (F06-S07) ist ein Körper vom Glockenradius mit demselben Index; ihn zu
 * berühren heißt, die Glocke zu berühren. Für die Lösbarkeitsprüfung ist die
 * Muschel damit erreichbar, sobald die Glocke es ist (AK5).
 */
export function alsWelt(
  k: Kammer,
  offeneTore: ReadonlySet<number> = new Set(),
  gehobeneGlocken: ReadonlySet<number> = new Set(),
): Welt {
  const geschlossen = (k.tore ?? []).filter((_, i) => !offeneTore.has(i));
  return {
    raum: k.raum,
    hindernisse: [...k.hindernisse, ...geschlossen.map((t) => t.bereich)],
    kugeln: [
      ...(k.muscheln ?? []).map((m, i) => ({
        mitte: m.pos,
        radius: m.glocke && !gehobeneGlocken.has(i) ? GLOCKE_RADIUS : MUSCHEL_RADIUS,
      })),
      ...(k.schalter ?? []).map((s) => ({ mitte: s.pos, radius: SCHALTER_RADIUS })),
      // Spiegelmuscheln (F06-S09): Index muscheln + schalter + j.
      ...(k.spiegel ?? []).map((s) => ({ mitte: s.pos, radius: SPIEGEL_KOERPER })),
      // Sockel (F06-S10): Index muscheln + schalter + spiegel + j.
      ...(k.sockel ?? []).map((s) => ({ mitte: s.pos, radius: SOCKEL_RADIUS })),
    ],
  };
}

export const TESTKAMMER: Kammer = {
  name: "Testkammer",
  raum: q(-16, 0, -16, 16, 10, 16),
  // Abstand zur Rückwand, damit die Kamera beim Start frei hinter der Perle steht.
  start: v3(0, 2, 8),
  hindernisse: [
    // Vier Säulen vom Boden bis zur Decke
    q(-8, 0, -8, -6.4, 10, -6.4),
    q(6.4, 0, -8, 8, 10, -6.4),
    q(-8, 0, 6.4, -6.4, 10, 8),
    q(6.4, 0, 6.4, 8, 10, 8),
    // Niedrige Schwelle quer zur Kammer
    q(-5, 0, -1.8, 5, 1.6, -1.2),
    // Schwebender Balken
    q(-14, 4.5, 1, -9, 5.3, 3),
    // Tor: zwei Pfosten und ein Sturz
    q(-3.6, 0, -11, -2.6, 6, -10),
    q(2.6, 0, -11, 3.6, 6, -10),
    q(-3.6, 6, -11, 3.6, 7, -10),
    // Engstelle: Wand mit einer Lücke von zwei Einheiten
    q(9, 0, 2, 11.5, 10, 2.6),
    q(13.5, 0, 2, 16, 10, 2.6),
    // Würfel am Boden
    q(10, 0, -6, 12, 2, -4),
  ],
};
