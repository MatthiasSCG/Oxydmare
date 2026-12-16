import { describe, expect, it } from "vitest";
import {
  SPUR_AB,
  TEILCHENWUERFEL,
  lichtorte,
  neueBlasen,
  umklappen,
} from "../../src/darstellung/tiefsee";
import { v3 } from "../../src/physik/vektor";

describe("Tiefsee-Stimmung (F03-S02)", () => {
  it("AK2: Schwebeteilchen bleiben im Würfel um die Kamera, auch bei großen Sprüngen", () => {
    for (const w of [-100, -9.1, 0, 9.1, 57]) {
      const x = umklappen(w, 3, TEILCHENWUERFEL);
      expect(x).toBeGreaterThanOrEqual(3 - TEILCHENWUERFEL / 2);
      expect(x).toBeLessThanOrEqual(3 + TEILCHENWUERFEL / 2);
    }
    // Innerhalb des Würfels bleibt der Wert unverändert.
    expect(umklappen(4, 3, TEILCHENWUERFEL)).toBe(4);
  });

  it("AK4: Spur nur bei Bewegung, dichter bei höherem Tempo", () => {
    expect(neueBlasen(SPUR_AB * 0.9, 1, 0)[0]).toBe(0);
    const langsam = neueBlasen(2, 1, 0)[0];
    const schnell = neueBlasen(10, 1, 0)[0];
    expect(langsam).toBeGreaterThan(0);
    expect(schnell).toBeGreaterThan(langsam);
  });

  it("AK4: Spur unabhängig von der Bildrate (Bruchteile werden weitergetragen)", () => {
    const zaehle = (fps: number) => {
      let rest = 0;
      let summe = 0;
      for (let i = 0; i < fps * 2; i++) {
        const [n, r] = neueBlasen(5, 1 / fps, rest);
        summe += n;
        rest = r;
      }
      return summe;
    };
    expect(Math.abs(zaehle(30) - zaehle(144))).toBeLessThanOrEqual(1);
  });

  it("AK3: Lichtakzente liegen innerhalb der Kammer", () => {
    const raum = { min: v3(-12, 0, -12), max: v3(12, 14, 12) };
    const orte = lichtorte(raum);
    expect(orte).toHaveLength(8);
    for (const o of orte) {
      expect(o.x).toBeGreaterThan(raum.min.x);
      expect(o.x).toBeLessThan(raum.max.x);
      expect(o.y).toBeGreaterThan(raum.min.y);
      expect(o.y).toBeLessThan(raum.max.y);
    }
  });
});
