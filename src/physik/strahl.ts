// Spike Lichtstrahl mit Spiegeln (T072, Elementkatalog K6).
//
// Ein Strahl startet an einem Punkt in eine Richtung und läuft gerade, bis
// er auf ein Hindernis, eine Kugel (Perle, Muschel), ein Ziel oder einen
// Spiegel trifft. An Spiegeln wird er reflektiert, an allem anderen endet er.
// Im Spiel (T134, F06-S09) spiegelt nur die Vorderseite einer aufgeklappten
// Spiegelmuschel (`einseitig`); eine zugeklappte hält ihn auf (`sperrt`). Ein Spiegel ist eine runde Scheibe. Die Kammer
// begrenzt den Strahl. Gegen Endlosschleifen zwischen Spiegeln zählt eine
// Höchstzahl von Reflexionen.

import type { Kugel, Quader } from "./kollision";
import { minus, normiert, plus, mal, punkt, v3, type V3 } from "./vektor";

export interface Spiegel {
  mitte: V3;
  /** Normale der Spiegelfläche (wird normiert). */
  normale: V3;
  radius: number;
  /** Zugeklappt (F06-S09/AK2): Die Schale hält den Strahl von beiden Seiten auf. */
  sperrt?: boolean;
  /** Nur die Vorderseite (Normalenseite) spiegelt, die Rückseite hält auf (T134). */
  einseitig?: boolean;
}

export interface Strahlwelt {
  raum: Quader;
  hindernisse: readonly Quader[];
  kugeln?: readonly Kugel[];
  spiegel: readonly Spiegel[];
  /** Ziele (Lichtaugen) als Kugeln. */
  ziele?: readonly Kugel[];
}

export type Ende =
  | { art: "raum" }
  | { art: "hindernis"; index: number }
  | { art: "kugel"; index: number }
  | { art: "ziel"; index: number }
  | { art: "spiegel"; index: number }
  | { art: "zu viele Reflexionen" };

export interface Strahlweg {
  /** Eckpunkte: Start, jede Reflexion, Endpunkt. */
  punkte: V3[];
  /** Indizes der getroffenen Spiegel in Reihenfolge. */
  spiegel: number[];
  ende: Ende;
}

/** Abstand, um den ein reflektierter Strahl vom Spiegel abrückt. */
const ABRUECKEN = 1e-6;
export const HOECHSTE_REFLEXIONEN = 16;

/** Eintrittsabstand eines Strahls in einen Quader (Slab-Verfahren), sonst null. */
export function trifftQuader(o: V3, d: V3, q: Quader): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  for (const a of ["x", "y", "z"] as const) {
    if (Math.abs(d[a]) < 1e-12) {
      if (o[a] < q.min[a] || o[a] > q.max[a]) return null;
      continue;
    }
    const t1 = (q.min[a] - o[a]) / d[a];
    const t2 = (q.max[a] - o[a]) / d[a];
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }
  if (tmax < Math.max(tmin, 0)) return null;
  // Start im Quader: sofort getroffen.
  return tmin >= 0 ? tmin : 0;
}

/** Abstand zum Auftreffen auf eine Kugel, sonst null. */
export function trifftKugel(o: V3, d: V3, k: Kugel): number | null {
  const m = minus(o, k.mitte);
  const b = punkt(m, d);
  const c = punkt(m, m) - k.radius * k.radius;
  if (c <= 0) return 0;
  if (b > 0) return null;
  const disk = b * b - c;
  if (disk < 0) return null;
  return -b - Math.sqrt(disk);
}

/** Abstand zum Auftreffen auf eine Spiegelscheibe, sonst null. */
export function trifftSpiegel(o: V3, d: V3, s: Spiegel): number | null {
  const n = normiert(s.normale);
  const nenner = punkt(d, n);
  if (Math.abs(nenner) < 1e-9) return null; // parallel zur Fläche
  const t = punkt(minus(s.mitte, o), n) / nenner;
  if (t <= ABRUECKEN) return null;
  const p = plus(o, mal(d, t));
  const r = minus(p, s.mitte);
  return punkt(r, r) <= s.radius * s.radius ? t : null;
}

/** Spiegelt die Richtung d an der Normale n. */
export function reflektiere(d: V3, n: V3): V3 {
  const nn = normiert(n);
  return minus(d, mal(nn, 2 * punkt(d, nn)));
}

/** Austrittsabstand aus dem Raum (der Strahl startet innen). */
function raumende(o: V3, d: V3, q: Quader): number {
  let t = Infinity;
  for (const a of ["x", "y", "z"] as const) {
    if (d[a] > 1e-12) t = Math.min(t, (q.max[a] - o[a]) / d[a]);
    else if (d[a] < -1e-12) t = Math.min(t, (q.min[a] - o[a]) / d[a]);
  }
  return Math.max(0, t);
}

export function verfolgeStrahl(
  start: V3,
  richtung: V3,
  w: Strahlwelt,
  hoechsteReflexionen = HOECHSTE_REFLEXIONEN,
): Strahlweg {
  let o = start;
  let d = normiert(richtung);
  const punkte = [start];
  // Ohne Richtung kein Strahl; statt NaN-Punkten ein leerer Weg (Befund N7, Phase 5).
  if (d.x === 0 && d.y === 0 && d.z === 0)
    return { punkte, spiegel: [], ende: { art: "raum" } };
  const spiegel: number[] = [];
  let zuletzt = -1;
  for (let schritt = 0; schritt <= hoechsteReflexionen; schritt++) {
    let bestT = raumende(o, d, w.raum);
    let ende: Ende = { art: "raum" };
    let spiegelTreffer = -1;
    w.hindernisse.forEach((q, i) => {
      const t = trifftQuader(o, d, q);
      if (t !== null && t < bestT)
        [bestT, ende, spiegelTreffer] = [t, { art: "hindernis", index: i }, -1];
    });
    (w.kugeln ?? []).forEach((k, i) => {
      const t = trifftKugel(o, d, k);
      if (t !== null && t < bestT)
        [bestT, ende, spiegelTreffer] = [t, { art: "kugel", index: i }, -1];
    });
    (w.ziele ?? []).forEach((k, i) => {
      const t = trifftKugel(o, d, k);
      if (t !== null && t < bestT)
        [bestT, ende, spiegelTreffer] = [t, { art: "ziel", index: i }, -1];
    });
    w.spiegel.forEach((s, i) => {
      // Der gerade verlassene Spiegel kann nicht sofort wieder getroffen werden.
      if (i === zuletzt) return;
      const t = trifftSpiegel(o, d, s);
      if (t !== null && t < bestT) [bestT, spiegelTreffer] = [t, i];
    });
    const p = plus(o, mal(d, bestT));
    punkte.push(p);
    if (spiegelTreffer < 0) return { punkte, spiegel, ende };
    // Zugeklappte Muschel oder Rückseite eines einseitigen Spiegels: Ende.
    const sp = w.spiegel[spiegelTreffer]!;
    if (sp.sperrt || (sp.einseitig && punkt(d, sp.normale) > 0))
      return { punkte, spiegel, ende: { art: "spiegel", index: spiegelTreffer } };
    spiegel.push(spiegelTreffer);
    if (schritt === hoechsteReflexionen) break;
    d = normiert(reflektiere(d, w.spiegel[spiegelTreffer]!.normale));
    o = plus(p, mal(d, ABRUECKEN));
    zuletzt = spiegelTreffer;
  }
  return { punkte, spiegel, ende: { art: "zu viele Reflexionen" } };
}

/** Normale eines Spiegels, der um die senkrechte Achse in Schritten gedreht ist. */
export function spiegelNormale(stellung: number, schritte = 8): V3 {
  const w = (stellung % schritte) * ((2 * Math.PI) / schritte);
  return v3(Math.sin(w), 0, Math.cos(w));
}
