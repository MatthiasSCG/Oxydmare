// Verbindungen zwischen Schalter, Lichtauge oder Sockel und Tor (F07-S04/AK3, T233).
//
// Reine Funktionen auf dem rohen Kammertext: Ein Verweis wird gesetzt, ohne
// dass der Bauende Nummern eintippt, und alle Verbindungen lassen sich als
// Linien im Raum zeigen.

import type { V3 } from "../physik/vektor";
import { ortVon, type Elementbezug, type Ort } from "./meldungen";

type Roh = Record<string, unknown>;

/** Elementarten, die ein Tor öffnen können. */
export const VERBINDBAR = new Set(["schalter", "augen", "sockel"]);

const mitte = (o: Ort): V3 => ({
  x: (o.min.x + o.max.x) / 2,
  y: (o.min.y + o.max.y) / 2,
  z: (o.min.z + o.max.z) / 2,
});

/**
 * Verbindet ein Element mit dem Tor `tor`. Ein Schalter, Lichtauge oder
 * Sockel öffnet danach dieses Tor; ein Sockel mit Strahlrichtung wird zum
 * Torsockel. Ein Wechselschalter schaltet das Tor zusätzlich um, oder nicht
 * mehr, wenn es schon in seiner Liste stand. Andere Elemente und ein Tor,
 * das es nicht gibt, ändern nichts.
 */
export function verbinde(roh: Roh, e: Elementbezug, tor: number): Roh {
  const neu = structuredClone(roh);
  const tore = Array.isArray(neu.tore) ? neu.tore.length : 0;
  const liste = neu[e.art];
  if (!VERBINDBAR.has(e.art) || e.index === null || !Array.isArray(liste)) return neu;
  if (!Number.isInteger(tor) || tor < 0 || tor >= tore) return neu;
  const w = liste[e.index];
  if (!w || typeof w !== "object" || Array.isArray(w)) return neu;
  const o = { ...(w as Roh) };
  if (Array.isArray(o.wechselt)) {
    const l = o.wechselt as unknown[];
    o.wechselt = l.includes(tor) ? l.filter((t) => t !== tor) : [...l, tor];
  } else {
    o.tor = tor;
    if (e.art === "sockel") delete o.richtung;
  }
  liste[e.index] = o;
  return neu;
}

/** Ort eines Schalters, Lichtauges oder Sockels. */
function ortDes(w: unknown): Ort | null {
  return ortVon(w);
}

/**
 * Alle Verbindungen als Linien von der Mitte des öffnenden Elements zur Mitte
 * seines Tors. Ungültige Verweise (ein Tor, das es nicht gibt) ergeben keine
 * Linie; die Werkstatt meldet sie ohnehin.
 */
export function verbindungen(roh: Roh): [V3, V3][] {
  const tore = (Array.isArray(roh.tore) ? roh.tore : []).map((t) =>
    t && typeof t === "object" ? ortVon((t as Roh).bereich) : null,
  );
  const linien: [V3, V3][] = [];
  for (const art of VERBINDBAR) {
    const l = roh[art];
    if (!Array.isArray(l)) continue;
    for (const w of l) {
      if (!w || typeof w !== "object") continue;
      const o = w as Roh;
      const von = ortDes(o);
      if (!von) continue;
      const ziele = Array.isArray(o.wechselt) ? o.wechselt : [o.tor];
      for (const t of ziele) {
        const ziel = typeof t === "number" ? tore[t] : null;
        if (ziel) linien.push([mitte(von), mitte(ziel)]);
      }
      // Ein Lichtsockel zeigt seine Strahlrichtung als kurze Linie (Befund M3
      // der Prüfung Phase 14, T246).
      const r = o.richtung;
      if (
        art === "sockel" &&
        Array.isArray(r) &&
        r.length === 3 &&
        r.every(Number.isFinite)
      ) {
        const [x, y, z] = r as number[];
        const l = Math.hypot(x!, y!, z!);
        if (l > 0) {
          const a = mitte(von);
          linien.push([
            a,
            {
              x: a.x + (x! / l) * STRAHLZEIGER,
              y: a.y + (y! / l) * STRAHLZEIGER,
              z: a.z + (z! / l) * STRAHLZEIGER,
            },
          ]);
        }
      }
    }
  }
  return linien;
}

/** Länge der Linie, die die Strahlrichtung eines Lichtsockels zeigt. */
export const STRAHLZEIGER = 2;
