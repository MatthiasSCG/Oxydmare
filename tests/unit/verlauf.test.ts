// Gemeinsamer Rückgängig-Verlauf (F07-S05/AK1 bis AK3, T236). Randwerte nach
// M46 und M47: leerer Verlauf, genau an der Grenze, gleicher Text, neuer
// Schritt nach dem Rückgängigmachen.
import { describe, expect, it } from "vitest";
import { Verlauf, VERLAUF_SCHRITTE } from "../../src/werkstatt/verlauf";

describe("Verlauf (F07-S05)", () => {
  it("leerer Verlauf: weder zurück noch vor", () => {
    const v = new Verlauf("a");
    expect(v.kannZurueck).toBe(false);
    expect(v.kannVor).toBe(false);
    expect(v.zurueck()).toBeNull();
    expect(v.vor()).toBeNull();
    expect(v.stand).toBe("a");
  });

  it("zurück und vor durch mehrere Schritte (AK1)", () => {
    const v = new Verlauf("a");
    v.merke("b");
    v.merke("c");
    expect(v.zurueck()).toBe("b");
    expect(v.zurueck()).toBe("a");
    expect(v.zurueck()).toBeNull();
    expect(v.vor()).toBe("b");
    expect(v.vor()).toBe("c");
    expect(v.vor()).toBeNull();
  });

  it("gleicher Text ist kein Schritt", () => {
    const v = new Verlauf("a");
    v.merke("a");
    expect(v.kannZurueck).toBe(false);
    v.merke("b");
    v.merke("b");
    expect(v.schritte).toBe(1);
  });

  it("ein neuer Schritt nach dem Rückgängigmachen verwirft die wiederholbaren", () => {
    const v = new Verlauf("a");
    v.merke("b");
    v.merke("c");
    v.zurueck();
    v.merke("d");
    expect(v.kannVor).toBe(false);
    expect(v.zurueck()).toBe("b");
    expect(v.zurueck()).toBe("a");
  });

  it("der wiederhergestellte Stand erneut gemerkt ist kein neuer Schritt", () => {
    // So merkt die Werkstatt nach dem Rückgängigmachen beim Lesen nichts doppelt.
    const v = new Verlauf("a");
    v.merke("b");
    v.zurueck();
    v.merke("a");
    expect(v.kannVor).toBe(true);
    expect(v.vor()).toBe("b");
  });

  it(`mindestens ${VERLAUF_SCHRITTE} Schritte bleiben, der älteste darüber fällt weg (AK3)`, () => {
    const v = new Verlauf("0");
    for (let i = 1; i <= VERLAUF_SCHRITTE; i++) v.merke(String(i));
    expect(v.schritte).toBe(VERLAUF_SCHRITTE);
    let letzter = "";
    while (v.kannZurueck) letzter = v.zurueck()!;
    expect(letzter).toBe("0");
    for (let i = 0; i < VERLAUF_SCHRITTE; i++) v.vor();
    v.merke("neu");
    expect(v.schritte).toBe(VERLAUF_SCHRITTE);
    while (v.kannZurueck) letzter = v.zurueck()!;
    expect(letzter).toBe("1");
  });

  it("Grenze 1: genau ein Schritt zurück", () => {
    const v = new Verlauf("a", 1);
    v.merke("b");
    v.merke("c");
    expect(v.zurueck()).toBe("b");
    expect(v.zurueck()).toBeNull();
  });
});
