import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Kammerfehler, leseKammer } from "../../src/welt/kammerformat";
import { KAMMERN } from "../../src/welt/kammern";

const gueltig = () => ({
  name: "Probe",
  raum: [-5, 0, -5, 5, 5, 5],
  start: [0, 1, 0],
  hindernisse: [[1, 0, 1, 2, 1, 2]],
  muscheln: [{ auf: [3, 0, 3] }, { wand: [-5, 2, 0], richtung: [1, 0, 0] }],
});

describe("Kammerformat (F04-S01/AK4)", () => {
  it("alle Kammerdateien werden in Dateireihenfolge geladen", () => {
    // Jede Datei im Ordner wird ohne Programmänderung eingebunden.
    // Kammerdateien beginnen mit einer Ziffer; kapitel.json ist die Kapitelliste.
    const dateien = readdirSync("kammern").filter((d) => /^\d.*\.json$/.test(d));
    expect(KAMMERN.length).toBe(dateien.length);
    expect(KAMMERN.length).toBeGreaterThanOrEqual(2);
    expect(KAMMERN[0]!.name).toBe("Kammer der vier Paare");
  });

  it("rechnet Muschelplätze in Mittelpunkt und Öffnungsrichtung um", () => {
    const k = leseKammer(gueltig(), "kammern/probe.json");
    expect(k.muscheln![0]).toEqual({
      pos: { x: 3, y: 0.3, z: 3 },
      normale: { x: 0, y: 1, z: 0 },
    });
    expect(k.muscheln![1]!.pos).toEqual({ x: -4.7, y: 2, z: 0 });
    expect(k.hindernisse[0]).toEqual({
      min: { x: 1, y: 0, z: 1 },
      max: { x: 2, y: 1, z: 2 },
    });
  });

  const fehler: [string, (r: ReturnType<typeof gueltig>) => unknown, RegExp][] = [
    ["fehlender Name", (r) => ({ ...r, name: "" }), /name fehlt/],
    [
      "Raum mit falscher Zahlenmenge",
      (r) => ({ ...r, raum: [0, 0, 0] }),
      /raum muss 6 Zahlen/,
    ],
    [
      "verdrehter Quader",
      (r) => ({ ...r, hindernisse: [[2, 0, 0, 1, 1, 1]] }),
      /hindernisse\[0\]/,
    ],
    ["Start außerhalb", (r) => ({ ...r, start: [9, 1, 0] }), /start liegt nicht im raum/],
    [
      "ungerade Muschelzahl",
      (r) => ({ ...r, muscheln: [{ auf: [0, 0, 0] }] }),
      /ungerade/,
    ],
    [
      "Muschel ohne Art",
      (r) => ({ ...r, muscheln: [{ x: 1 }, { auf: [0, 0, 0] }] }),
      /muscheln\[0\]/,
    ],
    [
      "mehr Paare als Zeichen",
      (r) => ({
        ...r,
        muscheln: Array.from({ length: 26 }, (_, i) => ({
          auf: [-4 + (i % 13) * 0.6, 0, i < 13 ? -3 : 3],
        })),
      }),
      /höchstens 12/,
    ],
    [
      "unendliche Strömungsstärke",
      (r) => ({
        ...r,
        stroemungen: [
          { bereich: [-5, 0, -5, 5, 5, 5], richtung: [1, 0, 0], staerke: Infinity },
        ],
      }),
      /staerke muss eine positive Zahl/,
    ],
    [
      "schräge Wandrichtung",
      (r) => ({
        ...r,
        muscheln: [{ wand: [0, 1, 0], richtung: [1, 1, 0] }, { auf: [0, 0, 0] }],
      }),
      /richtung muss waagrecht/,
    ],
  ];
  for (const [fall, aendern, meldung] of fehler) {
    it(`meldet ${fall} mit Datei und Feld`, () => {
      const f = () => leseKammer(aendern(gueltig()), "kammern/kaputt.json");
      expect(f).toThrow(Kammerfehler);
      expect(f).toThrow(/^kammern\/kaputt\.json: /);
      expect(f).toThrow(meldung);
    });
  }
});
