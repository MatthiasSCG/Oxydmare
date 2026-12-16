// Kamera hinter der Perle (F01-S05, F05-S03/AK1).
//
//   - Weiche Nachführung: Blickpunkt und Blickrichtung folgen ihren Zielen
//     mit exponentieller Glättung, unabhängig von der Bildrate.
//   - Kein seitliches Kippen: Die Kamera blickt immer mit senkrechter
//     Oberkante auf die Perle. Die Neigung liegt zwischen −25° (von unten)
//     und 80° (von oben); bei 90° wäre „oben“ im Bild nicht mehr bestimmt.
//   - Perle immer sichtbar: Liegt eine Wand oder ein Hindernis zwischen
//     Perle und Wunschposition, rückt die Kamera sofort vor das Hindernis
//     und weicht danach weich wieder zurück.
//   - Blickrichtung: von Hand (Tastatur, Mausrad) oder wahlweise langsam
//     der Bewegungsrichtung folgend.

import type { Quader, Welt } from "./physik/kollision";
import { laenge, mal, minus, mischen, plus, v3, type V3 } from "./physik/vektor";

const GRAD = Math.PI / 180;

/** Mindestabstand der Kamera zu Wänden und Hindernissen. */
export const KAMERA_RAND = 0.35;

export interface KameraWerte {
  abstand: number;
  /** Neigung in Grad; 0 = waagrecht hinter der Perle. */
  neigung: number;
  /** Nachführrate des Blickpunkts, 1/s. */
  nachlauf: number;
  /** Ruhige Kamera: langsamere Nachführung, weichere Drehung. */
  ruhig: boolean;
}

export interface KameraZustand {
  fokus: V3;
  gier: number;
  abstand: number;
}

export interface KameraErgebnis {
  position: V3;
  blickziel: V3;
}

/** Exponentielle Glättung, unabhängig von der Bildrate. */
export function glaetten(
  aktuell: number,
  ziel: number,
  rate: number,
  dt: number,
): number {
  return aktuell + (ziel - aktuell) * (1 - Math.exp(-rate * dt));
}

/** Kleinster Winkelunterschied von a nach b, im Bereich −π bis π. */
export function winkeldifferenz(a: number, b: number): number {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Grenzen der Neigung in Grad. Die Grundneigung aus dem Einstellungsfeld
 * reicht von 0° bis 70°; der rechte Stick des Gamepads hebt und senkt den
 * Blick darüber hinaus (F01-S09/AK2, T253). Unter −25° stünde die Kamera
 * meist im Boden und rückte bis dicht an die Perle heran.
 */
export const NEIGUNG = { min: -25, max: 80 } as const;

/**
 * Begrenzt den Versatz zur Grundneigung so, dass die Summe in den Grenzen
 * bleibt. So wirkt ein Stick, der lange gegen eine Grenze gehalten wurde,
 * in der Gegenrichtung sofort.
 */
export function neigungsversatz(versatz: number, grund: number): number {
  if (!Number.isFinite(versatz)) return 0;
  return Math.min(Math.max(versatz, NEIGUNG.min - grund), NEIGUNG.max - grund);
}

/** Richtung von der Perle zur Kamera. */
export function kamerarichtung(gier: number, neigungGrad: number): V3 {
  const n = Math.min(Math.max(neigungGrad, NEIGUNG.min), NEIGUNG.max) * GRAD;
  return v3(Math.sin(gier) * Math.cos(n), Math.sin(n), Math.cos(gier) * Math.cos(n));
}

/**
 * Eintrittsabstand eines Strahls (Ursprung o, Richtung d, Länge 1) in einen
 * Quader, oder null, wenn er ihn nicht trifft. Liegt der Ursprung im Quader,
 * zählt das nicht als Treffer.
 */
export function strahlQuader(o: V3, d: V3, q: Quader): number | null {
  let tEin = -Infinity;
  let tAus = Infinity;
  for (const a of ["x", "y", "z"] as const) {
    if (Math.abs(d[a]) < 1e-12) {
      if (o[a] < q.min[a] || o[a] > q.max[a]) return null;
      continue;
    }
    const t1 = (q.min[a] - o[a]) / d[a];
    const t2 = (q.max[a] - o[a]) / d[a];
    tEin = Math.max(tEin, Math.min(t1, t2));
    tAus = Math.min(tAus, Math.max(t1, t2));
  }
  if (tEin > tAus || tAus < 0 || tEin < 0) return null;
  return tEin;
}

/** Wie weit die Kamera vom Fokus aus in Richtung d frei ist. */
export function freierAbstand(fokus: V3, d: V3, welt: Welt, rand = KAMERA_RAND): number {
  let frei = Infinity;
  // Innenraum der Kammer, um den Rand verkleinert
  for (const a of ["x", "y", "z"] as const) {
    if (d[a] > 1e-12) frei = Math.min(frei, (welt.raum.max[a] - rand - fokus[a]) / d[a]);
    if (d[a] < -1e-12) frei = Math.min(frei, (welt.raum.min[a] + rand - fokus[a]) / d[a]);
  }
  // Muscheln bleiben unberücksichtigt: Sie sind klein, und ein Ausweichen
  // beim Überfahren erzeugte häufige kleine Kamerasprünge (Befund N10 der
  // Prüfung Phase 2).
  for (const q of welt.hindernisse) {
    const gross: Quader = {
      min: v3(q.min.x - rand, q.min.y - rand, q.min.z - rand),
      max: v3(q.max.x + rand, q.max.y + rand, q.max.z + rand),
    };
    const t = strahlQuader(fokus, d, gross);
    if (t !== null) frei = Math.min(frei, t);
  }
  return Math.max(frei, 0);
}

/**
 * Lässt die Blickrichtung langsam der waagrechten Bewegung folgen, sofern
 * die Perle sich nicht auf die Kamera zu bewegt (sonst würde die Kamera
 * herumschwenken). Liefert die neue Gier.
 */
export function folgeBewegung(gier: number, vel: V3, dt: number, rate = 0.8): number {
  const tempo = Math.hypot(vel.x, vel.z);
  if (tempo < 1) return gier;
  const bewegungsGier = Math.atan2(-vel.x, -vel.z);
  const d = winkeldifferenz(gier, bewegungsGier);
  if (Math.abs(d) > 110 * GRAD) return gier;
  const staerke = Math.min(1, (tempo - 1) / 4);
  return gier + d * (1 - Math.exp(-rate * staerke * dt));
}

export function neueKamera(fokus: V3, gier: number, abstand: number): KameraZustand {
  return { fokus: { ...fokus }, gier, abstand };
}

/** Ein Bild der Kameraberechnung. */
export function fuehreKamera(
  z: KameraZustand,
  ziel: V3,
  zielGier: number,
  w: KameraWerte,
  welt: Welt,
  dt: number,
): KameraErgebnis {
  const nachlauf = w.ruhig ? w.nachlauf * 0.5 : w.nachlauf;
  const drehrate = w.ruhig ? 4 : 10;
  z.fokus = mischen(z.fokus, ziel, 1 - Math.exp(-nachlauf * dt));
  z.gier = z.gier + winkeldifferenz(z.gier, zielGier) * (1 - Math.exp(-drehrate * dt));

  const d = kamerarichtung(z.gier, w.neigung);
  const frei = Math.min(w.abstand, freierAbstand(z.fokus, d, welt));
  // Vorausschau: Ist auch in der Richtung, in die die Kamera gerade dreht,
  // Platz? So rückt sie beim Drehen weich heran, bevor ein Hindernis
  // dazwischenkommt, statt im letzten Moment zu springen (F05-S03/AK1).
  // Vorausblick proportional zum Drehtempo, höchstens 40°, in drei Stufen.
  const drehung = winkeldifferenz(z.gier, zielGier);
  const vorausWinkel = Math.max(-0.7, Math.min(0.7, drehung * 4));
  let voraus = w.abstand;
  for (const anteil of [1 / 3, 2 / 3, 1]) {
    const g = z.gier + vorausWinkel * anteil;
    voraus = Math.min(voraus, freierAbstand(z.fokus, kamerarichtung(g, w.neigung), welt));
  }
  const wunsch = Math.min(frei, voraus);
  if (frei < z.abstand) {
    // Nur wenn sonst ein Hindernis im Bild stünde: sofort heranrücken.
    z.abstand = frei;
  } else {
    z.abstand = glaetten(z.abstand, wunsch, wunsch < z.abstand ? 8 : 3, dt);
  }
  let position = plus(z.fokus, v3(d.x * z.abstand, d.y * z.abstand, d.z * z.abstand));

  // Sichtlinie von der tatsächlichen Perlenposition aus prüfen. Der
  // nachlaufende Blickpunkt kann bei schneller Fahrt um eine Ecke selbst
  // hinter einem Hindernis liegen (F01-S05/AK2).
  const zurKamera = minus(position, ziel);
  const laengeSicht = laenge(zurKamera);
  if (laengeSicht > 1e-6) {
    const r = mal(zurKamera, 1 / laengeSicht);
    const sicht = freierAbstand(ziel, r, welt);
    if (sicht < laengeSicht) position = plus(ziel, mal(r, sicht));
  }
  return { position, blickziel: { ...z.fokus } };
}
