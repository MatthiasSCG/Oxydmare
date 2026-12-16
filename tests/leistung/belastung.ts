// Belastungskammer für Technikmessungen (T075): etwa doppelt so viel Inhalt,
// wie eine große Kammer der Vollversion voraussichtlich braucht.
import { v3 } from "../../src/physik/vektor";
import type { Kammer } from "../../src/welt/testkammer";

export function belastungskammer(): Kammer {
  const hindernisse = [];
  // 300 Säulen und Blöcke in einem Raster, mit freien Gassen dazwischen.
  for (let i = 0; i < 20; i++) {
    for (let j = 0; j < 15; j++) {
      const x = -38 + i * 4;
      const z = -28 + j * 4;
      const hoch = (i + j) % 3 === 0;
      hindernisse.push({
        min: v3(x, 0, z),
        max: v3(x + 1.2, hoch ? 16 : 2 + (i % 4), z + 1.2),
      });
    }
  }
  const muscheln = Array.from({ length: 24 }, (_, i) => ({
    pos: v3(-36 + (i % 8) * 9, 3 + Math.floor(i / 8) * 4, -26 + (i % 5) * 12),
    normale: v3(0, 1, 0),
  }));
  return {
    name: "Belastung",
    raum: { min: v3(-40, 0, -30), max: v3(40, 16, 30) },
    start: v3(-39, 8, 29),
    hindernisse,
    muscheln,
    stroemungen: Array.from({ length: 10 }, (_, i) => ({
      bereich: { min: v3(-40 + i * 8, 0, -30), max: v3(-34 + i * 8, 16, 30) },
      richtung: v3(i % 2 ? 1 : -1, 0, 1),
      staerke: 3,
    })),
    tore: Array.from({ length: 4 }, (_, i) => ({
      bereich: { min: v3(-30 + i * 16, 0, 20), max: v3(-28 + i * 16, 4, 20.6) },
    })),
    schalter: Array.from({ length: 4 }, (_, i) => ({
      pos: v3(-31 + i * 16, 0.3, 25),
      normale: v3(0, 1, 0),
      tor: i,
    })),
  };
}

/**
 * Realistisch große Kammer der Vollversion (Befund M3, Phase 5): Raum 40 × 14
 * × 40, Trennwand mit zwei Toren, 40 Hindernisse, 12 Paare, 3 Strömungen.
 */
export function grosseKammer(): Kammer {
  const hindernisse = [
    // Trennwand bei z = 0 mit zwei Türöffnungen, die Tore verschließen
    { min: v3(-20, 0, -0.3), max: v3(-9, 14, 0.3) },
    { min: v3(-6, 0, -0.3), max: v3(6, 14, 0.3) },
    { min: v3(9, 0, -0.3), max: v3(20, 14, 0.3) },
    { min: v3(-9, 4, -0.3), max: v3(-6, 14, 0.3) },
    { min: v3(6, 4, -0.3), max: v3(9, 14, 0.3) },
  ];
  for (let i = 0; i < 35; i++) {
    const x = -17 + (i % 7) * 5.5;
    const z = (i < 21 ? 3 : -17) + Math.floor((i % 21) / 7) * 5;
    hindernisse.push({ min: v3(x, 0, z), max: v3(x + 1.5, 2 + (i % 5) * 2, z + 1.5) });
  }
  const muscheln = Array.from({ length: 24 }, (_, i) => ({
    pos: v3(
      -18 + (i % 6) * 7.2,
      0.3 + Math.floor(i / 12) * 6,
      (i % 12 < 6 ? 16 : -16) + (i % 3) - 1,
    ),
    normale: v3(0, 1, 0),
  }));
  return {
    name: "Große Kammer",
    raum: { min: v3(-20, 0, -20), max: v3(20, 14, 20) },
    start: v3(0, 3, 18),
    hindernisse,
    muscheln,
    stroemungen: [
      {
        bereich: { min: v3(-20, 0, 1), max: v3(20, 14, 3) },
        richtung: v3(1, 0, 0),
        staerke: 3,
      },
      {
        bereich: { min: v3(-20, 0, -8), max: v3(-10, 14, -1) },
        richtung: v3(0, 1, 0),
        staerke: 3,
      },
      {
        bereich: { min: v3(10, 0, -20), max: v3(20, 14, -10) },
        richtung: v3(0, 0, 1),
        staerke: 4,
      },
    ],
    tore: [
      { bereich: { min: v3(-9, 0, -0.3), max: v3(-6, 4, 0.3) } },
      { bereich: { min: v3(6, 0, -0.3), max: v3(9, 4, 0.3) } },
    ],
    schalter: [
      { pos: v3(-15, 0.3, 10), normale: v3(0, 1, 0), tor: 0 },
      { pos: v3(15, 0.3, 10), normale: v3(0, 1, 0), tor: 1 },
    ],
  };
}
