import { describe, expect, it } from "vitest";
import { standardwerte } from "../../src/einstellungen";
import {
  beruehrteKugeln,
  bewege,
  bodenUnter,
  type Welt,
} from "../../src/physik/kollision";
import { beschleunige, neuePerle, ohneAntrieb } from "../../src/physik/perle";
import { Takt } from "../../src/physik/takt";
import { laenge, v3 } from "../../src/physik/vektor";
import { PERLE_RADIUS, TESTKAMMER } from "../../src/welt/testkammer";

const R = PERLE_RADIUS;
const werte = { abprall: 0.5, wandreibung: 0.2 };

/** Kammer 20×10×20 mit einer dünnen Wand bei z = 0 (0,2 Einheiten stark). */
const welt: Welt = {
  raum: { min: v3(-10, 0, -10), max: v3(10, 10, 10) },
  hindernisse: [{ min: v3(-10, 0, -0.1), max: v3(10, 10, 0.1) }],
};

function laufe(z: ReturnType<typeof neuePerle>, w: Welt, sekunden: number) {
  const kontakte = [];
  for (let i = 0; i < Math.round(sekunden * 120); i++) {
    kontakte.push(...bewege(z, R, w, werte, 1 / 120));
  }
  return kontakte;
}

describe("Kontakt mit Wänden und Objekten (F01-S06)", () => {
  it("F01-S06/AK1: durchdringt keine dünne Wand, auch bei sehr hoher Geschwindigkeit", () => {
    for (const tempo of [5, 50, 500, 5000]) {
      const z = neuePerle(v3(0, 5, 5));
      z.vel = v3(0, 0, -tempo);
      laufe(z, welt, 0.5);
      expect(z.pos.z).toBeGreaterThanOrEqual(0.1 + R - 1e-9);
    }
  });

  it("F01-S06/AK1: bleibt auch in der Kammer, wenn sie gegen Decke und Boden fliegt", () => {
    const z = neuePerle(v3(5, 5, 5));
    z.vel = v3(300, 300, -300);
    laufe(z, welt, 1);
    expect(z.pos.y).toBeLessThanOrEqual(10 - R + 1e-9);
    expect(z.pos.x).toBeLessThanOrEqual(10 - R + 1e-9);
    expect(z.pos.z).toBeGreaterThanOrEqual(0.1 + R - 1e-9);
  });

  it("F01-S06/AK2: prallt gedämpft ab, abhängig von der Aufprallgeschwindigkeit", () => {
    const langsam = neuePerle(v3(0, 5, 1));
    const schnell = neuePerle(v3(0, 5, 1));
    langsam.vel = v3(0, 0, -2);
    schnell.vel = v3(0, 0, -8);
    const kl = laufe(langsam, welt, 0.5);
    const ks = laufe(schnell, welt, 0.5);
    expect(langsam.vel.z).toBeCloseTo(2 * werte.abprall, 6);
    expect(schnell.vel.z).toBeCloseTo(8 * werte.abprall, 6);
    expect(ks[0]!.aufprall).toBeGreaterThan(kl[0]!.aufprall);
  });

  it("F01-S06/AK2: Abprall hängt vom Aufprallwinkel ab", () => {
    const steil = neuePerle(v3(0, 5, 1));
    const flach = neuePerle(v3(0, 5, 1));
    steil.vel = v3(1, 0, -6);
    flach.vel = v3(6, 0, -1);
    const ksteil = laufe(steil, welt, 0.6);
    const kflach = laufe(flach, welt, 0.6);
    // Senkrechter Anteil wird gedämpft umgekehrt, der Anteil entlang der Wand bleibt weitgehend.
    expect(steil.vel.z).toBeCloseTo(3, 6);
    expect(flach.vel.z).toBeCloseTo(0.5, 6);
    expect(flach.vel.x).toBeGreaterThan(steil.vel.x);
    expect(ksteil[0]!.aufprall).toBeGreaterThan(kflach[0]!.aufprall);
  });

  it("F01-S06/AK3: gleitet an einer Wand entlang, ohne abgebremst zu werden", () => {
    const z = neuePerle(v3(-5, 5, 0.1 + R));
    for (let i = 0; i < 120; i++) {
      // Dauerhafter leichter Druck gegen die Wand, Bewegung entlang der Wand
      z.vel.z -= 0.02;
      z.vel.x = 4;
      bewege(z, R, welt, werte, 1 / 120);
    }
    expect(z.pos.x).toBeGreaterThan(-5 + 3.9);
  });

  it("F01-S06/AK3: bleibt nicht an einer Kante hängen", () => {
    // Säule 2×2, Perle streift ihre Kante schräg.
    const saeule: Welt = {
      raum: { min: v3(-10, 0, -10), max: v3(10, 10, 10) },
      hindernisse: [{ min: v3(-1, 0, -1), max: v3(1, 10, 1) }],
    };
    const z = neuePerle(v3(-5, 5, 1.4));
    z.vel = v3(5, 0, 0);
    const k = laufe(z, saeule, 2);
    expect(k.length).toBeGreaterThan(0);
    // Die Kante lenkt seitlich ab, statt die Perle festzuhalten: Sie ist an
    // der Säule vorbei (x > -1) und weiter in Bewegung.
    expect(z.pos.x).toBeGreaterThan(0);
    expect(z.vel.z).toBeGreaterThan(0);
    expect(laenge(z.vel)).toBeGreaterThan(2);
  });

  it("F01-S06/AK3: frontal auf eine Kante prallt sie zurück, statt stecken zu bleiben", () => {
    const saeule: Welt = {
      raum: { min: v3(-10, 0, -10), max: v3(10, 10, 10) },
      hindernisse: [{ min: v3(-1, 0, -1), max: v3(1, 10, 1) }],
    };
    const z = neuePerle(v3(-5, 5, 1.2));
    z.vel = v3(5, 0, 0);
    laufe(z, saeule, 2);
    expect(laenge(z.vel)).toBeGreaterThan(1);
  });

  it("F01-S06/AK3: kommt aus einer Raumecke wieder heraus", () => {
    const z = neuePerle(v3(-8, 1, -8));
    const st = standardwerte();
    const schiebe = (richtung: number, sekunden: number) => {
      for (let i = 0; i < sekunden * 120; i++) {
        const s = v3(richtung, richtung, richtung);
        beschleunige(z, { schub: s, stoss: v3() }, st, 1 / 120);
        bewege(z, R, welt, werte, 1 / 120);
      }
    };
    // Erst dauerhaft in die Ecke drücken, dann wieder heraus.
    schiebe(-1, 3);
    expect(z.pos.x).toBeCloseTo(-10 + R, 3);
    expect(z.pos.y).toBeCloseTo(R, 3);
    expect(z.pos.z).toBeCloseTo(-10 + R, 3);
    schiebe(1, 1);
    expect(z.pos.x).toBeGreaterThan(-10 + R + 1);
    expect(z.pos.y).toBeGreaterThan(R + 1);
  });

  it("meldet Kontakte nur bei echtem Aufprall, nicht beim Ruhen an der Wand", () => {
    const z = neuePerle(v3(0, R, 5));
    const k = laufe(z, welt, 1);
    expect(k).toEqual([]);
  });
});

describe("Testkammer", () => {
  it("Startpunkt liegt frei und die Perle bleibt dort in Ruhe", () => {
    const z = neuePerle(TESTKAMMER.start);
    const st = standardwerte();
    for (let i = 0; i < 240; i++) {
      beschleunige(z, ohneAntrieb(), st, 1 / 120);
      bewege(z, R, TESTKAMMER, werte, 1 / 120);
    }
    expect(z.pos).toEqual(TESTKAMMER.start);
    expect(laenge(z.vel)).toBe(0);
  });

  it("die Engstelle ist für die Perle passierbar", () => {
    const z = neuePerle(v3(12.5, 3, 5));
    z.vel = v3(0, 0, -6);
    for (let i = 0; i < 120; i++) bewege(z, R, TESTKAMMER, werte, 1 / 120);
    expect(z.pos.z).toBeLessThan(2);
  });

  it("Höhenmarke findet den nächsten Boden unter der Perle", () => {
    expect(bodenUnter(v3(0, 5, 11), TESTKAMMER)).toBe(0);
    expect(bodenUnter(v3(0, 5, -1.5), TESTKAMMER)).toBe(1.6);
    expect(bodenUnter(v3(-11, 3, 2), TESTKAMMER)).toBe(0);
    expect(bodenUnter(v3(-11, 7, 2), TESTKAMMER)).toBe(5.3);
  });
});

describe("Dauerdruck schräg gegen die Wand (Befund H1 der Prüfung Phase 1)", () => {
  // Perle gleitet an der Wand z = 0,1 entlang (Raum z > 0), Eingabe drückt
  // unter 45° gegen die Wand und entlang der Wand.
  const kontakt = { abprall: 0.45, wandreibung: 0.15 };

  function gleiten(fps: number, art: "zeiger" | "tastatur", beschleunigung = 9): number {
    const st = { ...standardwerte(), beschleunigung };
    const z = neuePerle(v3(-8, 5, 0.1 + R));
    const takt = new Takt();
    // Zeiger mit 400 Bildpunkten je Sekunde, Empfindlichkeit 0,03
    const stossJeSekunde = 400 * 0.03;
    const d = Math.SQRT1_2;
    // Wie in src/steuerung.ts: Zeigerbewegung sammelt sich, bis ein Bild
    // Physikschritte hat, und wird dann auf dessen Schritte verteilt.
    let gesammelt = 0;
    let jeSchritt = 0;
    for (let i = 0; i < Math.round(2 * fps); i++) {
      gesammelt += stossJeSekunde / fps;
      takt.vorruecken(1 / fps, (h, nr, anzahl) => {
        if (nr === 0) {
          jeSchritt = gesammelt / anzahl;
          gesammelt = 0;
        }
        const antrieb =
          art === "zeiger"
            ? { schub: v3(), stoss: v3(jeSchritt * d, 0, -jeSchritt * d) }
            : { schub: v3(d, 0, -d), stoss: v3() };
        beschleunige(z, antrieb, st, h);
        bewege(z, R, welt, kontakt, h);
      });
    }
    return z.vel.x;
  }

  for (const art of ["zeiger", "tastatur"] as const) {
    it(`F01-S01/AK5: Gleiten mit ${art} unabhängig von der Bildrate`, () => {
      const t = [30, 60, 144].map((fps) => gleiten(fps, art));
      expect(Math.abs(t[0]! - t[2]!) / t[2]!).toBeLessThan(0.05);
      expect(Math.abs(t[1]! - t[2]!) / t[2]!).toBeLessThan(0.05);
    });
  }

  it("F01-S06/AK3: Perle gleitet unter Dauerdruck weiter statt zu haften", () => {
    // Ohne Wand: Endgeschwindigkeit entlang der Wand = Schubanteil / Widerstand
    const st = standardwerte();
    const frei = (15 * Math.SQRT1_2) / st.widerstand;
    expect(gleiten(60, "tastatur", 15)).toBeGreaterThan(0.6 * frei);
  });
});

describe("Atemmuscheln als feste Körper (F02-S01/AK2)", () => {
  const kugelwelt: Welt = {
    raum: { min: v3(-10, 0, -10), max: v3(10, 10, 10) },
    hindernisse: [],
    kugeln: [{ mitte: v3(0, 2, 0), radius: 0.7 }],
  };

  it("Perle durchdringt eine Muschel nicht und prallt ab", () => {
    const z = neuePerle(v3(0, 2, 5));
    z.vel = v3(0, 0, -20);
    for (let i = 0; i < 120; i++) bewege(z, R, kugelwelt, werte, 1 / 120);
    expect(z.pos.z).toBeGreaterThanOrEqual(0.7 + R - 1e-9);
    expect(z.vel.z).toBeGreaterThan(0);
  });

  it("auch eine sehr langsame Annäherung gilt als Berührung", () => {
    const z = neuePerle(v3(0, 2, 2));
    z.vel = v3(0, 0, -0.05);
    let beruehrt = false;
    for (let i = 0; i < 120 * 30 && !beruehrt; i++) {
      bewege(z, R, kugelwelt, werte, 1 / 120);
      beruehrt = beruehrteKugeln(z.pos, R, kugelwelt).includes(0);
    }
    expect(beruehrt).toBe(true);
  });

  it("knapp vorbei ist keine Berührung", () => {
    expect(beruehrteKugeln(v3(0, 2, 0.7 + R + 0.2), R, kugelwelt)).toEqual([]);
    expect(beruehrteKugeln(v3(0, 2, 0.7 + R + 0.03), R, kugelwelt)).toEqual([0]);
  });
});
