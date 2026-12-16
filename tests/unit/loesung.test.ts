import { describe, expect, it } from "vitest";
import { LOESUNGSDAUER, verlauf } from "../../src/darstellung/loesung";

describe("Inszenierung der Lösung (F02-S03/AK2)", () => {
  it("Licht steigt weich und stetig von 0 auf 1", () => {
    expect(verlauf(0)).toBe(0);
    expect(verlauf(LOESUNGSDAUER)).toBe(1);
    expect(verlauf(LOESUNGSDAUER * 2)).toBe(1);
    let vorher = 0;
    for (let t = 0.1; t <= LOESUNGSDAUER; t += 0.1) {
      const v = verlauf(t);
      expect(v).toBeGreaterThanOrEqual(vorher);
      // Keine Sprünge: höchstens 6 % je Zehntelsekunde
      expect(v - vorher).toBeLessThan(0.06);
      vorher = v;
    }
  });
});
