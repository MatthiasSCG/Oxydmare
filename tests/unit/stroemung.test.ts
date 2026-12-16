import { describe, expect, it } from "vitest";
import { standardwerte } from "../../src/einstellungen";
import { bewege, type Welt } from "../../src/physik/kollision";
import { beschleunige, neuePerle, ohneAntrieb } from "../../src/physik/perle";
import {
  RANDZONE,
  stroemungAn,
  tiefe,
  unueberwindbarAb,
  type Stroemung,
} from "../../src/physik/stroemung";
import { Takt } from "../../src/physik/takt";
import { abstand, v3 } from "../../src/physik/vektor";
import { leseKammer } from "../../src/welt/kammerformat";

const bereich = { min: v3(-10, 0, -2), max: v3(10, 4, 2) };
const strom: Stroemung = { bereich, richtung: v3(1, 0, 0), staerke: 6 };
const welt: Welt = {
  raum: { min: v3(-12, 0, -12), max: v3(12, 10, 12) },
  hindernisse: [],
};
const R = 0.5;

function fahre(
  fps: number,
  sekunden: number,
  start = v3(-8, 2, 0),
  schub = v3(),
  s = strom,
) {
  const z = neuePerle(start);
  const takt = new Takt();
  const w = standardwerte();
  for (let i = 0; i < Math.round(sekunden * fps); i++) {
    takt.vorruecken(1 / fps, (h) => {
      beschleunige(z, { schub, stoss: v3() }, w, h, stroemungAn(z.pos, [s]));
      bewege(z, R, welt, w, h);
    });
  }
  return z;
}

describe("Strömungen (F06-S01)", () => {
  it("AK1: treibt die Perle ohne Eingabe in Strömungsrichtung", () => {
    const z = fahre(60, 1);
    expect(z.pos.x).toBeGreaterThan(-8 + 1);
    expect(Math.abs(z.pos.y - 2)).toBeLessThan(1e-9);
  });

  it("AK3: Wirkung setzt am Rand weich ein", () => {
    expect(tiefe(bereich, v3(-11, 2, 0))).toBe(0);
    expect(tiefe(bereich, v3(-10 + RANDZONE / 2, 2, 0))).toBeCloseTo(0.5, 9);
    expect(tiefe(bereich, v3(0, 2, 0))).toBe(1);
    // Außerhalb keine Wirkung
    expect(stroemungAn(v3(0, 6, 0), [strom])).toEqual(v3());
  });

  it("AK4: eine starke Strömung ist gegen die Tastatur nicht zu überwinden", () => {
    const stark = { ...strom, staerke: standardwerte().beschleunigung * 2 };
    const z = fahre(60, 2, v3(0, 2, 0), v3(-1, 0, 0), stark);
    expect(z.pos.x).toBeGreaterThan(0);
  });

  /** Fährt mit Trackballstößen der Größe `stoss` je Physikschritt gegen den Strom. */
  function gegenStoss(staerke: number, stoss: number) {
    const s = { ...strom, staerke };
    const z = neuePerle(v3(0, 2, 0));
    const w = standardwerte();
    for (let i = 0; i < 240; i++) {
      beschleunige(
        z,
        { schub: v3(-1, 0, 0), stoss: v3(-stoss, 0, 0) },
        w,
        1 / 120,
        stroemungAn(z.pos, [s]),
      );
      bewege(z, R, welt, w, 1 / 120);
    }
    return z.pos.x;
  }

  it("AK4: ab der Grenzstärke hilft auch beliebig schnelles Rollen am Trackball nicht (Befund M1, Phase 4)", () => {
    const grenze = unueberwindbarAb(standardwerte());
    // Riesige Stöße in jedem Physikschritt: kein Weg gegen den Strom.
    expect(gegenStoss(grenze * 1.05, 1000)).toBeGreaterThanOrEqual(0);
    // Gegenprobe: unterhalb der Grenze kommt der Trackball gegen den Strom an,
    // die Tastatur allein aber nicht.
    expect(gegenStoss(grenze * 0.8, 1000)).toBeLessThan(-2);
    expect(gegenStoss(grenze * 0.8, 0)).toBeGreaterThan(0);
  });

  it("Abdrift folgt exakt u·(1 − e^(−k·t)) mit u = Stärke / Widerstand", () => {
    const w = standardwerte();
    // Nach 3 s im Strom: v = u·(1 − e^(−k·t)), analytisch wie vor der Änderung.
    const z = fahre(60, 3, v3(-9, 2, 0));
    const u = strom.staerke / w.widerstand;
    expect(z.vel.x).toBeCloseTo(u * (1 - Math.exp(-w.widerstand * 3)), 2);
  });

  it("AK5: gleiches Verhalten bei 30, 60 und 144 Bildern pro Sekunde", () => {
    const p = [30, 60, 144].map((fps) => fahre(fps, 2).pos);
    expect(abstand(p[0]!, p[2]!)).toBeLessThan(0.05);
    expect(abstand(p[1]!, p[2]!)).toBeLessThan(0.05);
  });

  it("drückt eine Strömung gegen die Wand, bleibt die Perle in der Kammer", () => {
    const wandstrom = {
      ...strom,
      bereich: { min: v3(-12, 0, -12), max: v3(12, 10, 12) },
      staerke: 40,
    };
    const z = fahre(60, 3, v3(0, 2, 0), v3(), wandstrom);
    expect(z.pos.x).toBeLessThanOrEqual(12 - R + 1e-9);
    // Ohne Strömung käme sie zur Ruhe; mit Strömung liegt sie an der Wand an.
    expect(z.pos.x).toBeGreaterThan(11);
  });

  it("die Ruheschwelle bremst eine sanfte Strömung nicht aus", () => {
    const sanft = { ...strom, staerke: 0.05 };
    const z = neuePerle(v3(0, 2, 0));
    const w = standardwerte();
    for (let i = 0; i < 240; i++) {
      beschleunige(z, ohneAntrieb(), w, 1 / 120, stroemungAn(z.pos, [sanft]));
      bewege(z, R, welt, w, 1 / 120);
    }
    expect(z.pos.x).toBeGreaterThan(0);
  });

  it("AK4: Richtung und Stärke stehen im Kammerformat", () => {
    const k = leseKammer(
      {
        name: "Strom",
        raum: [-5, 0, -5, 5, 5, 5],
        start: [0, 1, 0],
        muscheln: [],
        stroemungen: [{ bereich: [-5, 0, -1, 5, 3, 1], richtung: [0, 0, 2], staerke: 4 }],
      },
      "kammern/strom.json",
    );
    expect(k.stroemungen![0]!.staerke).toBe(4);
    expect(() =>
      leseKammer(
        {
          name: "Strom",
          raum: [-5, 0, -5, 5, 5, 5],
          start: [0, 1, 0],
          muscheln: [],
          stroemungen: [
            { bereich: [-5, 0, -1, 5, 3, 1], richtung: [0, 0, 0], staerke: 4 },
          ],
        },
        "kammern/strom.json",
      ),
    ).toThrow(/stroemungen\[0\]\.richtung darf nicht null sein/);
  });
});
