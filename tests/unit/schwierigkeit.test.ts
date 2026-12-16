import { describe, expect, it } from "vitest";
import { v3 } from "../../src/physik/vektor";
import { IM_AUFBAU, KAMMERN } from "../../src/welt/kammern";
import { leseKammer } from "../../src/welt/kammerformat";
import { korridor, schwierigkeit } from "../../src/welt/schwierigkeit";
import type { Kammer } from "../../src/welt/testkammer";

describe("Schwierigkeitsmaß (T088)", () => {
  it("gibt die Werte der Erprobung in der Kammergestaltung wieder", () => {
    // Tabelle „Erprobung an den fünf bestehenden Kammern“ (T073), je
    // Kennung, weil sich die Reihenfolge mit den Kapiteln ändert (T113).
    const erwartet: Record<string, number[]> = {
      "vier-paare": [4, 16.8, 5.3, 0, 10.7],
      stroemung: [4, 18.3, 7.4, 1, 13.3],
      tor: [4, 17.3, 7.4, 2, 15.2],
      // Seit T104 mit Riffdach (Spalt in der Senkrechten): längerer Weg zu
      // den beiden Muscheln darüber; in der Erprobung 16,5 und 16,3.
      hoehen: [6, 18.7, 13.4, 0, 16.5],
      // Seit T123 Meisterstück von Kapitel 3 mit Wechselschalter: eine
      // Elementart mehr; in der Erprobung 4 und 25,4.
      schleusen: [6, 31.4, 11.4, 5, 27.4],
    };
    for (const [kennung, werte] of Object.entries(erwartet)) {
      const k = KAMMERN.find((x) => x.kennung === kennung)!;
      expect(k, kennung).toBeDefined();
      const s = schwierigkeit(k);
      const [paare, weg, hoehe, elemente, wert] = werte;
      expect(s.paare, k.name).toBe(paare);
      // Die Tabelle ist auf eine Nachkommastelle gerundet.
      const gerundet = (x: number) => Math.round(x * 10) / 10;
      expect(gerundet(s.mittlererWeg), k.name).toBe(weg);
      expect(gerundet(s.hoehenspanne), k.name).toBe(hoehe);
      expect(s.elemente, k.name).toBe(elemente);
      expect(gerundet(s.wert), k.name).toBe(wert);
    }
  });

  it("die Kammerfolge liegt im Zielkorridor", () => {
    const folge = KAMMERN.map((k) => ({
      name: k.name,
      kapitel: k.kapitel ?? 1,
      wert: schwierigkeit(k).wert,
    }));
    expect(korridor(folge, IM_AUFBAU)).toEqual([]);
    // Einzeln etwa 1 s; im parallelen Lauf des Prüftors über 5 s (T122).
    // Seit Kapitel 5 mit Zustandssuche je Öffner und Lichtsockel im
    // parallelen Lauf über 20 s (T138).
  }, 90_000);

  it("Kapitel im Aufbau: keine Anstiegsprüfung darin, keine Meisterstückregel danach (T113)", () => {
    const folge = [
      { name: "A1", kapitel: 1, wert: 10 },
      { name: "A2", kapitel: 1, wert: 20 },
      { name: "B1", kapitel: 2, wert: 25 },
      { name: "B2", kapitel: 2, wert: 40 },
      { name: "C1", kapitel: 3, wert: 30 },
    ];
    // Ohne Aufbau: Sprung in A2, B1 nicht unter A2 (B2 liegt genau auf 60 %).
    expect(korridor(folge)).toEqual([
      "A2: +100 % gegenüber der vorigen Kammer, erlaubt 60 % (Meisterstück)",
      "B1: erste Kammer des Kapitels nicht unter dem vorigen Meisterstück",
    ]);
    // Kapitel 1 im Aufbau: A2 und B1 frei; Kapitel 2 fertig, also gilt C1 < B2.
    expect(korridor(folge, new Set([1]))).toEqual([]);
    // Kapitel 2 im Aufbau, Kapitel 1 fertig: B1 muss unter A2 liegen.
    expect(korridor(folge, new Set([2]))).toEqual([
      "A2: +100 % gegenüber der vorigen Kammer, erlaubt 60 % (Meisterstück)",
      "B1: erste Kammer des Kapitels nicht unter dem vorigen Meisterstück",
    ]);
  });

  it("Korridor meldet zu große Sprünge, beim Meisterstück großzügiger", () => {
    const f = (werte: number[]) =>
      korridor(werte.map((wert, i) => ({ name: `K${i + 1}`, kapitel: 1, wert })));
    expect(f([10, 13, 16])).toEqual([]);
    expect(f([10, 14, 15])).toEqual([
      "K2: +40 % gegenüber der vorigen Kammer, erlaubt 30 %",
    ]);
    expect(f([10, 12, 19])).toEqual([]);
    expect(f([10, 12, 20])).toEqual([
      "K3: +67 % gegenüber der vorigen Kammer, erlaubt 60 % (Meisterstück)",
    ]);
    // Ein neues Kapitel beginnt unter dem vorigen Meisterstück (Befund N3, Phase 6).
    const kapitelwechsel = (b: number) =>
      korridor([
        { name: "A", kapitel: 1, wert: 10 },
        { name: "B", kapitel: 2, wert: b },
      ]);
    expect(kapitelwechsel(8)).toEqual([]);
    expect(kapitelwechsel(30)).toEqual([
      "B: erste Kammer des Kapitels nicht unter dem vorigen Meisterstück",
    ]);
  });

  it("Atempause an Stelle 4 eines vollen Kapitels liegt unter der vorigen Kammer", () => {
    const kapitel = (atempause: number) =>
      korridor(
        [10, 12, 14, atempause, 13, 20].map((wert, i) => ({
          name: `K${i + 1}`,
          kapitel: 1,
          wert,
        })),
      );
    expect(kapitel(11)).toEqual([]);
    expect(kapitel(15)).toEqual(["K4: Atempause nicht unter der vorigen Kammer"]);
  });

  it("nicht berechenbare Werte werden gemeldet, nicht als Prozent (Befund M1, Phase 6)", () => {
    expect(
      korridor([
        { name: "A", kapitel: 1, wert: 10 },
        { name: "B", kapitel: 1, wert: Infinity },
      ]),
    ).toEqual(["B: Schwierigkeit nicht berechenbar"]);
  });

  it("ein Spalt von 1,3 ergibt einen endlichen Weg, ein überflüssiges Tor zählt nicht (Befunde M1, N2)", () => {
    const k: Kammer = {
      name: "Spalt und Tor",
      raum: { min: v3(-6, 0, -6), max: v3(6, 4, 6) },
      start: v3(-4, 2, 0),
      hindernisse: [
        { min: v3(-0.3, 0, -6), max: v3(0.3, 4, -0.45) },
        { min: v3(-0.3, 0, 0.85), max: v3(0.3, 4, 6) },
      ],
      muscheln: [
        { pos: v3(4, 0.3, 0), normale: v3(0, 1, 0) },
        { pos: v3(-4, 0.3, -4), normale: v3(0, 1, 0) },
      ],
      // Ein Tor in der Ecke, das niemand braucht
      tore: [{ bereich: { min: v3(-6, 3, -6), max: v3(-5, 4, -5) } }],
      schalter: [{ pos: v3(-4, 0.3, 4), normale: v3(0, 1, 0), tor: 0 }],
    };
    const s = schwierigkeit(k);
    expect(Number.isFinite(s.mittlererWeg)).toBe(true);
    // Elementart Tor zählt, der Schaltschritt nicht.
    expect(s.elemente).toBe(1);
  });

  describe("Licht und Steine (T146)", () => {
    // Querwand mit Tor, Muscheln dahinter; Öffner je Fall verschieden.
    const kammer = (extra: Record<string, unknown>) =>
      leseKammer(
        {
          name: "Licht und Stein",
          raum: [-8, 0, -8, 8, 6, 8],
          start: [0, 2, 6],
          hindernisse: [
            [-8, 0, -2.5, -1, 6, -1.5],
            [1, 0, -2.5, 8, 6, -1.5],
            [-1, 3, -2.5, 1, 6, -1.5],
          ],
          tore: [{ bereich: [-1, 0, -2.5, 1, 3, -1.5] }],
          muscheln: [{ auf: [-5, 0, -6] }, { auf: [5, 0, -6] }],
          ...extra,
        },
        "kammern/9-01-licht-und-stein.json",
      );

    it("Lichtauge als Öffner: Lichtstrahl und Tor als Arten, das Tor als Schritt", () => {
      const k = kammer({
        licht: [{ quelle: [-6, 1.5, 0], richtung: [1, 0, 0] }],
        spiegel: [{ mitte: [4, 1.5, 0], normale: [-1, 0, 1], offen: false }],
        augen: [{ mitte: [4, 1.5, 5], tor: 0 }],
      });
      expect(schwierigkeit(k).elemente).toBe(3);
    });

    it("Torsockel als Öffner: Leuchtstein und Tor als Arten, das Tor als Schritt", () => {
      const k = kammer({
        steine: [[4, 1.5, 4]],
        sockel: [{ mitte: [-4, 0.4, 4], tor: 0 }],
      });
      expect(schwierigkeit(k).elemente).toBe(3);
    });

    it("Lichtsockel speist das Auge: drei Arten, Tor und Lichtsockel als Schritte", () => {
      const k = kammer({
        steine: [[4, 1.5, 4]],
        // Höhe 0,5 statt 0,4: Das Auge (0,45) ragte sonst in den Boden (T246).
        sockel: [{ mitte: [-4, 0.5, 0], richtung: [1, 0, 0] }],
        augen: [{ mitte: [5, 0.5, 0], tor: 0 }],
      });
      expect(schwierigkeit(k).elemente).toBe(5);
    });

    it("ein Lichtsockel, den niemand braucht, zählt nur als Art", () => {
      const k = kammer({
        steine: [
          [4, 1.5, 4],
          [4, 1.5, 1],
        ],
        sockel: [
          { mitte: [-4, 0.4, 4], tor: 0 },
          { mitte: [-4, 0.4, 0], richtung: [1, 0, 0] },
        ],
      });
      // Tor und Leuchtstein als Arten, das Tor als Schritt; der Lichtsockel nicht.
      expect(schwierigkeit(k).elemente).toBe(3);
    });
  });

  it("Kammer ohne Muscheln ergibt Schwierigkeit null statt ungültiger Zahlen", () => {
    const leer: Kammer = {
      name: "Leer",
      raum: { min: v3(-2, 0, -2), max: v3(2, 2, 2) },
      start: v3(0, 1, 0),
      hindernisse: [],
    };
    expect(schwierigkeit(leer).wert).toBe(0);
  });
});
