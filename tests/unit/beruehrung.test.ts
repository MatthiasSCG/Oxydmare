import { describe, expect, it } from "vitest";
import { DEFINITIONEN, standardwerte } from "../../src/einstellungen";
import { beruehrteKugeln, bewege, type Welt } from "../../src/physik/kollision";
import {
  beschleunige,
  neuePerle,
  ohneAntrieb,
  type Antrieb,
} from "../../src/physik/perle";
import { v3 } from "../../src/physik/vektor";
import { Beruehrungswaechter, LOESEABSTAND } from "../../src/regeln/beruehrung";
import { Muschelspiel } from "../../src/regeln/muscheln";

const R = 0.5;
const welt: Welt = {
  raum: { min: v3(-20, 0, -20), max: v3(20, 20, 20) },
  hindernisse: [],
  kugeln: [{ mitte: v3(0, 5, 0), radius: 0.7 }],
};

/** Spielt Physik und Berührungserkennung wie in src/spiel.ts. */
function simuliere(
  start: { pos: ReturnType<typeof v3>; vel: ReturnType<typeof v3> },
  sekunden: number,
  werte = standardwerte(),
  antrieb: () => Antrieb = ohneAntrieb,
  w: Welt = welt,
) {
  const z = neuePerle(start.pos);
  z.vel = { ...start.vel };
  const waechter = new Beruehrungswaechter();
  const beginne: number[] = [];
  for (let i = 0; i < Math.round(sekunden * 120); i++) {
    beschleunige(z, antrieb(), werte, 1 / 120);
    const beruehrt = new Set<number>();
    bewege(z, R, w, werte, 1 / 120, beruehrt);
    const nah = new Set(beruehrteKugeln(z.pos, R, w, LOESEABSTAND));
    beginne.push(...waechter.schritt(beruehrt, nah));
  }
  return beginne;
}

describe("Berührung der Muscheln (F02-S01/AK2, Befunde der Prüfung Phase 2)", () => {
  it("zählt auch bei Höchstgeschwindigkeit und vollem Abprall (Randwerte der Regler)", () => {
    const werte = {
      ...standardwerte(),
      hoechstgeschwindigkeit: DEFINITIONEN.hoechstgeschwindigkeit.max,
      abprall: DEFINITIONEN.abprall.max,
    };
    // 200 verschiedene Startlagen, damit der Aufprall in jede Phase eines Schritts fällt
    for (let k = 0; k < 200; k++) {
      const tempo = werte.hoechstgeschwindigkeit;
      const beginne = simuliere(
        { pos: v3(0, 5, 4 + k / 200), vel: v3(0, 0, -tempo) },
        0.3,
        werte,
      );
      expect(beginne.length, `Startlage ${k}`).toBeGreaterThanOrEqual(1);
    }
  });

  it("Dauerkontakt mit Abprallen zählt nur einmal", () => {
    for (const abprall of [0.45, 1]) {
      const werte = { ...standardwerte(), abprall };
      // Taste dauerhaft gegen die Muschel gedrückt, fünf Sekunden lang
      const beginne = simuliere({ pos: v3(0, 5, 2), vel: v3() }, 5, werte, () => ({
        schub: v3(0, 0, -1),
        stoss: v3(),
      }));
      // Standardwerte: genau eine Berührung. Bei vollem Abprall springt die
      // Perle einmal weiter als den Löseabstand zurück; das ist eine echte
      // zweite Berührung (vor der Korrektur waren es bis zu acht).
      if (abprall < 1) expect(beginne, `Abprall ${abprall}`).toEqual([0]);
      else expect(beginne.length, `Abprall ${abprall}`).toBeLessThanOrEqual(2);
    }
  });

  it("nach echtem Entfernen zählt eine neue Berührung", () => {
    const w = new Beruehrungswaechter();
    expect(w.schritt(new Set([0]), new Set([0]))).toEqual([0]);
    expect(w.schritt(new Set(), new Set([0]))).toEqual([]);
    expect(w.schritt(new Set([0]), new Set([0]))).toEqual([]);
    expect(w.schritt(new Set(), new Set())).toEqual([]);
    expect(w.schritt(new Set([0]), new Set([0]))).toEqual([0]);
  });

  it("zwei Muscheln im selben Schritt: beide zählen, in fester Reihenfolge", () => {
    const w = new Beruehrungswaechter();
    expect(w.schritt(new Set([3, 1]), new Set([1, 3]))).toEqual([1, 3]);
    // Die Spielregel verarbeitet sie nacheinander: Paar oder Fehlgriff wie gewohnt.
    const s = new Muschelspiel([0, 0, 1, 1]);
    const ereignisse = [0, 1].map((i) => s.beruehre(i).art);
    expect(ereignisse).toEqual(["geoeffnet", "paar"]);
  });
});
