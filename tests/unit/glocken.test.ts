// Glasglocke: Spielregel, Grenzgeschwindigkeit und Kammerformat (F06-S07, T121).
import { describe, expect, it } from "vitest";
import { DEFINITIONEN } from "../../src/einstellungen";
import { PHYSIK_SCHRITT } from "../../src/physik/takt";
import { GLOCKE_GRENZE, Glocken, HEILDAUER } from "../../src/regeln/glocken";
import { erreichbarkeit } from "../../src/welt/erreichbarkeit";
import { leseKammer } from "../../src/welt/kammerformat";
import {
  alsWelt,
  GLOCKE_RADIUS,
  MUSCHEL_RADIUS,
  PERLE_RADIUS,
} from "../../src/welt/testkammer";
import { BERUEHRUNG } from "../../src/physik/kollision";

type Roh = Record<string, unknown>;

/** Kammer mit zwei Muscheln, die erste unter einer Glocke. */
function kammer(erste: Roh = { auf: [0, 0, 0], glocke: true }, extra: Roh = {}) {
  return leseKammer(
    {
      name: "Glocke",
      raum: [-8, 0, -8, 8, 6, 8],
      start: [0, 2, 6],
      hindernisse: [],
      muscheln: [erste, { auf: [4, 0, -4] }],
      ...extra,
    },
    "kammern/9-04-glocke.json",
  );
}

describe("Spielregel der Glasglocke (F06-S07/AK2, AK3)", () => {
  it("hebt sich bei sanfter Berührung und bleibt bis zum Neubeginn gehoben", () => {
    const g = new Glocken(new Set([0]));
    expect(g.zustand(0, 0)).toBe("zu");
    expect(g.beruehre(0, GLOCKE_GRENZE * 0.9, 1)).toBe("gehoben");
    expect(g.zustand(0, 100)).toBe("gehoben");
    expect(g.geschlossen(0)).toBe(false);
    // Eine weitere Berührung, auch schnell, ändert nichts mehr.
    expect(g.beruehre(0, 50, 2)).toBe("keine");
    g.zuruecksetzen();
    expect(g.zustand(0, 3)).toBe("zu");
    expect(g.geschlossen(0)).toBe(true);
  });

  it("springt bei zu schneller Berührung, bleibt HEILDAUER gesperrt und heilt dann", () => {
    const g = new Glocken(new Set([0]));
    expect(g.beruehre(0, GLOCKE_GRENZE * 1.1, 10)).toBe("gesprungen");
    expect(g.zustand(0, 10 + HEILDAUER / 2)).toBe("gesprungen");
    expect(g.heilung(0, 10 + HEILDAUER / 2)).toBeCloseTo(0.5);
    // Während des Sprungs hebt auch eine sanfte Berührung nicht.
    expect(g.beruehre(0, 0.1, 10 + HEILDAUER / 2)).toBe("keine");
    expect(g.zustand(0, 10 + HEILDAUER)).toBe("zu");
    expect(g.beruehre(0, 0.1, 10 + HEILDAUER + 0.01)).toBe("gehoben");
  });

  it("Muscheln ohne Glocke sind nicht betroffen", () => {
    const g = new Glocken(new Set([0]));
    expect(g.beruehre(1, 0.1, 0)).toBe("keine");
    expect(g.geschlossen(1)).toBe(false);
  });
});

describe("Grenzgeschwindigkeit bei jeder Reglerstellung (F06-S07/AK4)", () => {
  it("kleinste Eingaben bleiben auch bei den stärksten Reglern deutlich unter der Grenze", () => {
    // Tastatur: ein Physikschritt Schub bei höchster Beschleunigung, die
    // kleinste Wirkung überhaupt. Ein Tastendruck dauert aber mindestens ein
    // Bild (Befund N4, Phase 8): bei 60 Bildern je Sekunde und Standardschub
    // bleibt auch das deutlich unter der Grenze.
    const taste =
      Math.max(DEFINITIONEN.beschleunigung.max, DEFINITIONEN.steigBeschleunigung.max) *
      PHYSIK_SCHRITT;
    expect(taste).toBeLessThan(GLOCKE_GRENZE / 4);
    expect(DEFINITIONEN.beschleunigung.standard / 60).toBeLessThan(GLOCKE_GRENZE / 4);
    // Maus und Trackball: ein Bildpunkt bei höchster Empfindlichkeit.
    expect(DEFINITIONEN.empfindlichkeit.max).toBeLessThan(GLOCKE_GRENZE / 4);
    // Die kleinste Höchstgeschwindigkeit liegt über der Grenze: Eine sanfte
    // Annäherung wird nie durch die Obergrenze erzwungen, sie bleibt eine Wahl.
    expect(DEFINITIONEN.hoechstgeschwindigkeit.min).toBeGreaterThan(GLOCKE_GRENZE);
  });
});

describe("Glasglocke im Kammerformat und in der Lösbarkeit (F06-S07/AK1, AK5)", () => {
  it("die Glocke verdeckt die Muschel; gehoben ist es wieder die Muschel", () => {
    const k = kammer();
    expect(k.muscheln![0]!.glocke).toBe(true);
    expect(k.muscheln![1]!.glocke).toBeUndefined();
    expect(alsWelt(k).kugeln![0]!.radius).toBe(GLOCKE_RADIUS);
    expect(alsWelt(k, new Set(), new Set([0])).kugeln![0]!.radius).toBe(MUSCHEL_RADIUS);
    // An der Glocke bleibt die Perle weiter weg, als eine Muschelberührung braucht.
    expect(PERLE_RADIUS + GLOCKE_RADIUS).toBeGreaterThan(
      PERLE_RADIUS + MUSCHEL_RADIUS + BERUEHRUNG,
    );
  });

  it("die Muschel gilt als erreichbar, wenn die Glocke es ist", () => {
    expect(erreichbarkeit(kammer()).muscheln).toEqual([]);
  });

  it("weist Glocken an falscher Stelle mit Feld ab (Lernlog L013)", () => {
    expect(() => kammer({ unter: [0, 6, 0], glocke: true })).toThrow(
      /muscheln\[0\]: eine Glocke steht nur über einer Muschel „auf“/,
    );
    expect(() => kammer({ auf: [0, 0, 0], glocke: "ja" })).toThrow(/true oder false/);
    // Ragt in ein Hindernis neben sich; das Hindernis, auf dem sie steht, ist erlaubt.
    expect(() =>
      kammer({ auf: [0, 1, 0], glocke: true }, { hindernisse: [[-2, 0, -2, 2, 1, 2]] }),
    ).not.toThrow();
    expect(() =>
      kammer({ auf: [0, 0, 0], glocke: true }, { hindernisse: [[0.8, 0, -2, 2, 3, 2]] }),
    ).toThrow(/muscheln\[0\]\.glocke ragt in hindernisse\[0\]/);
    expect(() => kammer({ auf: [7.5, 0, 0], glocke: true })).toThrow(/ragt aus dem Raum/);
    // Umschließt einen Schalter.
    expect(() =>
      kammer(
        { auf: [0, 0, 0], glocke: true },
        {
          tore: [{ bereich: [-8, 0, 3, 8, 6, 3.4] }],
          schalter: [{ auf: [1.2, 0, 0], tor: 0 }],
        },
      ),
    ).toThrow(/umschließt oder berührt schalter\[0\]/);
    // Steht in einer Strömung oder einem Wirbel.
    expect(() =>
      kammer(
        { auf: [0, 0, 0], glocke: true },
        {
          stroemungen: [
            { bereich: [-1, 0, -1, 1, 3, 1], richtung: [1, 0, 0], staerke: 1 },
          ],
        },
      ),
    ).toThrow(/steht in stroemungen\[0\]/);
    expect(() =>
      kammer(
        { auf: [0, 0, 0], glocke: true },
        { wirbel: [{ mitte: [-3, 3, 0], achse: [0, 1, 0], radius: 2.5, staerke: 2 }] },
      ),
    ).toThrow(/steht in wirbel\[0\]/);
  });

  it("Glocke an Tor oder Röhre wird abgewiesen (Befund N14, Phase 8)", () => {
    expect(() =>
      kammer(
        { auf: [0, 0, 0], glocke: true },
        {
          tore: [{ bereich: [1, 0, -1, 1.4, 3, 1] }],
          schalter: [{ auf: [-5, 0, 5], tor: 0 }],
        },
      ),
    ).toThrow(/muscheln\[0\] berührt tore\[0\]/);
    expect(() =>
      kammer(
        { auf: [0, 0, 0], glocke: true },
        { roehren: [{ von: [-6, 2.5, 1.5], nach: [6, 2.5, 1.5] }] },
      ),
    ).toThrow(/muscheln\[0\] berührt roehren\[0\]/);
  });
});
