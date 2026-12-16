import { describe, expect, it } from "vitest";
import { v3 } from "../../src/physik/vektor";
import {
  Kammerfehler,
  kapitelAus,
  kennungAus,
  leseKammer,
  leseKapitel,
  ordneKammerdateien,
} from "../../src/welt/kammerformat";
import { KAMMERN, KAPITEL, KENNUNGEN } from "../../src/welt/kammern";
import type { Kammer } from "../../src/welt/testkammer";

const kammer = (kapitel: number): Kammer => ({
  name: `Probe ${kapitel}`,
  kapitel,
  raum: { min: v3(-1, 0, -1), max: v3(1, 2, 1) },
  start: v3(0, 1, 0),
  hindernisse: [],
});

describe("Kammern in Kapiteln (F04-S04)", () => {
  it("AK5: Kapitel und Kennung aus dem Dateinamen", () => {
    expect(kapitelAus("kammern/2-03-spiegelgrund.json")).toBe(2);
    expect(kennungAus("kammern/2-03-spiegelgrund.json")).toBe("spiegelgrund");
    // Alte Form ohne Kapitel gehört zu Kapitel 1.
    expect(kapitelAus("kammern/02-hoehen.json")).toBe(1);
    expect(kennungAus("kammern/02-hoehen.json")).toBe("hoehen");
    // Eine Ziffer im Namen bleibt erhalten.
    expect(kennungAus("kammern/1-01-3d-raum.json")).toBe("3d-raum");
  });

  it("AK4: Kennungen der bestehenden Kammern bleiben gültig, auch nach dem Umzug in Kapitel 2 und 3 (T113)", () => {
    for (const k of ["vier-paare", "stroemung", "tor", "hoehen", "schleusen"])
      expect(KENNUNGEN).toContain(k);
    const kapitelVon = (kennung: string) =>
      KAMMERN.find((k) => k.kennung === kennung)!.kapitel;
    expect(kapitelVon("vier-paare")).toBe(1);
    expect(kapitelVon("hoehen")).toBe(1);
    expect(kapitelVon("stroemung")).toBe(2);
    expect(kapitelVon("tor")).toBe(3);
    expect(kapitelVon("schleusen")).toBe(3);
  });

  it("AK1: jede Kammer gehört zu einem Kapitel mit Namen, in aufsteigender Folge", () => {
    expect(KAPITEL.map((k) => [k.nr, k.name])).toEqual([
      [1, "Muschelgrund"],
      [2, "Strömungsfelder"],
      [3, "Torgarten"],
      [4, "Glasriff"],
      [5, "Lichtgrund"],
    ]);
    const nummern = KAMMERN.map((k) => k.kapitel!);
    expect([...nummern].sort((a, b) => a - b)).toEqual(nummern);
  });

  it("ein Kapitel mit sechs Kammern steht nicht mehr im Aufbau, eines mit weniger schon (T113)", () => {
    for (const k of KAPITEL) {
      const anzahl = KAMMERN.filter((x) => x.kapitel === k.nr).length;
      expect(Boolean(k.aufbau), `${k.name}: ${anzahl} Kammern`).toBe(anzahl < 6);
    }
  });

  it("aufbau ist optional und muss ein Wahrheitswert sein", () => {
    const probe = [{ ...KAMMERN[0]!, kapitel: 1 }];
    expect(leseKapitel([{ nr: 1, name: "A", aufbau: true }], probe)).toEqual([
      { nr: 1, name: "A", aufbau: true },
    ]);
    expect(leseKapitel([{ nr: 1, name: "A", aufbau: false }], probe)).toEqual([
      { nr: 1, name: "A" },
    ]);
    expect(() => leseKapitel([{ nr: 1, name: "A", aufbau: "ja" }], probe)).toThrow(
      /aufbau muss true oder false sein/,
    );
  });

  const fehler: [string, unknown, Kammer[], RegExp][] = [
    ["keine Liste", { nr: 1 }, [], /muss eine Liste sein/],
    ["Nummer fehlt", [{ name: "A" }], [], /nr muss eine ganze Zahl/],
    ["Name fehlt", [{ nr: 1, name: " " }], [], /name fehlt/],
    [
      "Nummer doppelt",
      [
        { nr: 1, name: "A" },
        { nr: 1, name: "B" },
      ],
      [],
      /Kapitelnummer doppelt/,
    ],
    [
      "Kapitel einer Kammer fehlt",
      [{ nr: 1, name: "A" }],
      [kammer(2)],
      /Kapitel 2 der Kammer/,
    ],
  ];
  for (const [fall, roh, kammern, meldung] of fehler) {
    it(`Kapitelliste meldet: ${fall}`, () => {
      expect(() => leseKapitel(roh, kammern)).toThrow(Kammerfehler);
      expect(() => leseKapitel(roh, kammern)).toThrow(meldung);
    });
  }

  it("Kapitel werden nach Nummer sortiert", () => {
    expect(
      leseKapitel(
        [
          { nr: 2, name: "B" },
          { nr: 1, name: "A" },
        ],
        [kammer(1), kammer(2)],
      ).map((k) => k.nr),
    ).toEqual([1, 2]);
  });
});

describe("Dateinamen und Reihenfolge (Befunde M5, N5, H1 der Prüfung Phase 6)", () => {
  it("ordnet nach Kapitel und Kammernummer als Zahlen", () => {
    expect(
      ordneKammerdateien([
        "kammern/10-01-b.json",
        "kammern/1-10-d.json",
        "kammern/2-01-a.json",
        "kammern/1-9-e.json",
      ]),
    ).toEqual([
      "kammern/1-9-e.json",
      "kammern/1-10-d.json",
      "kammern/2-01-a.json",
      "kammern/10-01-b.json",
    ]);
  });

  it("weist Dateinamen ohne Kapitel und Kammernummer ab", () => {
    for (const falsch of [
      "kammern/3-tor.json",
      "kammern/1_02_f.json",
      "kammern/tor.json",
    ]) {
      expect(() => ordneKammerdateien([falsch]), falsch).toThrow(/kapitel-kammer-name/);
    }
  });

  it("Ziffern im Namen hinter Kapitel und Kammer bleiben Teil der Kennung", () => {
    expect(kennungAus("kammern/1-05-2-wege.json")).toBe("2-wege");
  });

  it("ein Start näher als 0,5 an der Wand wird abgewiesen", () => {
    const roh = {
      name: "Zu nah",
      raum: [-5, 0, -5, 5, 4, 5.9],
      start: [0, 2, 5.6],
      muscheln: [],
    };
    expect(() => leseKammer(roh, "kammern/1-01-nah.json")).toThrow(/start liegt zu nah/);
  });
});
