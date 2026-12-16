// Verbindungen zwischen Schalter, Lichtauge oder Sockel und Tor (F07-S04/AK3,
// T233). Randwerte und leere Mengen nach M46 und M47: kein Tor, Index am
// Rand und darüber, Wechselschalter mit letztem Tor, ungültige Verweise.
import { describe, expect, it } from "vitest";
import { verbinde, verbindungen } from "../../src/werkstatt/verbinden";

const k = () => ({
  raum: [-6, 0, -6, 6, 6, 6],
  tore: [{ bereich: [-1, 0, -1, 1, 2, 0] }, { bereich: [2, 0, -1, 4, 2, 0] }],
  schalter: [
    { auf: [0, 0, 3], tor: 0 },
    { auf: [3, 0, 3], wechselt: [0] },
  ],
  augen: [{ mitte: [-4, 2, 0], tor: 0 }],
  sockel: [{ mitte: [4, 0.5, 4], richtung: [1, 0, 0] }],
});

describe("verbinde", () => {
  it("Schalter und Lichtauge öffnen danach das angeklickte Tor; das Original bleibt", () => {
    const vorher = k();
    const n = verbinde(vorher, { art: "schalter", index: 0 }, 1);
    expect((n.schalter as unknown[])[0]).toEqual({ auf: [0, 0, 3], tor: 1 });
    expect(vorher.schalter[0]).toEqual({ auf: [0, 0, 3], tor: 0 });
    expect((verbinde(k(), { art: "augen", index: 0 }, 1).augen as unknown[])[0]).toEqual({
      mitte: [-4, 2, 0],
      tor: 1,
    });
  });

  it("ein Lichtsockel wird zum Torsockel: die Strahlrichtung entfällt", () => {
    expect(
      (verbinde(k(), { art: "sockel", index: 0 }, 0).sockel as unknown[])[0],
    ).toEqual({
      mitte: [4, 0.5, 4],
      tor: 0,
    });
  });

  it("Wechselschalter: ein neues Tor kommt hinzu, ein vorhandenes fällt weg, auch das letzte", () => {
    const e = { art: "schalter", index: 1 };
    const mit = verbinde(k(), e, 1);
    expect((mit.schalter as { wechselt: number[] }[])[1]!.wechselt).toEqual([0, 1]);
    const ohne = verbinde(k(), e, 0);
    expect((ohne.schalter as { wechselt: number[] }[])[1]!.wechselt).toEqual([]);
  });

  it("andere Elemente, fehlende Tore und Indizes außerhalb ändern nichts", () => {
    expect(verbinde(k(), { art: "tore", index: 0 }, 1)).toEqual(k());
    expect(verbinde(k(), { art: "schalter", index: 0 }, 2)).toEqual(k());
    expect(verbinde(k(), { art: "schalter", index: 0 }, -1)).toEqual(k());
    expect(verbinde(k(), { art: "schalter", index: 7 }, 0)).toEqual(k());
    expect(verbinde(k(), { art: "start", index: null }, 0)).toEqual(k());
    const ohneTore = { ...k(), tore: [] };
    expect(verbinde(ohneTore, { art: "schalter", index: 0 }, 0)).toEqual(ohneTore);
  });
});

describe("verbindungen", () => {
  it("eine Linie je Verweis, von der Mitte des Elements zur Mitte des Tors", () => {
    expect(verbindungen(k())).toEqual([
      [
        { x: 0, y: 0, z: 3 },
        { x: 0, y: 1, z: -0.5 },
      ],
      [
        { x: 3, y: 0, z: 3 },
        { x: 0, y: 1, z: -0.5 },
      ],
      [
        { x: -4, y: 2, z: 0 },
        { x: 0, y: 1, z: -0.5 },
      ],
      // Lichtsockel: kurze Linie in Strahlrichtung (Befund M3, T246).
      [
        { x: 4, y: 0.5, z: 4 },
        { x: 6, y: 0.5, z: 4 },
      ],
    ]);
  });

  it("Wechselschalter mit zwei Toren: zwei Linien; ein Torsockel zeigt keine Strahllinie", () => {
    const n = verbinde(k(), { art: "schalter", index: 1 }, 1);
    expect(verbindungen(n)).toHaveLength(5);
    const torsockel = verbinde(n, { art: "sockel", index: 0 }, 0);
    expect(verbindungen(torsockel)).toHaveLength(5);
    expect(verbindungen(torsockel)[4]![1]).toEqual({ x: 0, y: 1, z: -0.5 });
  });

  it("Strahllinie: Richtung null oder unvollständig ergibt keine Linie", () => {
    const ohne = (richtung: unknown) =>
      verbindungen({
        raum: [-6, 0, -6, 6, 6, 6],
        sockel: [{ mitte: [0, 1, 0], richtung }],
      });
    expect(ohne([0, 0, 0])).toEqual([]);
    expect(ohne([1, 0])).toEqual([]);
    expect(ohne([0, 2, 0])).toEqual([
      [
        { x: 0, y: 1, z: 0 },
        { x: 0, y: 3, z: 0 },
      ],
    ]);
  });

  it("ungültige Verweise und leere Kammern ergeben keine Linien", () => {
    expect(
      verbindungen({
        ...k(),
        schalter: [{ auf: [0, 0, 3], tor: 5 }],
        augen: [],
        sockel: [],
      }),
    ).toEqual([]);
    expect(verbindungen({ raum: [-6, 0, -6, 6, 6, 6] })).toEqual([]);
    expect(verbindungen({ tore: "x", schalter: [null, 3, { tor: 0 }] })).toEqual([]);
  });
});
