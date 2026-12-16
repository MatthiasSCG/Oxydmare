// Dunkelzone: Kammerformat, Lösbarkeit und Sichtformel (F06-S08, T122).
import { describe, expect, it } from "vitest";
import {
  SICHT_DUNKEL,
  SICHT_KLAR,
  verdunkelung,
  ZONENRAND,
} from "../../src/darstellung/dunkelzone";
import { v3 } from "../../src/physik/vektor";
import { erreichbarkeit } from "../../src/welt/erreichbarkeit";
import { DUNKELZONE_HOECHSTMASS, leseKammer } from "../../src/welt/kammerformat";

type Roh = Record<string, unknown>;

function kammer(extra: Roh = {}, datei = "kammern/4-01-dunkel.json") {
  return leseKammer(
    {
      name: "Dunkel",
      raum: [-8, 0, -8, 8, 6, 8],
      start: [0, 2, 6],
      hindernisse: [[-7, 0, -2, 6, 2.5, -1.5]],
      muscheln: [{ auf: [-4, 0, -5] }, { auf: [4, 0, -5] }],
      dunkelzone: [-8, 0, -8, 0, 6, -0.5],
      ...extra,
    },
    datei,
  );
}

describe("Dunkelzone im Kammerformat (F06-S08/AK3, AK4)", () => {
  it("wird als Quader gelesen und ändert die Lösbarkeit nicht", () => {
    const k = kammer();
    expect(k.dunkelzone).toEqual({ min: v3(-8, 0, -8), max: v3(0, 6, -0.5) });
    const ohne = { ...k, dunkelzone: undefined };
    expect(erreichbarkeit(k)).toEqual(erreichbarkeit(ohne));
  });

  it("weist falsche Dunkelzonen mit Feld ab", () => {
    expect(() => kammer({}, "kammern/3-01-dunkel.json")).toThrow(/erst ab Kapitel 4/);
    expect(() => kammer({ dunkelzone: [-9, 0, -8, 0, 6, -0.5] })).toThrow(/im Raum/);
    expect(() =>
      kammer({ raum: [-12, 0, -12, 12, 6, 12], dunkelzone: [-12, 0, -12, 0, 6, -1] }),
    ).toThrow(new RegExp(`höchstens ${DUNKELZONE_HOECHSTMASS} Einheiten`));
    expect(() => kammer({ dunkelzone: [-4, 0, 2, 4, 6, 8] })).toThrow(
      /Start liegt darin/,
    );
    expect(() =>
      kammer({
        dunkelzone: [
          [-8, 0, -8, 0, 6, -0.5],
          [0, 0, -8, 8, 6, -0.5],
        ],
      }),
    ).toThrow(/höchstens eine je Kammer/);
  });
});

describe("Sichtformel der Dunkelzone (F06-S08/AK1)", () => {
  const zone = { min: v3(-8, 0, -8), max: v3(0, 6, -0.5) };
  const muschel = v3(-4, 0.3, -5);

  it("in der Zone: nah an der Perle klar, weiter weg unsichtbar", () => {
    const nah = v3(muschel.x, muschel.y + SICHT_KLAR * 0.9, muschel.z);
    const weit = v3(muschel.x, muschel.y, muschel.z + SICHT_DUNKEL + 0.1);
    expect(verdunkelung(muschel, zone, nah)).toBe(0);
    expect(verdunkelung(muschel, zone, weit)).toBe(1);
  });

  it("außerhalb der Zone nie verdunkelt, am Rand weicher Übergang", () => {
    const fern = v3(7, 3, 7);
    expect(verdunkelung(v3(4, 0.3, -5), zone, fern)).toBe(0);
    expect(verdunkelung(v3(0.1, 3, -4), zone, fern)).toBeGreaterThan(0);
    expect(verdunkelung(v3(0.1, 3, -4), zone, fern)).toBeLessThan(1);
    expect(verdunkelung(v3(ZONENRAND + 0.01, 3, -4), zone, fern)).toBe(0);
  });
});
