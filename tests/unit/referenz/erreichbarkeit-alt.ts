// Referenz: Lösbarkeitsprüfung vor dem Belegungsraster (Stand vor T085), nur
// für den Gleichwertigkeitstest. Nicht ändern.
// Erreichbarkeit der Atemmuscheln (F02-S04/AK3, F02-S03/AK4).
//
// Die Perle schwebt frei in drei Dimensionen. Eine Muschel ist erreichbar,
// wenn es vom Start aus einen zusammenhängenden freien Weg für die Perle zu
// einer Position gibt, an der sie die Muschel berührt. Geprüft wird auf einem
// Raster: Eine Rasterzelle ist frei, wenn die Perle dort weder Wand noch
// Hindernis noch Muschel durchdringt. Vom Start aus werden alle verbundenen
// freien Zellen markiert (Flutung über die sechs Nachbarn).
//
// Schalter und Tore (F06-S02/AK5): Geschlossene Tore sind Hindernisse.
// Jeder erreichbare Schalter öffnet sein Tor, danach wird erneut geflutet,
// bis sich nichts mehr öffnet. Weil ein geöffnetes Tor offen bleibt, hängt
// das Ergebnis nicht von der Reihenfolge ab: Was so erreicht wird, ist mit
// einer möglichen Schalterfolge erreichbar, und nichts darüber hinaus.

import { BERUEHRUNG, naechsterPunkt, type Welt } from "../../../src/physik/kollision";
import { abstand, minus, laenge, v3, type V3 } from "../../../src/physik/vektor";
import { alsWelt, PERLE_RADIUS, type Kammer } from "../../../src/welt/testkammer";

export interface Erreichbarkeit {
  /** Indizes der Muscheln, die auf keinem Weg erreichbar sind. */
  muscheln: number[];
  /** Indizes der Schalter, die auf keinem Weg erreichbar sind. */
  schalter: number[];
  /** Tore, die sich mit erreichbaren Schaltern öffnen lassen. */
  offeneTore: number[];
}

export function erreichbarkeit(kammer: Kammer, schritt = 0.5): Erreichbarkeit {
  const anzahlMuscheln = (kammer.muscheln ?? []).length;
  const schalter = kammer.schalter ?? [];
  const offen = new Set<number>();
  for (;;) {
    const erreicht = erreichteKugeln(alsWelt(kammer, offen), kammer.start, schritt);
    let neu = false;
    schalter.forEach((s, i) => {
      if (erreicht.has(anzahlMuscheln + i) && !offen.has(s.tor)) {
        offen.add(s.tor);
        neu = true;
      }
    });
    if (!neu) {
      const fehlend = (n: number, versatz: number) =>
        Array.from({ length: n }, (_, i) => i).filter((i) => !erreicht.has(versatz + i));
      return {
        muscheln: fehlend(anzahlMuscheln, 0),
        schalter: fehlend(schalter.length, anzahlMuscheln),
        offeneTore: [...offen].sort((a, b) => a - b),
      };
    }
  }
}

export function unerreichbareMuscheln(kammer: Kammer, schritt = 0.5): number[] {
  return erreichbarkeit(kammer, schritt).muscheln;
}

/** Indizes aller Kugelkörper der Welt, die die Perle vom Start aus berühren kann. */
function erreichteKugeln(welt: Welt, start: V3, schritt: number): Set<number> {
  const r = PERLE_RADIUS;
  const { min, max } = welt.raum;
  const nx = Math.floor((max.x - min.x - 2 * r) / schritt) + 1;
  const ny = Math.floor((max.y - min.y - 2 * r) / schritt) + 1;
  const nz = Math.floor((max.z - min.z - 2 * r) / schritt) + 1;
  const punkt = (i: number, j: number, k: number): V3 =>
    v3(min.x + r + i * schritt, min.y + r + j * schritt, min.z + r + k * schritt);

  const frei = (p: V3): boolean => {
    for (const q of welt.hindernisse)
      if (abstand(p, naechsterPunkt(q, p)) < r) return false;
    for (const k of welt.kugeln ?? [])
      if (laenge(minus(p, k.mitte)) < r + k.radius) return false;
    return true;
  };

  const index = (i: number, j: number, k: number) => (i * ny + j) * nz + k;
  const besucht = new Uint8Array(nx * ny * nz);
  const s = start;
  const si = Math.round((s.x - min.x - r) / schritt);
  const sj = Math.round((s.y - min.y - r) / schritt);
  const sk = Math.round((s.z - min.z - r) / schritt);
  if (!frei(punkt(si, sj, sk))) throw new Error("Startpunkt liegt nicht frei.");

  const kugeln = welt.kugeln ?? [];
  const erreicht = new Set<number>();
  const offen: [number, number, number][] = [[si, sj, sk]];
  besucht[index(si, sj, sk)] = 1;
  const nachbarn = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ] as const;
  while (offen.length > 0) {
    const [i, j, k] = offen.pop()!;
    const p = punkt(i, j, k);
    kugeln.forEach((kug, m) => {
      if (erreicht.has(m)) return;
      // Liegt die Muschel in Reichweite eines Rasterschritts, wird das letzte
      // Wegstück bis zur Berührposition in feinen Schritten auf freie Bahn
      // geprüft. Ein pauschaler Zuschlag würde durch dünne Wände hindurch
      // zählen (Befund M1 der Prüfung Phase 2).
      const d = minus(p, kug.mitte);
      const l = laenge(d);
      const beruehrabstand = r + kug.radius + BERUEHRUNG / 2;
      if (l > beruehrabstand + 1.5 * schritt) return;
      if (l <= beruehrabstand) {
        erreicht.add(m);
        return;
      }
      const ziel = v3(
        kug.mitte.x + (d.x / l) * beruehrabstand,
        kug.mitte.y + (d.y / l) * beruehrabstand,
        kug.mitte.z + (d.z / l) * beruehrabstand,
      );
      const stuecke = Math.ceil(abstand(p, ziel) / 0.02);
      for (let s = 1; s <= stuecke; s++) {
        const t = s / stuecke;
        const q = v3(
          p.x + (ziel.x - p.x) * t,
          p.y + (ziel.y - p.y) * t,
          p.z + (ziel.z - p.z) * t,
        );
        if (!frei(q)) return;
      }
      erreicht.add(m);
    });
    for (const [di, dj, dk] of nachbarn) {
      const a = i + di;
      const b = j + dj;
      const c = k + dk;
      if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
      const x = index(a, b, c);
      if (besucht[x]) continue;
      besucht[x] = 1;
      if (frei(punkt(a, b, c))) offen.push([a, b, c]);
    }
  }
  return erreicht;
}
