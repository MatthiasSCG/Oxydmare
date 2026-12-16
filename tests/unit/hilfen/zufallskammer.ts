// Zufallskammern mit variablem Rahmen als gemeinsame Testhilfe (T106).
//
// Maßnahme M23 (Lernlog L011): Zufall im Inhalt ersetzt keinen Zufall im
// Rahmen. In Phase 6 hatten alle 40 Zufallskammern dasselbe Raummaß und
// denselben Startpunkt; ein schwerer Fehler bei einem Start nahe Decke und
// Rückwand blieb deshalb unbemerkt (Befund H1). Diese Hilfe variiert
// deshalb auch Raummaße, Raumursprung und damit die Lage des Prüfrasters zu
// den Hindernissen, und wahlweise den Start bis an den Rand.

import { v3, type V3 } from "../../../src/physik/vektor";
import type { Quader } from "../../../src/physik/kollision";
import { baueRoehre } from "../../../src/welt/roehre";
import { PERLE_RADIUS, type Kammer } from "../../../src/welt/testkammer";

/**
 * Wiederholbarer Zufall (lineare Kongruenz), Werte in [0, 1).
 *
 * Die Saat wird verwürfelt und die ersten Werte verworfen: Bei kleinen
 * Saaten (1, 2, 3 …) liefert der Generator sonst als ersten Wert fast immer
 * nahezu null, die erste Zufallsgröße wäre praktisch fest. Gefunden von der
 * Selbstprüfung der Hilfe (T106); der Mangel steckte schon in den
 * Zufallstests aus Phase 6.
 */
export function zufallsquelle(saat: number): () => number {
  const m = 2147483647;
  let s = (Math.floor(saat) * 48271 + 12345) % m;
  if (s <= 0) s += m - 1;
  const naechster = () => ((s = (s * 16807) % m) - 1) / (m - 1);
  for (let i = 0; i < 8; i++) naechster();
  return naechster;
}

export interface Optionen {
  /** Raummaße und Raumursprung zufällig in krummen Werten (Standard: fester Raum). */
  rahmen?: boolean;
  /** Start nahe Decke und Rückwand, mit gerade noch Platz für die Perle. */
  startAmRand?: boolean;
}

/** Der feste Raum der bisherigen Zufallstests. */
const FESTER_RAUM: Quader = { min: v3(-10, 0, -10), max: v3(10, 10, 10) };

/** Zufälliger Raum: Maße und Ursprung bewusst nicht auf einem Vielfachen der Rasterweiten. */
function zufallsraum(z: () => number): Quader {
  const b = 16.13 + z() * 9;
  const h = 8.07 + z() * 4;
  const t = 16.31 + z() * 9;
  const x0 = -b / 2 + (z() - 0.5) * 3.37;
  const y0 = (z() - 0.5) * 2.19;
  const z0 = -t / 2 + (z() - 0.5) * 3.71;
  return { min: v3(x0, y0, z0), max: v3(x0 + b, y0 + h, z0 + t) };
}

/**
 * Zufällige Kammer mit Einbahnweg (Befund M5 der Prüfung Phase 7): Eine
 * Trennwand teilt den Raum in vorn (mit Start) und hinten; eine Röhre durch
 * die Wand trägt nach hinten. Mit `rueckweg` hat die Wand zusätzlich eine
 * offene Tür. Ein Streifen von vier Einheiten beiderseits der Wand bleibt frei
 * von Zufallshindernissen, damit Röhrenausgang und Tür verbunden sind. Damit
 * steht das erwartete Ergebnis fest: ohne Rückweg ist jede erreichbare Muschel
 * vorn aussperrbar, sobald hinten etwas erreichbar ist; mit Rückweg keine.
 * Rahmen wie bei `zufallskammer` mit `rahmen`.
 */
export function einbahnkammer(
  saat: number,
  rueckweg: boolean,
): { kammer: Kammer; trennwand: number } {
  const z = zufallsquelle(saat);
  const raum = zufallsraum(z);
  const { min, max } = raum;
  const X = (t: number) => min.x + t * (max.x - min.x);
  const Y = (t: number) => min.y + t * (max.y - min.y);
  const Z = (t: number) => min.z + t * (max.z - min.z);
  const zahl = (a: number, b: number) => a + z() * (b - a);
  const wand = Z(0.55);
  const rx = X(0.2);
  const ry = min.y + 3;
  const tuer = X(0.7);
  const ro = baueRoehre(v3(rx, ry, wand + 2.9), v3(rx, ry, wand - 2.5));
  const q = (x0: number, y0: number, x1: number, y1: number): Quader => ({
    min: v3(x0, y0, wand),
    max: v3(x1, y1, wand + 0.4),
  });
  const wandteile = [
    q(min.x, min.y, rx - 1.4, max.y),
    q(rx - 1.4, min.y, rx + 1.4, ry - 1.4),
    q(rx - 1.4, ry + 1.4, rx + 1.4, max.y),
    ...(rueckweg
      ? [
          q(rx + 1.4, min.y, tuer - 1, max.y),
          q(tuer - 1, min.y + 3, tuer + 1, max.y),
          q(tuer + 1, min.y, max.x, max.y),
        ]
      : [q(rx + 1.4, min.y, max.x, max.y)]),
  ];
  const start = v3(X(zahl(0.45, 0.55)), min.y + 1.5, Z(0.9));
  const zufall = Array.from({ length: 15 + Math.floor(z() * 15) }, (): Quader => {
    const x = X(zahl(0.05, 0.85));
    const y = Y(zahl(0, 0.7));
    const zz = Z(zahl(0.05, 0.85));
    return {
      min: v3(x, y, zz),
      max: v3(x + zahl(0.2, 3), y + zahl(0.2, 4), zz + zahl(0.2, 3)),
    };
  }).filter(
    (h) =>
      // Freier Streifen beiderseits der Wand und rund um den Start.
      (h.max.z < wand - 4 || h.min.z > wand + 4.4) &&
      !(
        h.min.x < start.x + 1.2 &&
        h.max.x > start.x - 1.2 &&
        h.min.y < start.y + 1.2 &&
        h.max.y > start.y - 1.2 &&
        h.min.z < start.z + 1.2 &&
        h.max.z > start.z - 1.2
      ),
  );
  // Muschelplätze nicht am Start (sonst läge die Perle in einer Muschel).
  const platz = (vorn: boolean) => {
    for (;;) {
      const pos = v3(
        X(zahl(0.05, 0.95)),
        Y(zahl(0.03, 0.9)),
        vorn ? zahl(wand + 1.5, max.z - 1) : zahl(min.z + 1, wand - 1.5),
      );
      if (Math.hypot(pos.x - start.x, pos.y - start.y, pos.z - start.z) > 2.5)
        return { pos, normale: v3(0, 1, 0) };
    }
  };
  return {
    trennwand: wand,
    kammer: {
      name: `Einbahn ${saat} ${rueckweg ? "mit" : "ohne"} Rückweg`,
      raum,
      start,
      hindernisse: [...zufall, ...wandteile, ...ro.waende],
      stroemungen: [ro.stroemung],
      roehren: [ro],
      muscheln: [true, true, true, true, false, false, false, false].map(platz),
    },
  };
}

/**
 * Zufällige Kammer mit Wechselschalter (T127, Lernlog L013). Feste Struktur
 * in zufälligem Rahmen, damit das erwartete Ergebnis feststeht:
 *
 * - Eine Querwand trennt Nord und Süd. Zwei Tore (0 und 1) führen nebeneinander
 *   hindurch. Eine Längswand teilt den Süden in Südwest (Start) und Südost;
 *   Tor 2 verbindet die beiden. Die Muscheln liegen in Südost.
 * - Im Norden kehrt ein Wechselschalter alle drei Tore um. Im Südwesten öffnet
 *   ein gewöhnlicher Schalter Tor 0, mit `aussperrbar` ein zweiter Tor 1.
 *
 * Lösung: Tor 0 öffnen, im Norden umschalten (Tor 0 zu, Tor 1 und 2 offen),
 * durch Tor 1 zurück und durch Tor 2 nach Südost. Mit `aussperrbar` sperrt
 * sich aus, wer zuerst beide gewöhnlichen Schalter berührt: genau zwei
 * Zustände (Lernlog L014). Ohne den zweiten Schalter keine Aussperrung.
 *
 * Zufallshindernisse stehen auf dem Boden und enden mindestens 1,6 unter der
 * Decke; darüber bleibt jeder Raum zusammenhängend. Streifen an den Wänden
 * und die Umgebung von Start, Schaltern und Muscheln bleiben frei.
 */
export function wechselkammer(saat: number, aussperrbar: boolean): Kammer {
  const z = zufallsquelle(saat);
  const raum = zufallsraum(z);
  const { min, max } = raum;
  const X = (t: number) => min.x + t * (max.x - min.x);
  const Z = (t: number) => min.z + t * (max.z - min.z);
  const zahl = (a: number, b: number) => a + z() * (b - a);
  const quer = Z(0.45);
  const laengs = X(0.65);
  const t0 = X(0.2);
  const t1 = X(0.45);
  const t2 = Z(0.75);
  const boden = min.y;
  const q = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => ({
    min: v3(x0, y0, z0),
    max: v3(x1, y1, z1),
  });
  const qz = (x0: number, y0: number, x1: number, y1: number) =>
    q(x0, y0, quer, x1, y1, quer + 0.4);
  const qx = (y0: number, z0: number, y1: number, z1: number) =>
    q(laengs, y0, z0, laengs + 0.4, y1, z1);
  const waende: Quader[] = [
    qz(min.x, boden, t0 - 1, max.y),
    qz(t0 - 1, boden + 3, t0 + 1, max.y),
    qz(t0 + 1, boden, t1 - 1, max.y),
    qz(t1 - 1, boden + 3, t1 + 1, max.y),
    qz(t1 + 1, boden, max.x, max.y),
    qx(boden, quer + 0.4, max.y, t2 - 1),
    qx(boden + 3, t2 - 1, max.y, t2 + 1),
    qx(boden, t2 + 1, max.y, max.z),
  ];
  const tore = [
    { bereich: qz(t0 - 1, boden, t0 + 1, boden + 3) },
    { bereich: qz(t1 - 1, boden, t1 + 1, boden + 3) },
    { bereich: qx(boden, t2 - 1, boden + 3, t2 + 1) },
  ];
  const hoch = v3(0, 1, 0);
  const ort = (x: number, zz: number) => v3(x, boden + 1, zz);
  const start = v3(X(zahl(0.3, 0.4)), boden + 1.5, Z(0.92));
  const schalter = [
    { pos: ort(X(0.08), Z(0.8)), normale: hoch, tor: 0 },
    ...(aussperrbar ? [{ pos: ort(X(0.52), Z(0.88)), normale: hoch, tor: 1 }] : []),
    { pos: ort(X(0.35), Z(0.15)), normale: hoch, tor: 0, wechselt: [0, 1, 2] },
  ];
  const muscheln = [
    { pos: ort(X(0.85), Z(0.6)), normale: hoch },
    { pos: ort(X(0.85), Z(0.92)), normale: hoch },
  ];
  const freiUm = [start, ...schalter.map((s) => s.pos), ...muscheln.map((m) => m.pos)];
  // Viele Kandidaten, weil das Freihalten gut die Hälfte verwirft.
  const zufall = Array.from({ length: 40 + Math.floor(z() * 20) }, (): Quader => {
    const x = X(zahl(0.03, 0.9));
    const zz = Z(zahl(0.03, 0.9));
    return q(
      x,
      boden,
      zz,
      x + zahl(0.3, 3),
      boden + zahl(0.5, max.y - boden - 1.6),
      zz + zahl(0.3, 3),
    );
  }).filter(
    (h) =>
      (h.max.z < quer - 2 || h.min.z > quer + 2.4) &&
      (h.max.z < quer || h.max.x < laengs - 2 || h.min.x > laengs + 2.4) &&
      freiUm.every(
        (p) =>
          h.max.x < p.x - 1.6 ||
          h.min.x > p.x + 1.6 ||
          h.max.z < p.z - 1.6 ||
          h.min.z > p.z + 1.6,
      ),
  );
  return {
    name: `Wechsel ${saat} ${aussperrbar ? "aussperrbar" : "sicher"}`,
    raum,
    start,
    hindernisse: [...zufall, ...waende],
    muscheln,
    tore,
    schalter,
  };
}

/**
 * Zufällige Kammer mit Lichtstrahl, Spiegelmuschel und Leuchtsteinen (T142,
 * Lernlog L013). Feste Struktur in zufälligem Rahmen, damit das erwartete
 * Ergebnis feststeht:
 *
 * - Eine Querwand mit Tor 0 trennt Süd (Start, hohe z) und Nord (Muscheln).
 *   Tor 0 öffnet nur ein Lichtauge im Süden.
 * - Ein Lichtsockel im Südwesten sendet nach +x auf eine anfangs zugeklappte
 *   Spiegelmuschel; aufgeklappt lenkt sie den Strahl nach −z ins Auge.
 * - Sicher: zwei Steine, nur dieser Sockel. Lösung: Stein einsetzen, Spiegel
 *   aufklappen. Keine Aussperrung, alle Steine und Sockel erreichbar.
 * - Aussperrbar: ein Stein und ein zweiter Lichtsockel im Südosten, der in die
 *   Raumwand strahlt. Wer den Stein dort einsetzt, sperrt sich aus: genau zwei
 *   Zustände (Spiegel zu oder auf).
 *
 * Strahl, Wand, Start, Steine, Sockel, Spiegel, Auge und Muscheln halten
 * Abstand zu den Zufallshindernissen; diese stehen auf dem Boden und enden
 * mindestens 1,6 unter der Decke, jeder Raum bleibt zusammenhängend.
 */
export function lichtsteinkammer(saat: number, aussperrbar: boolean): Kammer {
  const z = zufallsquelle(saat);
  const raum = zufallsraum(z);
  const { min, max } = raum;
  const X = (t: number) => min.x + t * (max.x - min.x);
  const Z = (t: number) => min.z + t * (max.z - min.z);
  const zahl = (a: number, b: number) => a + z() * (b - a);
  const boden = min.y;
  const yb = boden + 1.2;
  const quer = Z(0.5);
  const tx = X(0.3);
  const q = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => ({
    min: v3(x0, y0, z0),
    max: v3(x1, y1, z1),
  });
  const waende: Quader[] = [
    q(min.x, boden, quer, tx - 1, max.y, quer + 0.4),
    q(tx - 1, boden + 3, quer, tx + 1, max.y, quer + 0.4),
    q(tx + 1, boden, quer, max.x, max.y, quer + 0.4),
  ];
  const s = Math.SQRT1_2;
  const lichtsockel = { pos: v3(X(0.1), yb, Z(0.75)), richtung: v3(1, 0, 0) };
  const spiegel = { pos: v3(X(0.7), yb, Z(0.75)), normale: v3(-s, 0, -s), offen: false };
  const auge = { pos: v3(X(0.7), yb, Z(0.6)), tor: 0 };
  const falle = { pos: v3(X(0.9), yb, Z(0.92)), richtung: v3(1, 0, 0) };
  const steine = [
    v3(X(0.4), boden + 1, Z(0.95)),
    ...(aussperrbar ? [] : [v3(X(0.2), boden + 1, Z(0.92))]),
  ];
  const start = v3(X(zahl(0.52, 0.58)), boden + 1.5, Z(0.88));
  const hoch = v3(0, 1, 0);
  const muscheln = [
    { pos: v3(X(0.25), boden + 1, Z(0.15)), normale: hoch },
    { pos: v3(X(0.75), boden + 1, Z(0.25)), normale: hoch },
  ];
  const freiUm = [
    start,
    ...steine,
    lichtsockel.pos,
    falle.pos,
    spiegel.pos,
    auge.pos,
    ...muscheln.map((m) => m.pos),
  ];
  // Strahlgänge in der Draufsicht, mit einer Einheit Rand.
  const gaenge: Quader[] = [
    q(X(0.1) - 1, boden, Z(0.75) - 1, X(0.7) + 1, max.y, Z(0.75) + 1),
    q(X(0.7) - 1, boden, Z(0.6) - 1, X(0.7) + 1, max.y, Z(0.75) + 1),
    q(X(0.9) - 1, boden, Z(0.92) - 1, max.x, max.y, Z(0.92) + 1),
  ];
  // Viele Kandidaten: Strahlgänge und Freiräume verwerfen gut drei Viertel
  // (Selbstprüfung im Test, T142).
  const zufall = Array.from({ length: 90 + Math.floor(z() * 30) }, (): Quader => {
    const x = X(zahl(0.03, 0.9));
    const zz = Z(zahl(0.03, 0.9));
    return q(
      x,
      boden,
      zz,
      x + zahl(0.3, 3),
      boden + zahl(0.5, max.y - boden - 1.6),
      zz + zahl(0.3, 3),
    );
  }).filter(
    (h) =>
      (h.max.z < quer - 2 || h.min.z > quer + 2.4) &&
      gaenge.every(
        (g) =>
          h.max.x < g.min.x ||
          h.min.x > g.max.x ||
          h.max.z < g.min.z ||
          h.min.z > g.max.z,
      ) &&
      freiUm.every(
        (p) =>
          h.max.x < p.x - 1.6 ||
          h.min.x > p.x + 1.6 ||
          h.max.z < p.z - 1.6 ||
          h.min.z > p.z + 1.6,
      ),
  );
  return {
    name: `Lichtstein ${saat} ${aussperrbar ? "aussperrbar" : "sicher"}`,
    raum,
    start,
    hindernisse: [...zufall, ...waende],
    muscheln,
    tore: [{ bereich: q(tx - 1, boden, quer, tx + 1, boden + 3, quer + 0.4) }],
    schalter: [],
    spiegel: [spiegel],
    augen: [auge],
    steine,
    sockel: aussperrbar ? [lichtsockel, falle] : [lichtsockel],
  };
}

/**
 * Zufällige Kammer mit Hindernissen, einer Trennwand mit Tür und Tor, einem
 * Schalter und acht Muscheln. Alle Lagen sind relativ zum Raum angegeben,
 * damit der Inhalt bei jedem Rahmen gleich aufgebaut ist.
 */
export function zufallskammer(saat: number, optionen: Optionen = {}): Kammer {
  const z = zufallsquelle(saat);
  const raum = optionen.rahmen ? zufallsraum(z) : FESTER_RAUM;
  const { min, max } = raum;
  const groesse = v3(max.x - min.x, max.y - min.y, max.z - min.z);
  const X = (t: number) => min.x + t * groesse.x;
  const Y = (t: number) => min.y + t * groesse.y;
  const Z = (t: number) => min.z + t * groesse.z;
  const zahl = (a: number, b: number) => a + z() * (b - a);

  const quader = (): Quader => {
    const x = X(zahl(0.05, 0.85));
    const y = Y(zahl(0, 0.7));
    const zz = Z(zahl(0.05, 0.85));
    return {
      min: v3(x, y, zz),
      max: v3(x + zahl(0.2, 3), y + zahl(0.2, 4), zz + zahl(0.2, 3)),
    };
  };
  const hindernisse = Array.from({ length: 20 + Math.floor(z() * 20) }, quader);

  // Trennwand quer zur Tiefe mit einer Tür von zwei Einheiten Breite und drei
  // Einheiten Höhe; ein Tor verschließt die Tür.
  const wand = Z(0.6);
  const tuer = X(0.5);
  const unten = min.y;
  hindernisse.push(
    { min: v3(min.x, unten, wand), max: v3(tuer - 1, max.y, wand + 0.4) },
    { min: v3(tuer + 1, unten, wand), max: v3(max.x, max.y, wand + 0.4) },
    { min: v3(tuer - 1, unten + 3, wand), max: v3(tuer + 1, max.y, wand + 0.4) },
  );

  const start: V3 = optionen.startAmRand
    ? v3(
        X(zahl(0.4, 0.6)),
        max.y - PERLE_RADIUS - 0.05 - z() * 0.2,
        max.z - PERLE_RADIUS - 0.05 - z() * 0.2,
      )
    : v3(X(zahl(0.45, 0.55)), min.y + 1.5, Z(0.9));

  const platz = () => ({
    pos: v3(X(zahl(0.05, 0.95)), Y(zahl(0.03, 0.9)), Z(zahl(0.05, 0.95))),
    normale: v3(0, 1, 0),
  });
  const muscheln = Array.from({ length: 8 }, platz);
  const schalter = [{ ...platz(), tor: 0 }];

  // Rund um den Start frei, damit die Perle nicht eingemauert beginnt.
  const frei = (q: Quader) =>
    !(
      q.min.x < start.x + 1.2 &&
      q.max.x > start.x - 1.2 &&
      q.min.y < start.y + 1.2 &&
      q.max.y > start.y - 1.2 &&
      q.min.z < start.z + 1.2 &&
      q.max.z > start.z - 1.2
    );

  return {
    name: `Zufall ${saat}${optionen.rahmen ? " mit Rahmen" : ""}${optionen.startAmRand ? " am Rand" : ""}`,
    raum,
    start,
    hindernisse: hindernisse.filter(frei),
    muscheln,
    tore: [
      {
        bereich: {
          min: v3(tuer - 1, unten, wand),
          max: v3(tuer + 1, unten + 3, wand + 0.4),
        },
      },
    ],
    schalter,
  };
}
