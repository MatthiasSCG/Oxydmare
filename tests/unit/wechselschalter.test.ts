// Wechselschalter im Kammerformat (F06-S06/AK5, T119) und in der
// Lösbarkeitsprüfung (F06-S06/AK4, T120).
import { describe, expect, it } from "vitest";
import { erreichbarkeit } from "../../src/welt/erreichbarkeit";
import { leseKammer } from "../../src/welt/kammerformat";
import { toreVon } from "../../src/welt/testkammer";

type Roh = Record<string, unknown>;

/** Kammer mit zwei Toren in einer Wand bei z = 0 und frei wählbaren Schaltern. */
function kammer(schalter: Roh[], extra: Roh = {}) {
  return leseKammer(
    {
      name: "Wechsel",
      raum: [-10, 0, -10, 10, 6, 10],
      start: [0, 2, 6],
      hindernisse: [
        [-10, 0, -0.3, -6, 6, 0.3],
        [-4, 0, -0.3, 4, 6, 0.3],
        [6, 0, -0.3, 10, 6, 0.3],
        [-6, 3, -0.3, -4, 6, 0.3],
        [4, 3, -0.3, 6, 6, 0.3],
      ],
      tore: [
        { bereich: [-6, 0, -0.3, -4, 3, 0.3] },
        { bereich: [4, 0, -0.3, 6, 3, 0.3] },
      ],
      schalter,
      muscheln: [{ auf: [-5, 0, -6] }, { auf: [5, 0, -6] }],
      ...extra,
    },
    "kammern/9-01-wechsel.json",
  );
}

describe("Wechselschalter im Kammerformat (F06-S06/AK5)", () => {
  it("„wechselt“ nennt die Tore; ein Wechselschalter genügt als Schalter seiner Tore", () => {
    const k = kammer([{ auf: [0, 0, 4], wechselt: [0, 1] }]);
    const s = k.schalter![0]!;
    expect(s.wechselt).toEqual([0, 1]);
    expect(toreVon(s)).toEqual([0, 1]);
    // Gewöhnlicher Schalter: nur sein Tor, kein „wechselt“.
    const g = kammer([
      { auf: [-2, 0, 4], tor: 0 },
      { auf: [2, 0, 4], tor: 1 },
    ]).schalter![0]!;
    expect(g.wechselt).toBeUndefined();
    expect(toreVon(g)).toEqual([0]);
  });

  it("meldet fehlerhafte Wechselschalter mit Feld", () => {
    const fehler = (s: Roh) => () => kammer([s, { auf: [3, 0, 4], tor: 1 }]);
    expect(fehler({ auf: [0, 0, 4], wechselt: [] })).toThrow(
      /schalter\[0\]\.wechselt muss/,
    );
    expect(fehler({ auf: [0, 0, 4], wechselt: [0, 0] })).toThrow(/verschiedener/);
    expect(fehler({ auf: [0, 0, 4], wechselt: [0, 2] })).toThrow(/von 0 bis 1/);
    expect(fehler({ auf: [0, 0, 4], wechselt: [0], tor: 0 })).toThrow(
      /entweder „tor“ oder „wechselt“/,
    );
    // Ein Tor ohne irgendeinen Schalter bleibt ein Fehler.
    expect(() => kammer([{ auf: [0, 0, 4], wechselt: [0] }])).toThrow(
      /tore\[1\] hat keinen Schalter/,
    );
  });

  it("Umgebung: Schalter und Muscheln berühren weder Tore noch Röhren (Lernlog L013)", () => {
    // Schalter mitten im Tor 0.
    expect(() => kammer([{ unter: [-5, 3, 0], wechselt: [0, 1] }])).toThrow(
      /schalter\[0\] berührt tore\[0\]/,
    );
    // Muschel am Tor.
    expect(() =>
      kammer([{ auf: [0, 0, 4], wechselt: [0, 1] }], {
        muscheln: [{ auf: [-5, 0, 0.9] }, { auf: [5, 0, -6] }],
      }),
    ).toThrow(/muscheln\[0\] berührt tore\[0\]/);
    // Muschel in einer Röhre (gewöhnliche Schalter, Wechselschalter und Röhren schließen sich aus).
    expect(() =>
      kammer(
        [
          { auf: [-2, 0, 4], tor: 0 },
          { auf: [2, 0, 4], tor: 1 },
        ],
        {
          roehren: [{ von: [-8, 3, 6], nach: [8, 3, 6] }],
          muscheln: [{ wand: [0, 3, 6], richtung: [0, 0, 1] }, { auf: [5, 0, -6] }],
          hindernisse: [],
        },
      ),
    ).toThrow(/muscheln\[0\] berührt roehren\[0\]/);
  });

  it("Wechselschalter nicht zusammen mit Einbahnwegen (T120)", () => {
    // Gegenbeispiel zu ANNAHME-WECHSEL-EINBAHN (src/welt/erreichbarkeit.ts).
    const w = [{ auf: [0, 0, 4], wechselt: [0, 1] }];
    expect(() =>
      kammer(w, { roehren: [{ von: [-8, 4.5, 8], nach: [8, 4.5, 8] }] }),
    ).toThrow(/Wechselschalter und Röhren/);
    expect(() =>
      kammer(w, {
        stroemungen: [
          { bereich: [-10, 0, 7, 10, 6, 10], richtung: [1, 0, 0], staerke: 1000 },
        ],
      }),
    ).toThrow(/unüberwindbarer stroemungen\[0\]/);
    // Eine schwache Strömung bleibt erlaubt.
    expect(() =>
      kammer(w, {
        stroemungen: [
          { bereich: [-10, 0, 7, 10, 6, 10], richtung: [1, 0, 0], staerke: 0.5 },
        ],
      }),
    ).not.toThrow();
  });
});

describe("Umgebungsmatrix: Lücken aus T128", () => {
  it("Muscheln und Schalter berühren einander nicht, der Start liegt in keinem", () => {
    expect(() =>
      kammer([{ auf: [0, 0, 4], wechselt: [0, 1] }], {
        muscheln: [{ auf: [0.8, 0, 4] }, { auf: [5, 0, -6] }],
      }),
    ).toThrow(/muscheln\[0\] berührt schalter\[0\]/);
    expect(() =>
      kammer([{ auf: [0, 0, 4], wechselt: [0, 1] }], {
        muscheln: [{ auf: [-5, 0, -6] }, { auf: [-4.2, 0, -6] }],
      }),
    ).toThrow(/muscheln\[0\] berührt muscheln\[1\]/);
    expect(() =>
      kammer([{ auf: [0, 0, 4], wechselt: [0, 1] }], { start: [0, 1, 4.5] }),
    ).toThrow(/start liegt in schalter\[0\]/);
  });

  it("Wirbel berühren einander nicht", () => {
    expect(() =>
      kammer([{ auf: [0, 0, 4], wechselt: [0, 1] }], {
        wirbel: [
          { mitte: [-6, 3, 6], achse: [0, 1, 0], radius: 2, staerke: 1 },
          { mitte: [-3, 3, 6], achse: [0, 1, 0], radius: 2, staerke: 1 },
        ],
      }),
    ).toThrow(/wirbel\[0\] berührt wirbel\[1\]/);
  });
});

describe("Lösbarkeitsprüfung mit Wechselschaltern (F06-S06/AK4, T120)", () => {
  // Zwei Wände: z = 0 trennt Süden (Start) und Norden, x = 0 teilt den Norden
  // in Nordwest und Nordost. Tor 0 in der Wand z = 0 führt nach Nordwest,
  // Tor 1 in der Wand x = 0 von Nordwest nach Nordost.
  const zweiRaeume = () =>
    leseKammer(
      {
        name: "Hinter dem Tor",
        raum: [-10, 0, -10, 10, 6, 10],
        start: [0, 2, 6],
        hindernisse: [
          [-10, 0, -0.3, -6, 6, 0.3],
          [-4, 0, -0.3, 10, 6, 0.3],
          [-6, 3, -0.3, -4, 6, 0.3],
          [-0.3, 0, -10, 0.3, 6, -6],
          [-0.3, 0, -4, 0.3, 6, -0.3],
          [-0.3, 3, -6, 0.3, 6, -4],
        ],
        tore: [
          { bereich: [-6, 0, -0.3, -4, 3, 0.3] },
          { bereich: [-0.3, 0, -6, 0.3, 3, -4] },
        ],
        schalter: [
          { auf: [-2, 0, 4], tor: 0 },
          { auf: [-6, 0, -7], wechselt: [0, 1] },
        ],
        muscheln: [{ auf: [6, 0, -6] }, { auf: [2, 0, 6] }],
      },
      "kammern/9-02-hinter-dem-tor.json",
    );

  it("Gegenbeispiel: Wechselschalter hinter Tor 0 schließt es und öffnet Tor 1", () => {
    // Die Perle steht nach dem Umschalten in Nordwest und gelangt durch Tor 1
    // nach Nordost. Vom Start aus geflutet (früheres Modell) wäre Nordost bei
    // dieser Torstellung abgeschnitten und die Muschel dort unerreichbar.
    const e = erreichbarkeit(zweiRaeume());
    expect(e.muscheln).toEqual([]);
    expect(e.schalter).toEqual([]);
    expect(e.offeneTore).toEqual([0, 1]);
    expect(e.aussperrungen).toBe(0);
    // Gegenprobe: Mit Tor 1 offen und Tor 0 zu ist Nordost vom Start aus nicht erreichbar.
    const k = zweiRaeume();
    const ohneSchalter = { ...k, schalter: [], tore: [] };
    const nurTor1 = {
      ...ohneSchalter,
      hindernisse: [...k.hindernisse, k.tore![0]!.bereich],
    };
    expect(erreichbarkeit(nurTor1).muscheln).toEqual([0]);
  });

  // T177 (Fehlerklasse aus T152, T169): Der Wechselschalter sitzt auf der
  // Brüstung eines Fensters in der Trennwand x = 0, berührbar von beiden
  // Seiten, für die Perle zu eng. Tor 0 ist der einzige Durchgang. Zustände:
  // Anfang (Tor zu, West), Tor offen (beide Hälften), Tor wieder zu von Osten
  // aus (Ost). Wieder zu von Westen aus ist der Anfang. Eine Prüfung, die den
  // Schalter nur von einem Feld aus rechnet, kennt in mindestens einer der
  // beiden Spiegelungen den Zustand „Ost“ nicht. Das Urteil ändert sich hier
  // nicht, geprüft wird, dass beide Seiten verfolgt werden.
  for (const s of [1, -1]) {
    it(`Schalter im Fenster, ${s === 1 ? "Original" : "Spiegelbild"}: beide Seiten des Umschaltens werden verfolgt`, () => {
      const q = (
        x0: number,
        y0: number,
        z0: number,
        x1: number,
        y1: number,
        z1: number,
      ) => [Math.min(s * x0, s * x1), y0, z0, Math.max(s * x0, s * x1), y1, z1];
      const p = (x: number, y: number, z: number) => [s * x, y, z];
      const k = leseKammer(
        {
          name: "Schalterfenster",
          raum: [-10, 0, -6, 10, 6, 6],
          start: p(-5, 2, 0),
          hindernisse: [
            q(-0.3, 0, -6, 0.3, 6, -3.6),
            q(-0.3, 0, -2.4, 0.3, 6, 2),
            q(-0.3, 0, -3.6, 0.3, 1.4, -2.4),
            q(-0.3, 2.6, -3.6, 0.3, 6, -2.4),
            q(-0.3, 3, 2, 0.3, 6, 4),
            q(-0.3, 0, 4, 0.3, 6, 6),
          ],
          tore: [{ bereich: q(-0.3, 0, 2, 0.3, 3, 4) }],
          schalter: [{ auf: p(0, 1.4, -3), wechselt: [0] }],
          muscheln: [{ auf: p(-7, 0, -4) }, { auf: p(7, 0, -4) }],
        },
        "kammern/9-04-schalterfenster.json",
      );
      const e = erreichbarkeit(k);
      expect(e.muscheln).toEqual([]);
      expect(e.aussperrungen).toBe(0);
      expect(e.zustaende).toBe(3);
    });
  }

  it("meldet Aussperren durch eine Schalterfolge", () => {
    // Tor 0 und Tor 1 führen nebeneinander vom Süden (Start) in den Norden,
    // Tor 2 im Süden in den Ostraum mit den Muscheln. Gewöhnliche Schalter für
    // Tor 0 und Tor 1 im Süden, ein Wechselschalter im Norden kehrt alle drei um.
    // Lösung: nur Tor 0 öffnen, im Norden umschalten (Tor 0 zu, Tor 1 und 2
    // offen), durch Tor 1 zurück und in den Ostraum. Wer zuerst beide
    // gewöhnlichen Schalter berührt, schließt im Norden beide Wege zurück und
    // bekommt Tor 2 nie mehr zusammen mit einem Rückweg offen.
    // Die Anordnung fand eine Suche über abstrakte Raumgraphen (bis vier Räume,
    // drei Schalter); mit zwei Toren fand sie keine Aussperrung.
    const k = leseKammer(
      {
        name: "Falsche Reihenfolge",
        raum: [-10, 0, -10, 10, 6, 10],
        start: [-3, 2, 7],
        hindernisse: [
          [-10, 0, -0.3, -6, 6, 0.3],
          [-4, 0, -0.3, -1, 6, 0.3],
          [1, 0, -0.3, 10, 6, 0.3],
          [-6, 3, -0.3, -4, 6, 0.3],
          [-1, 3, -0.3, 1, 6, 0.3],
          [3.7, 0, 0.3, 4.3, 6, 4],
          [3.7, 0, 6, 4.3, 6, 10],
          [3.7, 3, 4, 4.3, 6, 6],
        ],
        tore: [
          { bereich: [-6, 0, -0.3, -4, 3, 0.3] },
          { bereich: [-1, 0, -0.3, 1, 3, 0.3] },
          { bereich: [3.7, 0, 4, 4.3, 3, 6] },
        ],
        schalter: [
          { auf: [-7, 0, 5], tor: 0 },
          { auf: [1, 0, 5], tor: 1 },
          { auf: [-3, 0, -6], wechselt: [0, 1, 2] },
        ],
        muscheln: [{ auf: [7, 0, 3] }, { auf: [7, 0, 8] }],
      },
      "kammern/9-03-falsche-reihenfolge.json",
    );
    const e = erreichbarkeit(k);
    expect(e.muscheln).toEqual([]);
    expect(e.offeneTore).toEqual([0, 1, 2]);
    // Ausgesperrt: Tor 0 und 1 offen (Süden und Norden) sowie nur Tor 2 offen (Norden).
    expect(e.aussperrungen).toBe(2);
  });
});
