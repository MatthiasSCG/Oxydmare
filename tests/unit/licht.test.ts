// Lichtstrahl, Spiegelmuschel und Lichtauge (F06-S09, T134).
import { describe, expect, it } from "vitest";
import { verfolgeStrahl, type Spiegel } from "../../src/physik/strahl";
import { v3 } from "../../src/physik/vektor";
import { erreichbarkeit } from "../../src/welt/erreichbarkeit";
import { leseKammer } from "../../src/welt/kammerformat";
import { alsWelt, SPIEGEL_KOERPER } from "../../src/welt/testkammer";
import { inAlltagssprache } from "../../src/werkstatt/meldungen";

type Roh = Record<string, unknown>;

const RAUM = { min: v3(-8, 0, -8), max: v3(8, 6, 8) };
const S = Math.SQRT1_2;
/** Spiegel bei x = 4, Vorderseite nach −x und +z: lenkt +x nach +z. */
const spiegel = (extra: Partial<Spiegel> = {}): Spiegel => ({
  mitte: v3(4, 1.5, 0),
  normale: v3(-S, 0, S),
  radius: 0.8,
  einseitig: true,
  ...extra,
});
const welt = (sp: Spiegel) => ({
  raum: RAUM,
  hindernisse: [],
  spiegel: [sp],
  ziele: [{ mitte: v3(4, 1.5, 5), radius: 0.45 }],
});

describe("Strahl an Spiegelmuscheln (F06-S09/AK1, AK2)", () => {
  it("aufgeklappt lenkt die Vorderseite den Strahl ins Lichtauge", () => {
    const w = verfolgeStrahl(v3(-6, 1.5, 0), v3(1, 0, 0), welt(spiegel()));
    expect(w.spiegel).toEqual([0]);
    expect(w.ende).toEqual({ art: "ziel", index: 0 });
  });

  it("zugeklappt hält die Schale den Strahl auf", () => {
    const w = verfolgeStrahl(
      v3(-6, 1.5, 0),
      v3(1, 0, 0),
      welt(spiegel({ sperrt: true })),
    );
    expect(w.ende).toEqual({ art: "spiegel", index: 0 });
    expect(w.punkte.at(-1)!.x).toBeCloseTo(4, 5);
  });

  it("die Rückseite spiegelt nicht", () => {
    // Von +x kommend trifft der Strahl die Rückseite.
    const w = verfolgeStrahl(v3(7, 1.5, 0), v3(-1, 0, 0), welt(spiegel()));
    expect(w.ende).toEqual({ art: "spiegel", index: 0 });
  });

  it("die Perle unterbricht den Strahl", () => {
    const w = verfolgeStrahl(v3(-6, 1.5, 0), v3(1, 0, 0), {
      ...welt(spiegel()),
      kugeln: [{ mitte: v3(0, 1.5, 0), radius: 0.5 }],
    });
    expect(w.ende).toEqual({ art: "kugel", index: 0 });
  });
});

/** Kammer mit Leuchtqualle, Spiegel, Lichtauge und einem Tor, das nur das Auge öffnet. */
function kammer(extra: Roh = {}) {
  return leseKammer(
    {
      name: "Licht",
      raum: [-8, 0, -8, 8, 6, 8],
      start: [0, 2, 6],
      hindernisse: [
        [-8, 0, -2.5, -1, 6, -1.5],
        [1, 0, -2.5, 8, 6, -1.5],
        [-1, 3, -2.5, 1, 6, -1.5],
      ],
      tore: [{ bereich: [-1, 0, -2.5, 1, 3, -1.5] }],
      licht: [{ quelle: [-6, 1.5, 0], richtung: [1, 0, 0] }],
      spiegel: [{ mitte: [4, 1.5, 0], normale: [-1, 0, 1] }],
      augen: [{ mitte: [4, 1.5, 5], tor: 0 }],
      muscheln: [{ auf: [-5, 0, -6] }, { auf: [5, 0, -6] }],
      ...extra,
    },
    "kammern/9-10-licht.json",
  );
}

describe("Lichtstrahl im Kammerformat (F06-S09/AK5)", () => {
  it("liest Quelle, Spiegel und Auge; ein Tor darf nur ein Lichtauge haben", () => {
    const k = kammer();
    expect(k.lichter![0]!.richtung).toEqual(v3(1, 0, 0));
    expect(k.spiegel![0]!.offen).toBe(true);
    expect(k.spiegel![0]!.normale.x).toBeCloseTo(-S, 12);
    expect(k.augen).toEqual([{ pos: v3(4, 1.5, 5), tor: 0 }]);
    // Der Spiegel ist ein berührbarer Körper hinter den Schaltern.
    const kugeln = alsWelt(k).kugeln!;
    expect(kugeln.at(-1)).toEqual({ mitte: v3(4, 1.5, 0), radius: SPIEGEL_KOERPER });
  });

  it("meldet fehlerhafte Angaben mit Feld", () => {
    expect(() =>
      kammer({ licht: [{ quelle: [-6, 1.5, 0], richtung: [0, 0, 0] }] }),
    ).toThrow(/licht\[0\]\.richtung darf nicht null sein/);
    expect(() => kammer({ augen: [{ mitte: [4, 1.5, 5], tor: 3 }] })).toThrow(
      /augen\[0\]\.tor muss ein Torindex/,
    );
    expect(() => kammer({ licht: [] })).toThrow(/brauchen mindestens ein licht/);
    expect(() =>
      kammer({ spiegel: [{ mitte: [9, 1.5, 0], normale: [1, 0, 0] }] }),
    ).toThrow(/spiegel\[0\]\.mitte liegt nicht im Raum/);
    expect(() => kammer({ augen: [] })).toThrow(
      /tore\[0\] hat keinen Schalter und kein Lichtauge/,
    );
  });
});

describe("Lösbarkeit mit Lichtstrahl (F06-S09/AK4, T135)", () => {
  it("aufgeklappter Spiegel lenkt ins Auge: das Tor ist offen, die Muscheln dahinter erreichbar", () => {
    const e = erreichbarkeit(kammer());
    expect(e.muscheln).toEqual([]);
    expect(e.offeneTore).toEqual([0]);
    expect(e.aussperrungen).toBe(0);
  });

  it("zugeklappt: Erst das Aufklappen öffnet das Tor; die Suche findet den Weg", () => {
    const e = erreichbarkeit(
      kammer({ spiegel: [{ mitte: [4, 1.5, 0], normale: [-1, 0, 1], offen: false }] }),
    );
    expect(e.muscheln).toEqual([]);
    expect(e.offeneTore).toEqual([0]);
    // Anfangszustand und mindestens ein Zustand mit aufgeklapptem Spiegel.
    expect(e.zustaende).toBeGreaterThanOrEqual(2);
    expect(e.aussperrungen).toBe(0);
  });

  it("lenkt der Spiegel am Auge vorbei, bleibt das Tor zu", () => {
    const e = erreichbarkeit(
      kammer({ spiegel: [{ mitte: [4, 1.5, 0], normale: [-1, 0, -1] }] }),
    );
    expect(e.muscheln).toEqual([0, 1]);
    expect(e.offeneTore).toEqual([]);
  });

  it("Annahmen der Suche sind im Format erzwungen (Lernlog L015)", () => {
    // Gegenbeispiel zu ANNAHME-LICHT-PERLE: Ein Wechselschalter am Tor des
    // Lichtauges könnte es schließen; dann hülfe das Unterbrechen des Strahls.
    expect(() => kammer({ schalter: [{ auf: [-4, 0, 4], wechselt: [0] }] })).toThrow(
      /augen\[0\]: Lichtauge und Wechselschalter nicht am selben Tor/,
    );
    // Gegenbeispiel zu ANNAHME-LICHT-EINBAHN: Spiegel mit Röhre.
    expect(() => kammer({ roehren: [{ von: [-6, 4.5, 6], nach: [6, 4.5, 6] }] })).toThrow(
      /Spiegelmuscheln oder Lichtaugen nicht mit Röhren/,
    );
  });

  it("Spiegelmuschel, Leuchtqualle und Lichtauge stecken in keinem Hindernis (T152, Befund N3)", () => {
    expect(() =>
      kammer({ spiegel: [{ mitte: [4, 1.5, -1.8], normale: [-1, 0, 1] }] }),
    ).toThrow(/spiegel\[0\] steckt in hindernisse\[1\]/);
    expect(() => kammer({ augen: [{ mitte: [4, 1.5, -1.8], tor: 0 }] })).toThrow(
      /augen\[0\] steckt in hindernisse\[1\]/,
    );
    expect(() =>
      kammer({ licht: [{ quelle: [-6, 1.5, -2], richtung: [1, 0, 0] }] }),
    ).toThrow(/licht\[0\] steckt in hindernisse\[0\]/);
  });

  it("Spiegelmuscheln berühren weder Tore noch Muscheln noch den Start", () => {
    expect(() =>
      kammer({ spiegel: [{ mitte: [0, 1.5, -0.8], normale: [-1, 0, 1] }] }),
    ).toThrow(/spiegel\[0\] berührt tore\[0\]/);
    expect(() =>
      kammer({ spiegel: [{ mitte: [5, 1, -5.5], normale: [-1, 0, 1] }] }),
    ).toThrow(/spiegel\[0\] berührt muscheln\[1\]/);
    expect(() =>
      kammer({ spiegel: [{ mitte: [0, 2, 5.5], normale: [-1, 0, 1] }] }),
    ).toThrow(/start liegt in spiegel\[0\]/);
  });
});

describe("Umgebung von Leuchtqualle und Lichtauge (T235, Befund N11 der Prüfung Phase 13)", () => {
  /** Meldung des Kammerformats, wie die Werkstatt sie zeigt. */
  const meldung = (extra: Roh) => {
    try {
      kammer(extra);
    } catch (f) {
      return inAlltagssprache((f as Error).message).text;
    }
    return "keine";
  };
  const auge = (mitte: number[]) => ({ augen: [{ mitte, tor: 0 }] });

  it("je Nachbar ein Gegenbeispiel; die Meldung nennt beide Elemente in Alltagssprache", () => {
    expect([
      meldung(auge([5, 0.5, -6])),
      meldung({
        schalter: [{ auf: [-3, 0, 3], tor: 0 }],
        licht: [{ quelle: [-3, 0.6, 3], richtung: [1, 0, 0] }],
      }),
      meldung({ licht: [{ quelle: [3, 1.5, 0], richtung: [1, 0, 0] }] }),
      meldung(auge([-5.5, 1.5, 0])),
      meldung(auge([0, 2, 5.5])),
      meldung({ steine: [[-6, 2, 0]] }),
      meldung({ steine: [[-3, 1, 4]], sockel: [{ mitte: [4, 1.5, 4.6], tor: 0 }] }),
      meldung({
        licht: [
          { quelle: [-6, 1.5, 0], richtung: [1, 0, 0] },
          { quelle: [-6, 1.5, 0.6], richtung: [1, 0, 0] },
        ],
      }),
    ]).toEqual([
      "Fehler: Lichtauge Nr. 1 berührt Muschel Nr. 2.",
      "Fehler: Leuchtqualle Nr. 1 berührt Schalter Nr. 1.",
      "Fehler: Leuchtqualle Nr. 1 berührt Spiegelmuschel Nr. 1.",
      "Fehler: Leuchtqualle Nr. 1 berührt Lichtauge Nr. 1.",
      "Fehler: Lichtauge Nr. 1 berührt den Startpunkt.",
      "Fehler: Leuchtqualle Nr. 1 berührt Leuchtstein Nr. 1.",
      "Fehler: Lichtauge Nr. 1 berührt Sockel Nr. 1.",
      "Fehler: Leuchtqualle Nr. 1 berührt Leuchtqualle Nr. 2.",
    ]);
  });

  it("Randwert: genau Körper an Körper ist erlaubt, knapp darunter nicht", () => {
    // Auge (0,45) und Perle am Start (0,5): Abstand 0,95.
    expect(meldung(auge([0, 2, 5.05]))).toBe("keine");
    expect(meldung(auge([0, 2, 5.06]))).not.toBe("keine");
  });

  it("die 30 Kammern des Spiels halten die Regeln ein (kammern.test liest sie alle)", () => {
    expect(meldung({})).toBe("keine");
  });

  it("Raumwand (Befund N6 der Prüfung Phase 14, T246): genau Körper an Wand erlaubt, knapp darüber nicht", () => {
    // Raum x von −8 bis 8, Qualle 0,4: Mitte bei −7,6 berührt die Wand nur.
    const qualle = (x: number) => ({
      licht: [{ quelle: [x, 1.5, 0], richtung: [1, 0, 0] }],
    });
    expect(meldung(qualle(-7.6))).toBe("keine");
    expect(meldung(qualle(-7.7))).toBe(
      "Fehler: Leuchtqualle Nr. 1 ragt in eine Wand des Raums.",
    );
    // Auge (0,45) am Boden, Spiegelkörper (0,5) unter der Decke (Höhe 6).
    expect(meldung(auge([4, 0.4, 5]))).toBe(
      "Fehler: Lichtauge Nr. 1 ragt in eine Wand des Raums.",
    );
    expect(meldung({ spiegel: [{ mitte: [4, 5.6, 0], normale: [-1, 0, 1] }] })).toBe(
      "Fehler: Spiegelmuschel Nr. 1 ragt in eine Wand des Raums.",
    );
  });
});

describe("Perle im Strahl (T150, Befund H1 der Prüfung Phase 9)", () => {
  /**
   * Röhre von 1,4 × 1,4 mit dem Start darin; die Leuchtqualle strahlt die
   * Achse entlang ins Lichtauge, das den einzigen Ausgang öffnet. Hinter dem
   * Auge schließt die Endwand an. Der Mittelpunkt der Perle bleibt höchstens
   * 0,28 von der Achse und kommt nicht weiter als 0,35 hinter den Treffpunkt;
   * sie hält den Strahl also überall auf. Mit `weit` ist die Röhre 2,4 breit:
   * Dort kann sie ausweichen.
   */
  function roehre(weit: boolean) {
    const b = weit ? 2.4 : 1.4;
    const m = b / 2;
    return leseKammer(
      {
        name: "Röhre im Licht",
        raum: [0, 0, 0, 10, 4, 8],
        start: [5, m, m],
        hindernisse: [
          [0, b, 0, 10, 4, b + 0.4],
          [0, 0, b, 4, b, b + 0.4],
          [6, 0, b, 10, b, b + 0.4],
          [9.05, 0, 0, 10, b, b],
        ],
        tore: [{ bereich: [4, 0, b, 6, b, b + 0.4] }],
        // x 0,5 statt 0,3: Die Qualle (0,4) ragte sonst in die Wand (T246).
        licht: [{ quelle: [0.5, m, m], richtung: [1, 0, 0] }],
        augen: [{ mitte: [8.6, m, m], tor: 0 }],
        muscheln: [{ auf: [3, 0, 6] }, { auf: [7, 0, 6] }],
      },
      "kammern/9-20-roehre-im-licht.json",
    );
  }

  it("kann die Perle den Strahl nie freigeben, bleibt das Tor zu", () => {
    const e = erreichbarkeit(roehre(false));
    expect(e.offeneTore).toEqual([]);
    expect(e.muscheln).toEqual([0, 1]);
  });

  it("kann sie neben dem Strahl stehen, öffnet das Auge das Tor", () => {
    const e = erreichbarkeit(roehre(true));
    expect(e.offeneTore).toEqual([0]);
    expect(e.muscheln).toEqual([]);
  });
});
