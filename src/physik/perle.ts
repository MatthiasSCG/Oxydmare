// Bewegungsmodell der Perle (F01-S01, F01-S04/AK3).
//
// Die Perle schwebt mit neutralem Auftrieb: Ohne Eingabe wirkt keine Kraft
// außer dem Wasserwiderstand, der die Geschwindigkeit exponentiell abklingen
// lässt. Eingaben wirken auf zwei Arten:
//   - Schub (Tastatur, Auf- und Abtauchen): stetige Beschleunigung, solange
//     die Taste gehalten wird.
//   - Stoß (Trackball, Maus): sofortige Geschwindigkeitsänderung proportional
//     zur Zeigerbewegung. Wer die Kugel schneller rollt, gibt mehr Schwung.
// Waagrechte und senkrechte Bewegung folgen denselben Regeln für Trägheit
// und Widerstand.

import { addiereSkaliert, kopie, laenge, mal, v3, type V3 } from "./vektor";

export interface PerleZustand {
  pos: V3;
  vel: V3;
}

export interface Bewegungswerte {
  /** Beschleunigung bei voller Tastatureingabe waagrecht, Einheiten/s². */
  beschleunigung: number;
  /** Beschleunigung beim Auf- und Abtauchen, Einheiten/s². */
  steigBeschleunigung: number;
  /** Wasserwiderstand: Abklingrate der Geschwindigkeit, 1/s. */
  widerstand: number;
  /** Obergrenze der Geschwindigkeit, Einheiten/s. */
  hoechstgeschwindigkeit: number;
}

export interface Antrieb {
  /** Schubrichtung in Weltkoordinaten, je Achse -1 bis 1 (x, z waagrecht, y senkrecht). */
  schub: V3;
  /** Sofortige Geschwindigkeitsänderung in Einheiten/s (aus der Zeigerbewegung). */
  stoss: V3;
}

/** Unterhalb dieser Geschwindigkeit gilt die Perle als in Ruhe. */
export const RUHE_SCHWELLE = 0.002;

export const ohneAntrieb = (): Antrieb => ({ schub: v3(), stoss: v3() });

export function neuePerle(pos: V3): PerleZustand {
  return { pos: kopie(pos), vel: v3() };
}

/**
 * Berechnet die neue Geschwindigkeit für einen Physikschritt.
 * Die Position wird anschließend von der Kollision fortgeschrieben.
 */
export function beschleunige(
  z: PerleZustand,
  antrieb: Antrieb,
  w: Bewegungswerte,
  dt: number,
  /** Zusätzliche Beschleunigung von außen, etwa durch Strömung (F06-S01). */
  fremd?: V3,
): void {
  const v = z.vel;
  addiereSkaliert(v, antrieb.stoss, 1);
  v.x += antrieb.schub.x * w.beschleunigung * dt;
  v.z += antrieb.schub.z * w.beschleunigung * dt;
  v.y += antrieb.schub.y * w.steigBeschleunigung * dt;

  // Strömung als bewegtes Wasser (Befund M1 der Prüfung Phase 4): Die
  // Beschleunigung `fremd` entspricht einer Wassergeschwindigkeit
  // u = fremd / Widerstand. Der Widerstand wirkt auf die Geschwindigkeit
  // relativ zum Wasser, die Höchstgeschwindigkeit begrenzt die Eigenbewegung
  // gegenüber dem Wasser. Gegen eine Strömung mit u ≥ Höchstgeschwindigkeit
  // kommt die Perle daher mit keinem Eingabegerät an. Für schwache Strömungen
  // ist das dasselbe wie eine zusätzliche Beschleunigung.
  const k = w.widerstand;
  const u = fremd && k > 0 ? mal(fremd, 1 / k) : v3();
  const rel = v3(v.x - u.x, v.y - u.y, v.z - u.z);

  // Wasserwiderstand: exakte Lösung von dv/dt = -k·v für den Schritt.
  const daempfung = Math.exp(-k * dt);
  rel.x *= daempfung;
  rel.y *= daempfung;
  rel.z *= daempfung;
  // Ohne Widerstand wirkt die Strömung als reine Beschleunigung.
  if (fremd && k <= 0) addiereSkaliert(rel, fremd, dt);

  const tempo = laenge(rel);
  const relBegrenzt =
    tempo > w.hoechstgeschwindigkeit ? mal(rel, w.hoechstgeschwindigkeit / tempo) : rel;
  z.vel = v3(relBegrenzt.x + u.x, relBegrenzt.y + u.y, relBegrenzt.z + u.z);
  // Ruheschwelle nur ohne jeden Antrieb und ohne Strömung.
  if (
    tempo < RUHE_SCHWELLE &&
    laenge(antrieb.schub) === 0 &&
    laenge(antrieb.stoss) === 0 &&
    (!fremd || laenge(fremd) === 0)
  ) {
    z.vel = v3();
  }
}

/** Bewegt die Perle ohne Hindernisse (Kollision siehe kollision.ts). */
export function bewegeFrei(z: PerleZustand, dt: number): void {
  addiereSkaliert(z.pos, z.vel, dt);
}
