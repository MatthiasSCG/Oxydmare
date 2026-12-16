// Belegkammern der Prüfung Phase 8 (T131): Das Kammerformat weist sie ab.
import { describe, expect, it } from "vitest";
import { leseKammer, WECHSEL_TORABSTAND } from "../../src/welt/kammerformat";

type Roh = Record<string, unknown>;

/** Wand bei z = 0 mit einem Tor bei x −1 bis 1; zwei Paare beiderseits. */
function torkammer(schalter: Roh[], extra: Roh = {}) {
  return leseKammer(
    {
      name: "Beleg",
      raum: [-8, 0, -8, 8, 6, 8],
      start: [0, 2, 6],
      hindernisse: [
        [-8, 0, -0.3, -1, 6, 0.3],
        [1, 0, -0.3, 8, 6, 0.3],
        [-1, 3, -0.3, 1, 6, 0.3],
      ],
      tore: [{ bereich: [-1, 0, -0.3, 1, 3, 0.3] }],
      schalter,
      muscheln: [
        { auf: [-5, 0, 4] },
        { auf: [5, 0, 4] },
        { auf: [-5, 0, -4] },
        { auf: [5, 0, -4] },
      ],
      ...extra,
    },
    "kammern/9-08-beleg.json",
  );
}

describe("Befunde der Prüfung Phase 8 im Kammerformat (T131)", () => {
  it("H1: ein Wechselschalter dicht vor seinem Tor wird abgewiesen", () => {
    // Gegenbeispiel zu ANNAHME-WECHSEL-TOR (src/welt/erreichbarkeit.ts).
    // Beleg des Prüfers: Aus dem Tor heraus berührbar, das Tor schlösse erst
    // nach dem Verlassen, auch nach Norden; der Süden wäre ausgesperrt.
    expect(() => torkammer([{ auf: [0, 0, 1], wechselt: [0] }])).toThrow(
      /schalter\[0\]: Wechselschalter zu nah an tore\[0\]/,
    );
    // Mit dem Mindestabstand angenommen; ein gewöhnlicher Schalter darf näher stehen.
    const z = 0.3 + WECHSEL_TORABSTAND + 0.05;
    expect(() => torkammer([{ auf: [0, 0, z], wechselt: [0] }])).not.toThrow();
    expect(() => torkammer([{ auf: [0, 0, 1], tor: 0 }])).not.toThrow();
  });

  it("M1: eine Glocke auf einem dünnen Boden wird abgewiesen", () => {
    const roh = (dicke: number) => ({
      hindernisse: [
        [-8, 0, -0.3, -1, 6, 0.3],
        [1, 0, -0.3, 8, 6, 0.3],
        [-1, 3, -0.3, 1, 6, 0.3],
        [2, 3.3 - dicke, 2, 6, 3.3, 6],
      ],
      muscheln: [
        { auf: [4, 3.3, 4], glocke: true },
        { auf: [-5, 0, 4] },
        { auf: [-5, 0, -4] },
        { auf: [5, 0, -4] },
      ],
    });
    expect(() => torkammer([{ auf: [-3, 0, 5], tor: 0 }], roh(0.3))).toThrow(
      /muscheln\[0\]: Träger nur 0.30 dick, mindestens 0.8/,
    );
    expect(() => torkammer([{ auf: [-3, 0, 5], tor: 0 }], roh(0.8))).not.toThrow();
  });

  it("M2: ein Schalter halb im Felsen oder an einer zu dünnen Wand wird abgewiesen", () => {
    // Halb in einem Felsquader neben seinem Platz.
    expect(() =>
      torkammer([{ auf: [-3, 0, 5], tor: 0 }], {
        hindernisse: [
          [-8, 0, -0.3, -1, 6, 0.3],
          [1, 0, -0.3, 8, 6, 0.3],
          [-1, 3, -0.3, 1, 6, 0.3],
          [-3, 0, 5.2, -1, 2, 7],
        ],
      }),
    ).toThrow(/schalter\[0\] steckt in hindernisse\[3\]/);
    // An einer 0,2 dicken Wand von der Rückseite auslösbar.
    expect(() =>
      torkammer([{ wand: [3, 1.5, 4], richtung: [-1, 0, 0], tor: 0 }], {
        hindernisse: [
          [-8, 0, -0.3, -1, 6, 0.3],
          [1, 0, -0.3, 8, 6, 0.3],
          [-1, 3, -0.3, 1, 6, 0.3],
          [3, 0, 2, 3.2, 4, 6],
        ],
      }),
    ).toThrow(/schalter\[0\]: Träger nur 0.20 dick, mindestens 0.5/);
  });

  it("N12: Wandmuscheln brauchen eine Wand ab 1,0 Dicke", () => {
    const mitWand = (dicke: number) => ({
      hindernisse: [
        [-8, 0, -0.3, -1, 6, 0.3],
        [1, 0, -0.3, 8, 6, 0.3],
        [-1, 3, -0.3, 1, 6, 0.3],
        [5, 0, 2, 5 + dicke, 4, 6],
      ],
      muscheln: [
        { wand: [5, 2, 4], richtung: [-1, 0, 0] },
        { auf: [-5, 0, 4] },
        { auf: [-5, 0, -4] },
        { auf: [5, 0, -4] },
      ],
    });
    expect(() => torkammer([{ auf: [-3, 0, 5], tor: 0 }], mitWand(0.6))).toThrow(
      /muscheln\[0\]: Träger nur 0.60 dick, mindestens 1/,
    );
    expect(() => torkammer([{ auf: [-3, 0, 5], tor: 0 }], mitWand(1))).not.toThrow();
  });

  it("N1 und N2: Glocke mit Abstand einer Perle zur Strömung; keine Glocke am Schalter", () => {
    // Gegenbeispiel zu ANNAHME-GLOCKE (src/welt/erreichbarkeit.ts).
    const glocke = {
      muscheln: [
        { auf: [4, 0, 4], glocke: true },
        { auf: [-5, 0, 4] },
        { auf: [-5, 0, -4] },
        { auf: [5, 0, -4] },
      ],
    };
    // Strömung 1,2 neben der Glocke (Beleg des Prüfers): die Perle am Glas läge darin.
    expect(() =>
      torkammer([{ auf: [-3, 0, 5], tor: 0 }], {
        ...glocke,
        stroemungen: [{ bereich: [5.2, 0, 2, 8, 6, 6], richtung: [0, 0, 1], staerke: 1 }],
      }),
    ).toThrow(/steht in stroemungen\[0\]/);
    expect(() => torkammer([{ auf: [-3, 0, 5], tor: 0, glocke: true }])).toThrow(
      /„glocke“ gibt es nur bei Muscheln/,
    );
  });
});
