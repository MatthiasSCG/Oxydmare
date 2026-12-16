import { describe, expect, it } from "vitest";
import { Muschelspiel, mischeZeichen, pruefeZeichen } from "../../src/regeln/muscheln";

// Kammer mit drei Paaren: Zeichen 0, 1, 2 auf den Plätzen 0 bis 5.
const kammer = () => new Muschelspiel([0, 1, 2, 0, 1, 2]);
const zustaende = (s: Muschelspiel) => s.muscheln.map((m) => m.zustand);

describe("Muschel durch Berührung öffnen (F02-S01)", () => {
  it("F02-S01/AK1: geschlossene Muschel öffnet sich bei Berührung", () => {
    const s = kammer();
    expect(s.beruehre(0)).toEqual({ art: "geoeffnet", muschel: 0 });
    expect(s.muscheln[0]!.zustand).toBe("offen");
  });

  it("F02-S01/AK4: ein erwachtes Paar reagiert nicht erneut", () => {
    const s = kammer();
    s.beruehre(0);
    s.beruehre(3);
    const vorher = zustaende(s);
    expect(s.beruehre(0)).toEqual({ art: "keine" });
    expect(s.beruehre(3)).toEqual({ art: "keine" });
    expect(zustaende(s)).toEqual(vorher);
    expect(s.erste).toBeNull();
  });

  it("F02-S01/AK5: erneutes Berühren der einzeln geöffneten Muschel wirkt nicht", () => {
    const s = kammer();
    s.beruehre(1);
    expect(s.beruehre(1)).toEqual({ art: "keine" });
    expect(s.erste).toBe(1);
    expect(s.muscheln[1]!.zustand).toBe("offen");
  });

  it("unbekannte Muschel wird ignoriert", () => {
    expect(kammer().beruehre(99)).toEqual({ art: "keine" });
  });
});

describe("Paare finden (F02-S02)", () => {
  it("F02-S02/AK1: zwei gleiche nacheinander bleiben dauerhaft offen", () => {
    const s = kammer();
    s.beruehre(2);
    expect(s.beruehre(5)).toEqual({ art: "paar", muscheln: [2, 5] });
    expect(s.muscheln[2]!.zustand).toBe("erwacht");
    expect(s.muscheln[5]!.zustand).toBe("erwacht");
    expect(s.paareGeloest).toBe(1);
  });

  it("F02-S02/AK2: bei anderem Zeichen schließt sich die erste, die zweite wird neue erste", () => {
    const s = kammer();
    s.beruehre(0);
    expect(s.beruehre(1)).toEqual({ art: "fehlgriff", geschlossen: 0, geoeffnet: 1 });
    expect(zustaende(s)).toEqual(["zu", "offen", "zu", "zu", "zu", "zu"]);
    expect(s.erste).toBe(1);
    // Die neue erste bildet mit ihrem Partner ein Paar.
    expect(s.beruehre(4)).toEqual({ art: "paar", muscheln: [1, 4] });
  });

  it("F02-S02/AK3: erwachte und einzeln geöffnete Muscheln haben verschiedene Zustände", () => {
    const s = kammer();
    s.beruehre(0);
    s.beruehre(3);
    s.beruehre(1);
    expect(s.muscheln[0]!.zustand).toBe("erwacht");
    expect(s.muscheln[1]!.zustand).toBe("offen");
  });
});

describe("Kammer lösen (F02-S03)", () => {
  it("F02-S03/AK1: alle Paare offen bedeutet gelöst", () => {
    const s = kammer();
    for (const [a, b] of [
      [0, 3],
      [1, 4],
    ]) {
      s.beruehre(a!);
      s.beruehre(b!);
    }
    expect(s.geloest).toBe(false);
    s.beruehre(2);
    expect(s.beruehre(5)).toEqual({ art: "geloest", muscheln: [2, 5] });
    expect(s.geloest).toBe(true);
    expect(s.paareGeloest).toBe(3);
    expect(s.paareGesamt).toBe(3);
  });

  it("F02-S03/AK4: jedes Zeichen muss genau zweimal vorkommen", () => {
    expect(() => pruefeZeichen([0, 0, 1])).toThrow(/genau zweimal/);
    expect(() => pruefeZeichen([0, 0, 0, 0])).toThrow(/genau zweimal/);
    expect(() => pruefeZeichen([])).toThrow(/mindestens ein Paar/);
    expect(() => pruefeZeichen([3, 1, 1, 3])).not.toThrow();
  });

  it("F02-S03/AK4: gemischte Zeichen sind immer lösbar", () => {
    let saat = 7;
    const zufall = () => ((saat = (saat * 16807) % 2147483647) - 1) / 2147483646;
    for (let n = 1; n <= 12; n++) {
      const z = mischeZeichen(n, zufall);
      expect(z).toHaveLength(2 * n);
      expect(() => pruefeZeichen(z)).not.toThrow();
    }
  });

  it("jede Kammer ist auf dem kürzesten Weg mit Wissen lösbar", () => {
    const z = mischeZeichen(6);
    const s = new Muschelspiel(z);
    for (let zeichen = 0; zeichen < 6; zeichen++) {
      const [a, b] = z.flatMap((w, i) => (w === zeichen ? [i] : []));
      s.beruehre(a!);
      s.beruehre(b!);
    }
    expect(s.geloest).toBe(true);
  });
});
