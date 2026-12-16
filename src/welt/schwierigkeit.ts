// Schwierigkeitsmaß einer Kammer (T088, Methodik in Kammergestaltung).
//
// Schwierigkeit = 2 × Paare + mittlerer Weg / 10 + Höhenspanne / 5
//                 + 2 × (Elementarten + nötige Schaltschritte)
//
// Der Weg ist die kürzeste Strecke vom Start bis in Berührweite jeder
// Muschel, ermittelt mit einer Breitensuche auf dem Raster der
// Lösbarkeitsprüfung, bei geöffneten Toren. Schaltschritte sind die Tore,
// die für die Lösung geöffnet werden müssen, und die nötigen Lichtsockel.
// Bekannte Grenze: Der Weg zu den Muscheln enthält keine Umwege, um Steine
// zu holen oder Spiegel aufzuklappen (T146).

import { laenge, minus, v3 } from "../physik/vektor";
import {
  belegung,
  erreichbarkeit,
  RASTER_FEIN,
  RASTER_GROB,
  startpunkt,
} from "./erreichbarkeit";
import { alsWelt, PERLE_RADIUS, toreVon, type Kammer } from "./testkammer";

export interface Schwierigkeit {
  paare: number;
  /** Mittlerer kürzester Weg vom Start zu den Muscheln, Einheiten. */
  mittlererWeg: number;
  /** Abstand zwischen tiefster und höchster Muschel, Einheiten. */
  hoehenspanne: number;
  /** Elementarten (Strömung, Tor) plus nötige Schaltschritte. */
  elemente: number;
  wert: number;
}

/** Kürzeste Rasterwege vom Start bis in Berührweite jeder Muschel. */
function wege(kammer: Kammer, offeneTore: ReadonlySet<number>, s: number): number[] {
  const r = PERLE_RADIUS;
  const welt = alsWelt(kammer, offeneTore);
  const { min, max } = welt.raum;
  const n = [max.x - min.x, max.y - min.y, max.z - min.z].map(
    (l) => Math.floor((l - 2 * r) / s) + 1,
  ) as [number, number, number];
  const [nx, ny, nz] = n;
  const belegt = belegung(welt, r, s, n);
  const dist = new Float64Array(nx * ny * nz).fill(-1);
  const idx = (i: number, j: number, k: number) => (i * ny + j) * nz + k;
  // Startpunkt wie in der Lösbarkeitsprüfung, immer im Raster (Befund H1, Phase 6).
  const start = startpunkt(welt, kammer.start, s);
  const schlange: number[][] = [[...start]];
  dist[idx(...start)] = 0;
  for (let h = 0; h < schlange.length; h++) {
    const [i, j, k] = schlange[h] as [number, number, number];
    const nachbarn = [
      [i + 1, j, k],
      [i - 1, j, k],
      [i, j + 1, k],
      [i, j - 1, k],
      [i, j, k + 1],
      [i, j, k - 1],
    ] as const;
    for (const [a, b, c] of nachbarn) {
      if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
      const x = idx(a, b, c);
      if (dist[x]! >= 0 || belegt[x]) continue;
      dist[x] = dist[idx(i, j, k)]! + s;
      schlange.push([a, b, c]);
    }
  }
  // Reichweite wie in der einmaligen Messung aus T073 (Muschelradius 0,7 +
  // Perlenradius + Rasterzuschlag 0,6), damit die Werte vergleichbar bleiben.
  const reichweite = 0.7 + r + 0.6;
  return (kammer.muscheln ?? []).map((m) => {
    let best = Infinity;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++)
        for (let k = 0; k < nz; k++) {
          const d = dist[idx(i, j, k)]!;
          if (d < 0 || d >= best) continue;
          const p = v3(min.x + r + i * s, min.y + r + j * s, min.z + r + k * s);
          if (laenge(minus(p, m.pos)) <= reichweite) best = d;
        }
    return best;
  });
}

export function schwierigkeit(kammer: Kammer): Schwierigkeit {
  const muscheln = kammer.muscheln ?? [];
  const paare = muscheln.length / 2;
  const e = erreichbarkeit(kammer);
  const offen = new Set(e.offeneTore);
  // Enge Spalte: Liegt ein Weg auf dem groben Raster nicht vor, fein rechnen (Befund M1).
  let w = wege(kammer, offen, RASTER_GROB);
  if (w.some((x) => !Number.isFinite(x))) w = wege(kammer, offen, RASTER_FEIN);
  const mittlererWeg = w.length > 0 ? w.reduce((a, b) => a + b, 0) / w.length : 0;
  const hoehen = muscheln.map((m) => m.pos.y);
  const hoehenspanne = hoehen.length > 0 ? Math.max(...hoehen) - Math.min(...hoehen) : 0;
  // Elementarten: Strömung (Wirbel als ihre Spielart, [[Kammergestaltung]]),
  // Tor, Strömungsröhre als eigenes Element (Elementkatalog K2, T103); seit
  // T123 auch Wechselschalter (K5), Glasglocke (K4) und Dunkelzone (K7).
  const roehren = kammer.roehren ?? [];
  const roehrenstroeme = new Set(roehren.map((r) => r.stroemung));
  const freieStroemung =
    (kammer.stroemungen ?? []).some((s) => !roehrenstroeme.has(s)) ||
    (kammer.wirbel ?? []).length > 0;
  const schalter = kammer.schalter ?? [];
  const arten =
    (freieStroemung ? 1 : 0) +
    ((kammer.tore ?? []).length > 0 ? 1 : 0) +
    (roehren.length > 0 ? 1 : 0) +
    (schalter.some((s) => s.wechselt) ? 1 : 0) +
    (muscheln.some((m) => m.glocke) ? 1 : 0) +
    (kammer.dunkelzone ? 1 : 0) +
    // Seit T146: Lichtstrahl (K6), sobald ein Lichtauge etwas öffnet, und
    // Leuchtstein (K8), sobald es Sockel gibt.
    ((kammer.augen ?? []).length > 0 ? 1 : 0) +
    ((kammer.sockel ?? []).length > 0 ? 1 : 0);
  // Nötige Schaltschritte: Tore, ohne deren Öffner Muscheln unerreichbar
  // blieben (Befund N2, Phase 6). Ein Tor, das sich öffnen lässt, aber nicht
  // gebraucht wird, zählt nicht. Ein Wechselschalter zählt für jedes seiner
  // Tore. Öffner sind Schalter, Lichtaugen und Torsockel (T146).
  const sockel = kammer.sockel ?? [];
  const noetig = e.offeneTore.filter(
    (t) =>
      erreichbarkeit({
        ...kammer,
        schalter: schalter.filter((s) => !toreVon(s).includes(t)),
        augen: (kammer.augen ?? []).filter((a) => a.tor !== t),
        sockel: sockel.filter((s) => s.tor !== t),
      }).muscheln.length > e.muscheln.length,
  ).length;
  // Dazu jeder Lichtsockel, ohne den Muscheln unerreichbar blieben: Einen
  // Stein dort einzusetzen ist ein eigener Schritt vor dem Tor, das sein
  // Strahl öffnet. Das Aufklappen von Spiegelmuscheln zählt nicht eigens.
  const lichtsockel = sockel.filter(
    (s) =>
      s.richtung !== undefined &&
      erreichbarkeit({ ...kammer, sockel: sockel.filter((x) => x !== s) }).muscheln
        .length > e.muscheln.length,
  ).length;
  const elemente = arten + noetig + lichtsockel;
  const wert = 2 * paare + mittlererWeg / 10 + hoehenspanne / 5 + 2 * elemente;
  return { paare, mittlererWeg, hoehenspanne, elemente, wert };
}

/**
 * Hinweise, wo eine Kammerfolge den Zielkorridor der Kammergestaltung
 * verlässt: Anstieg höchstens 30 %, beim Meisterstück 60 %; in einem vollen
 * Kapitel mit sechs Kammern liegt die Atempause (Stelle 4) unter der vorigen
 * Kammer; die erste Kammer eines Kapitels liegt unter dem Meisterstück des
 * vorigen (Befund N3, Phase 6).
 */
export function korridor(
  folge: readonly { name: string; kapitel: number; wert: number }[],
  /**
   * Kapitel im Aufbau (T113): Anstiege darin werden nicht geprüft, und eine
   * Kammer nach einem solchen Kapitel muss nicht unter dessen letzter liegen,
   * weil das Meisterstück noch fehlt.
   */
  imAufbau: ReadonlySet<number> = new Set(),
): string[] {
  const hinweise: string[] = [];
  folge.forEach((k, i) => {
    if (!Number.isFinite(k.wert)) {
      hinweise.push(`${k.name}: Schwierigkeit nicht berechenbar`);
      return;
    }
    const vorher = folge[i - 1];
    if (!vorher || !Number.isFinite(vorher.wert)) return;
    if (vorher.kapitel !== k.kapitel) {
      if (imAufbau.has(vorher.kapitel)) return;
      if (k.wert >= vorher.wert)
        hinweise.push(
          `${k.name}: erste Kammer des Kapitels nicht unter dem vorigen Meisterstück`,
        );
      return;
    }
    if (imAufbau.has(k.kapitel)) return;
    const imKapitel = folge.filter((f) => f.kapitel === k.kapitel);
    const stelle = imKapitel.indexOf(k) + 1;
    if (imKapitel.length === 6 && stelle === 4) {
      if (k.wert >= vorher.wert)
        hinweise.push(`${k.name}: Atempause nicht unter der vorigen Kammer`);
      return;
    }
    if (vorher.wert <= 0) return;
    const letzte = folge[i + 1]?.kapitel !== k.kapitel;
    const grenze = letzte ? 1.6 : 1.3;
    if (k.wert > vorher.wert * grenze) {
      const anstieg = Math.round((k.wert / vorher.wert - 1) * 100);
      hinweise.push(
        `${k.name}: +${anstieg} % gegenüber der vorigen Kammer, erlaubt ${Math.round((grenze - 1) * 100)} %${letzte ? " (Meisterstück)" : ""}`,
      );
    }
  });
  return hinweise;
}
