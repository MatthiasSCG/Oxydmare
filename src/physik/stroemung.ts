// Strömungen (F06-S01): Bereiche, in denen das Wasser die Perle in
// eine Richtung treibt. Am Rand eines Bereichs nimmt die Wirkung über eine
// Randzone weich ab, damit die Perle nicht schlagartig erfasst wird.

import type { Quader } from "../physik/kollision";
import type { Bewegungswerte } from "./perle";
import { normiert, v3, type V3 } from "../physik/vektor";

export interface Stroemung {
  bereich: Quader;
  /** Richtung des Wassers (wird normiert). */
  richtung: V3;
  /** Beschleunigung in der Mitte des Bereichs, Einheiten/s². */
  staerke: number;
  /**
   * Vielfaches der Grenze aus `unueberwindbarAb` (Strömungsröhre, F06-S04).
   * Ist es gesetzt, folgt die wirksame Stärke den aktuellen Bewegungswerten,
   * damit die Strömung bei jeder Reglerstellung unüberwindbar bleibt;
   * `staerke` gilt dann für die Standardwerte (Lösbarkeitsprüfung, Darstellung).
   */
  grenzfaktor?: number;
}

/**
 * Stärke, ab der eine Strömung mit keinem Eingabegerät zu überwinden ist
 * (F06-S01/AK4): Das Wasser fließt dann mindestens so schnell, wie sich die
 * Perle gegenüber dem Wasser höchstens bewegen kann (siehe `beschleunige`).
 * Gegen die Tastatur allein reicht schon die Stärke ihrer Beschleunigung.
 */
export function unueberwindbarAb(w: Bewegungswerte): number {
  return w.widerstand * w.hoechstgeschwindigkeit;
}

/** Breite der Randzone, in der die Wirkung von 0 auf voll ansteigt. */
export const RANDZONE = 0.8;

/** Anteil 0 bis 1, wie tief p im Bereich liegt (0 außen, 1 ab Randzone innen). */
export function tiefe(q: Quader, p: V3): number {
  let m = Infinity;
  for (const a of ["x", "y", "z"] as const) {
    m = Math.min(m, p[a] - q.min[a], q.max[a] - p[a]);
  }
  if (m <= 0) return 0;
  return Math.min(1, m / RANDZONE);
}

/**
 * Wirksame Stärke einer Strömung. Ohne Bewegungswerte oder ohne Grenzfaktor
 * ist das die feste Stärke, sonst das Vielfache der aktuellen Grenze.
 */
export function wirksameStaerke(s: Stroemung, w?: Bewegungswerte): number {
  return s.grenzfaktor !== undefined && w
    ? s.grenzfaktor * unueberwindbarAb(w)
    : s.staerke;
}

/**
 * Summe der Strömungsbeschleunigungen am Ort p. Mit den aktuellen
 * Bewegungswerten `w` passen sich Strömungen mit Grenzfaktor an (F06-S04/AK1).
 */
export function stroemungAn(
  p: V3,
  stroemungen: readonly Stroemung[],
  w?: Bewegungswerte,
): V3 {
  const a = v3();
  for (const s of stroemungen) {
    const t = tiefe(s.bereich, p);
    if (t === 0) continue;
    const r = normiert(s.richtung);
    const staerke = wirksameStaerke(s, w);
    a.x += r.x * staerke * t;
    a.y += r.y * staerke * t;
    a.z += r.z * staerke * t;
  }
  return a;
}
