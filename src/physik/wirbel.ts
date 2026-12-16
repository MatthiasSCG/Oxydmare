// Wirbel (F06-S05, Elementkatalog K3): Wasser, das um eine Achse kreist.
// Die Wirkung ist tangential und folgt über den Radius dem Profil
// sin²(π·r/R): null in der Mitte und am Rand, voll bei halbem Radius, an
// beiden Enden ohne Knick. Entlang der Achse setzt sie über die Randzone
// weich ein, wie bei Strömungen.
//
// Die Perle folgt dem Wasser mit Verzögerung; ein Druckgefälle, das sie auf
// der Kreisbahn hielte, ist nicht nachgebildet. Der Wirbel nimmt sie deshalb
// ein Stück mit und schleudert sie nach außen; er hält sie nie fest (T103).
//
// An jeder Stelle des Wirbels soll auch die Tastatur, das schwächste
// Eingabegerät, gegen das Wasser vorankommen (F06-S05/AK3). Dann bildet der
// Wirbel nirgends ein verdecktes Einbahnstück, und die Lösbarkeitsprüfung,
// die Wirbel nicht mitrechnet, bleibt gültig. Bezug ist die
// Eigengeschwindigkeit der Tastatur gegenüber dem Wasser: Beschleunigung
// durch Widerstand, höchstens die Höchstgeschwindigkeit; als Beschleunigung
// ausgedrückt min(Beschleunigung, Widerstand · Höchstgeschwindigkeit). Das
// liegt nie über der Grenze aus F06-S01. Die Stärke in der Kammerdatei gilt
// für die Standardwerte und wird im Spiel mit diesem Bezug umgerechnet; so
// bleibt das Verhältnis von Wasser zu Tastatur bei jeder Reglerstellung gleich.

import type { Quader } from "./kollision";
import type { Bewegungswerte } from "./perle";
import { RANDZONE, unueberwindbarAb } from "./stroemung";
import { v3, type V3 } from "./vektor";

export type Achse = "x" | "y" | "z";

export interface Wirbel {
  mitte: V3;
  /** Achse, um die das Wasser kreist. */
  achse: Achse;
  /** +1: gegen den Uhrzeigersinn, von der Spitze der Achse aus gesehen; −1: mit ihm. */
  drehsinn: 1 | -1;
  /** Radius, in dem der Wirbel wirkt. */
  radius: number;
  /** Höchste Beschleunigung bei halbem Radius, für die Standardwerte, E/s². */
  staerke: number;
  /** Stärke als Anteil am Tastaturbezug der Standardwerte (beim Laden gesetzt). */
  anteil: number;
  /** Ausdehnung entlang der Achse; ohne Angabe unbegrenzt. */
  laenge?: number;
}

/** Höchstanteil der Stärke am Bezug der Tastatur (F06-S05/AK3). */
export const WIRBEL_HOECHSTANTEIL = 0.8;

/**
 * Bezug der Tastatur als Beschleunigung, siehe Kopfkommentar. Bei senkrechter
 * Achse kreist das Wasser waagrecht, dagegen wirkt die waagrechte
 * Beschleunigung. Bei waagrechter Achse strömt es auch senkrecht, dagegen
 * hilft nur das Auf- und Abtauchen; dann zählt auch die Steigbeschleunigung
 * (Befund N1 der Prüfung Phase 7).
 */
export function tastaturbezug(w: Bewegungswerte, achse: Achse = "y"): number {
  const waagrecht = Math.min(w.beschleunigung, unueberwindbarAb(w));
  return achse === "y" ? waagrecht : Math.min(waagrecht, w.steigBeschleunigung);
}

/** Profil über den Radius: 0 in der Mitte und am Rand, 1 bei halbem Radius. */
export function wirbelprofil(r: number, radius: number): number {
  if (r <= 0 || r >= radius) return 0;
  const s = Math.sin((Math.PI * r) / radius);
  return s * s;
}

const ACHSEN: readonly Achse[] = ["x", "y", "z"];

/** Die beiden Achsen quer zur Wirbelachse, in rechtshändiger Reihenfolge. */
export function querachsen(a: Achse): [Achse, Achse] {
  return a === "x" ? ["y", "z"] : a === "y" ? ["z", "x"] : ["x", "y"];
}

/**
 * Wirksame Stärke: mit Bewegungswerten auf deren Tastaturbezug umgerechnet,
 * sonst die Stärke für die Standardwerte.
 */
export function wirksameWirbelstaerke(wb: Wirbel, w?: Bewegungswerte): number {
  return w ? wb.anteil * tastaturbezug(w, wb.achse) : wb.staerke;
}

/** Beschleunigung durch alle Wirbel am Ort p, mit den aktuellen Bewegungswerten `w`. */
export function wirbelAn(p: V3, wirbel: readonly Wirbel[], w?: Bewegungswerte): V3 {
  const a = v3();
  for (const wb of wirbel) {
    const [u, v] = querachsen(wb.achse);
    const entlang = p[wb.achse] - wb.mitte[wb.achse];
    let axial = 1;
    if (wb.laenge !== undefined) {
      axial = Math.min(1, Math.max(0, (wb.laenge / 2 - Math.abs(entlang)) / RANDZONE));
      if (axial === 0) continue;
    }
    const du = p[u] - wb.mitte[u];
    const dv = p[v] - wb.mitte[v];
    const r = Math.hypot(du, dv);
    const f = wirbelprofil(r, wb.radius);
    if (f === 0) continue;
    const s = (wirksameWirbelstaerke(wb, w) * f * axial * wb.drehsinn) / r;
    // Tangente: Achse × radialer Anteil, für (u, v, Achse) rechtshändig.
    a[u] += -dv * s;
    a[v] += du * s;
  }
  return a;
}

/** Umhüllender Quader eines Wirbels, begrenzt auf den Raum. */
export function wirbelhuelle(wb: Wirbel, raum: Quader): Quader {
  const lo = { x: 0, y: 0, z: 0 };
  const hi = { x: 0, y: 0, z: 0 };
  for (const k of ACHSEN) {
    const halb =
      k === wb.achse ? (wb.laenge !== undefined ? wb.laenge / 2 : Infinity) : wb.radius;
    lo[k] = Math.max(raum.min[k], wb.mitte[k] - halb);
    hi[k] = Math.min(raum.max[k], wb.mitte[k] + halb);
  }
  return { min: v3(lo.x, lo.y, lo.z), max: v3(hi.x, hi.y, hi.z) };
}
