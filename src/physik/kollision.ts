// Kollision der Perle mit Kammerwänden und Hindernissen (F01-S06).
//
// Die Kammer ist ein Quader, in dem sich die Perle bewegt. Hindernisse sind
// achsparallele Quader. Als nächster Punkt eines Hindernisses gilt der auf
// den Quader begrenzte Kugelmittelpunkt. Dadurch verhalten sich Kanten und
// Ecken wie abgerundet, und die Perle gleitet an ihnen ab, statt hängen zu
// bleiben (AK3). Die Bewegung wird in Teilschritte zerlegt, die kürzer als
// der Radius sind. So kann die Perle auch bei hoher Geschwindigkeit nicht
// durch eine Wand tunneln (AK1).

import type { PerleZustand } from "./perle";
import { laenge, mal, minus, punkt, v3, type V3 } from "./vektor";

export interface Quader {
  min: V3;
  max: V3;
}

export interface Kugel {
  mitte: V3;
  radius: number;
}

export interface Welt {
  /** Innenraum der Kammer; die Perle bleibt darin. */
  raum: Quader;
  /** Feste Hindernisse in der Kammer. */
  hindernisse: Quader[];
  /** Feste kugelförmige Körper, etwa Atemmuscheln. */
  kugeln?: Kugel[];
}

/** Abstand, ab dem die Perle eine Kugel als berührt gilt (F02-S01/AK2). */
export const BERUEHRUNG = 0.06;

/**
 * Indizes der Kugeln, die die Perle gerade berührt oder fast berührt.
 * Die Toleranz sorgt dafür, dass auch eine sehr langsame Annäherung zählt.
 */
export function beruehrteKugeln(
  p: V3,
  r: number,
  welt: Welt,
  toleranz = BERUEHRUNG,
): number[] {
  const ergebnis: number[] = [];
  (welt.kugeln ?? []).forEach((k, i) => {
    if (laenge(minus(p, k.mitte)) <= r + k.radius + toleranz) ergebnis.push(i);
  });
  return ergebnis;
}

function loeseKugel(
  z: PerleZustand,
  r: number,
  k: Kugel,
  w: Kontaktwerte,
): Kontakt | null {
  const d = minus(z.pos, k.mitte);
  const dist = laenge(d);
  const grenze = r + k.radius;
  if (dist >= grenze) return null;
  const n = dist > 1e-9 ? mal(d, 1 / dist) : v3(0, 1, 0);
  z.pos = v3(
    k.mitte.x + n.x * grenze,
    k.mitte.y + n.y * grenze,
    k.mitte.z + n.z * grenze,
  );
  const wandpunkt = v3(
    k.mitte.x + n.x * k.radius,
    k.mitte.y + n.y * k.radius,
    k.mitte.z + n.z * k.radius,
  );
  return stoss(z, n, wandpunkt, w);
}

export interface Kontaktwerte {
  /** Anteil der senkrechten Geschwindigkeit, der beim Aufprall erhalten bleibt. */
  abprall: number;
  /** Anteil der Geschwindigkeit entlang der Wand, der beim Aufprall verloren geht. */
  wandreibung: number;
}

export interface Kontakt {
  /** Berührpunkt auf der Wand. */
  punkt: V3;
  /** Wandnormale, zeigt zur Perle. */
  normale: V3;
  /** Geschwindigkeit senkrecht zur Wand vor dem Aufprall (≥ 0). */
  aufprall: number;
}

const begrenze = (w: number, a: number, b: number) => Math.min(Math.max(w, a), b);

export function naechsterPunkt(q: Quader, p: V3): V3 {
  return v3(
    begrenze(p.x, q.min.x, q.max.x),
    begrenze(p.y, q.min.y, q.max.y),
    begrenze(p.z, q.min.z, q.max.z),
  );
}

/**
 * Wendet Abprall und Wandreibung an und meldet den Kontakt.
 *
 * Reibung nach dem Coulomb-Modell: Die Geschwindigkeit entlang der Wand
 * sinkt um höchstens Reibwert × Stoß senkrecht zur Wand. Dauerhaftes Drücken
 * gegen eine Wand bremst damit gleich stark, egal ob es in vielen kleinen
 * oder wenigen großen Schritten geschieht (unabhängig von der Bildrate,
 * F01-S01/AK5), und die Perle gleitet weiter, statt hängen zu bleiben
 * (F01-S06/AK3).
 */
function stoss(z: PerleZustand, n: V3, punktAufWand: V3, w: Kontaktwerte): Kontakt {
  const vn = punkt(z.vel, n);
  if (vn >= 0) return { punkt: punktAufWand, normale: n, aufprall: 0 };
  const senkrecht = mal(n, vn);
  const entlang = minus(z.vel, senkrecht);
  const tempoEntlang = laenge(entlang);
  const normalstoss = -vn * (1 + w.abprall);
  const bremsung = Math.min(tempoEntlang, w.wandreibung * normalstoss);
  const faktor = tempoEntlang > 1e-12 ? 1 - bremsung / tempoEntlang : 1;
  z.vel = v3(
    entlang.x * faktor - senkrecht.x * w.abprall,
    entlang.y * faktor - senkrecht.y * w.abprall,
    entlang.z * faktor - senkrecht.z * w.abprall,
  );
  return { punkt: punktAufWand, normale: n, aufprall: -vn };
}

function loeseHindernis(
  z: PerleZustand,
  r: number,
  q: Quader,
  w: Kontaktwerte,
): Kontakt | null {
  const p = z.pos;
  const c = naechsterPunkt(q, p);
  const d = minus(p, c);
  const dist = laenge(d);
  if (dist >= r) return null;
  let n: V3;
  let tiefe: number;
  if (dist > 1e-9) {
    n = mal(d, 1 / dist);
    tiefe = r - dist;
  } else {
    // Mittelpunkt im Quader: auf kürzestem Weg hinaus.
    const wege: [number, V3][] = [
      [p.x - q.min.x, v3(-1, 0, 0)],
      [q.max.x - p.x, v3(1, 0, 0)],
      [p.y - q.min.y, v3(0, -1, 0)],
      [q.max.y - p.y, v3(0, 1, 0)],
      [p.z - q.min.z, v3(0, 0, -1)],
      [q.max.z - p.z, v3(0, 0, 1)],
    ];
    wege.sort((a, b) => a[0] - b[0]);
    [tiefe, n] = [wege[0]![0] + r, wege[0]![1]];
  }
  p.x += n.x * tiefe;
  p.y += n.y * tiefe;
  p.z += n.z * tiefe;
  return stoss(z, n, c, w);
}

function loeseRaum(z: PerleZustand, r: number, raum: Quader, w: Kontaktwerte): Kontakt[] {
  const kontakte: Kontakt[] = [];
  const p = z.pos;
  for (const achse of ["x", "y", "z"] as const) {
    const n = v3();
    if (p[achse] - r < raum.min[achse]) {
      p[achse] = raum.min[achse] + r;
      n[achse] = 1;
    } else if (p[achse] + r > raum.max[achse]) {
      p[achse] = raum.max[achse] - r;
      n[achse] = -1;
    } else continue;
    const wandpunkt = { ...p };
    wandpunkt[achse] = n[achse] > 0 ? raum.min[achse] : raum.max[achse];
    kontakte.push(stoss(z, n, wandpunkt, w));
  }
  return kontakte;
}

/**
 * Bewegt die Perle um einen Physikschritt und löst alle Kollisionen auf.
 * Liefert die Kontakte mit Aufprall (für Klang und Lichtpuls).
 */
export function bewege(
  z: PerleZustand,
  r: number,
  welt: Welt,
  w: Kontaktwerte,
  dt: number,
  /** Sammelt die Indizes aller Kugeln, die in einem Teilschritt berührt wurden. */
  beruehrt?: Set<number>,
): Kontakt[] {
  const weg = laenge(z.vel) * dt;
  const teile = Math.max(1, Math.ceil(weg / (0.25 * r)));
  const h = dt / teile;
  const kontakte: Kontakt[] = [];
  for (let i = 0; i < teile; i++) {
    z.pos.x += z.vel.x * h;
    z.pos.y += z.vel.y * h;
    z.pos.z += z.vel.z * h;
    // Zwei Durchgänge, damit Ecken zwischen mehreren Flächen sauber aufgelöst werden.
    for (let durchgang = 0; durchgang < 2; durchgang++) {
      for (const q of welt.hindernisse) {
        const k = loeseHindernis(z, r, q, w);
        if (k && k.aufprall > 0) kontakte.push(k);
      }
      for (const kugel of welt.kugeln ?? []) {
        const k = loeseKugel(z, r, kugel, w);
        if (k && k.aufprall > 0) kontakte.push(k);
      }
      for (const k of loeseRaum(z, r, welt.raum, w)) if (k.aufprall > 0) kontakte.push(k);
    }
    // Berührung je Teilschritt erfassen: Bei schneller Fahrt prallt die Perle
    // sonst innerhalb eines Schritts ab, ohne dass die Berührung zählt
    // (Befund M2 der Prüfung Phase 2, F02-S01/AK2).
    if (beruehrt) for (const i of beruehrteKugeln(z.pos, r, welt)) beruehrt.add(i);
  }
  return kontakte;
}

/**
 * Höhe des nächsten Bodens unter einem Punkt: Oberseite eines Hindernisses
 * oder Kammerboden. Dient der Höhenmarke unter der Perle.
 */
export function bodenUnter(p: V3, welt: Welt): number {
  let boden = welt.raum.min.y;
  for (const q of welt.hindernisse) {
    const ueber =
      p.x >= q.min.x &&
      p.x <= q.max.x &&
      p.z >= q.min.z &&
      p.z <= q.max.z &&
      q.max.y <= p.y;
    if (ueber && q.max.y > boden) boden = q.max.y;
  }
  return boden;
}
