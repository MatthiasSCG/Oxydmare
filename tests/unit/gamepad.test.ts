import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ABZUG_SCHWELLE,
  achse,
  betrag,
  Flanken,
  Gamepad,
  lageAus,
  RUHE,
  ruettelnFuer,
  stick,
  tastenAus,
  waehle,
  WIEDERHOLUNG,
  type PadDaten,
  type Taste,
} from "../../src/gamepad";
import { drehungAus, hebungAus, schubAus } from "../../src/eingabe";
import { gedrueckteKnoepfe, neueKnoepfe } from "../../src/gamepad";
import { STANDARD_PAD } from "../../src/belegung";
import { laenge } from "../../src/physik/vektor";
import { standardwerte } from "../../src/einstellungen";

const W = { totzone: 0.15, kennlinie: 1.5 };
const LINEAR = { totzone: 0.15, kennlinie: 1 };
const keine = { auf: false, ab: false };
const leer = new Set<string>();

/** Gamepad mit Standardbelegung; Achsen und gedrückte Tasten nach Wunsch. */
function pad(
  achsen: number[] = [0, 0, 0, 0],
  tasten: Record<number, number> = {},
  mapping = "standard",
): PadDaten {
  return {
    connected: true,
    mapping,
    axes: achsen,
    buttons: Array.from({ length: 17 }, (_, i) => ({
      pressed: (tasten[i] ?? 0) > 0.5,
      value: tasten[i] ?? 0,
    })),
  };
}

describe("Totzone und Kennlinie (F01-S09/AK3, AK10)", () => {
  it("F01-S09/AK3: innerhalb der Totzone geschieht nichts", () => {
    expect(betrag(0, 0.15, 1.5)).toBe(0);
    expect(betrag(0.15, 0.15, 1.5)).toBe(0);
    expect(betrag(0.1, 0.15, 1)).toBe(0);
  });

  it("stetig an der Grenze der Totzone: kein Sprung auf den Wert der Totzone", () => {
    expect(betrag(0.151, 0.15, 1)).toBeLessThan(0.002);
    expect(betrag(0.16, 0.15, 1.5)).toBeLessThan(0.01);
  });

  it("voll ausgelenkt immer voller Betrag, bei jeder Kennlinie (F01-S09/AK1)", () => {
    for (const k of [1, 1.5, 2, 3]) {
      expect(betrag(1, 0.15, k)).toBe(1);
      // Über 1 (manche Sticks melden schräg mehr als 1) bleibt es bei 1.
      expect(betrag(1.3, 0.15, k)).toBe(1);
    }
  });

  it("höhere Kennlinie gibt um die Mitte weniger Schub, steigt aber gleichmäßig", () => {
    expect(betrag(0.5, 0.15, 2)).toBeLessThan(betrag(0.5, 0.15, 1));
    let vorher = 0;
    for (let b = 0; b <= 1; b += 0.01) {
      const v = betrag(b, 0.15, 1.5);
      expect(v).toBeGreaterThanOrEqual(vorher);
      vorher = v;
    }
  });

  it("Randwerte der Regler: Totzone 0 und 0,5, Kennlinie 1 und 3", () => {
    expect(betrag(0.01, 0, 1)).toBeCloseTo(0.01, 9);
    expect(betrag(0.5, 0.5, 1)).toBe(0);
    expect(betrag(0.75, 0.5, 1)).toBeCloseTo(0.5, 9);
    expect(betrag(0.575, 0.15, 3)).toBeCloseTo(0.125, 9);
  });

  it("ungültige Werte (NaN, unendlich) bewegen nichts", () => {
    expect(betrag(Number.NaN, 0.15, 1.5)).toBe(0);
    expect(stick(Number.NaN, 0.5, W)).toEqual({ x: 0, y: 0 });
    expect(achse(Number.POSITIVE_INFINITY, W)).toBe(0);
  });

  it("kreisförmige Totzone: schräge Richtung bleibt erhalten", () => {
    const s = stick(0.6, -0.6, LINEAR);
    expect(s.x).toBeCloseTo(-s.y, 9);
    // Leichte Drift in beiden Achsen zugleich bleibt in der Totzone.
    expect(stick(0.1, 0.1, W)).toEqual({ x: 0, y: 0 });
  });
});

describe("Lage aus der Standardbelegung (F01-S09/AK1, AK2)", () => {
  it("linker Stick nach vorn (negativ) bedeutet vor", () => {
    const l = lageAus(pad([0, -1, 0, 0]), W);
    expect(l.vor).toBe(1);
    expect(l.seite).toBe(0);
    expect(lageAus(pad([1, 0, 0, 0]), W).seite).toBe(1);
    expect(lageAus(pad([0, 1, 0, 0]), W).vor).toBe(-1);
  });

  it("Ruhestellung mit leichter Drift ist Ruhe", () => {
    expect(lageAus(pad([0.08, -0.05, 0.1, 0.12]), W)).toEqual(RUHE);
  });

  it("RT taucht auf, LT ab, stufenlos; rechter Stick dreht", () => {
    const l = lageAus(pad([0, 0, 0.6, 0], { 6: 0.3, 7: 1 }), LINEAR);
    expect(l.auf).toBe(1);
    expect(l.ab).toBeGreaterThan(0.2);
    expect(l.ab).toBeLessThan(0.3);
    expect(l.drehen).toBeCloseTo((0.6 - 0.15) / 0.85, 9);
    expect(lageAus(pad([0, 0, 0, 0], { 7: ABZUG_SCHWELLE }), W).auf).toBe(0);
  });

  it("rechter Stick nach vorn (negativ) hebt, nach hinten senkt, stufenlos (T253)", () => {
    expect(lageAus(pad([0, 0, 0, -1]), W)).toEqual({ ...RUHE, heben: 1 });
    expect(lageAus(pad([0, 0, 0, 1]), W)).toEqual({ ...RUHE, heben: -1 });
    expect(lageAus(pad([0, 0, 0, -0.6]), LINEAR).heben).toBeCloseTo(
      (0.6 - 0.15) / 0.85,
      9,
    );
  });

  it("rechter Stick: je Achse eigene Totzone, Drehen hebt nicht mit (T253)", () => {
    // Leicht schräg gedreht: waagrecht voll, senkrecht unter der Totzone.
    const l = lageAus(pad([0, 0, 1, -0.14]), W);
    expect(l.drehen).toBe(1);
    expect(l.heben).toBe(0);
    // Genau auf der Totzone und knapp darüber (Randwerte).
    expect(lageAus(pad([0, 0, 0, -0.15]), W).heben).toBe(0);
    expect(lageAus(pad([0, 0, 0, -0.16]), W).heben).toBeGreaterThan(0);
    // Ungültige Werte des Geräts sind Ruhe.
    expect(lageAus(pad([0, 0, 0, NaN]), W)).toEqual(RUHE);
  });

  it("fehlende Achsen und Tasten gelten als Ruhe", () => {
    const p: PadDaten = { connected: true, mapping: "standard", axes: [], buttons: [] };
    expect(lageAus(p, W)).toEqual(RUHE);
    expect(tastenAus(p).size).toBe(0);
  });
});

describe("Tasten und Richtungen", () => {
  it("A, B, Ansicht, Menü und Steuerkreuz", () => {
    const t = tastenAus(pad([0, 0, 0, 0], { 0: 1, 1: 1, 8: 1, 9: 1, 12: 1, 15: 1 }));
    expect([...t].sort()).toEqual(["a", "ansicht", "b", "hoch", "menue", "rechts"]);
  });

  it("linker Stick zählt als Richtung nur deutlich ausgelenkt und nur in der stärkeren Achse", () => {
    expect([...tastenAus(pad([0, -0.5, 0, 0]))]).toEqual([]);
    expect([...tastenAus(pad([0, -0.9, 0, 0]))]).toEqual(["hoch"]);
    expect([...tastenAus(pad([0.7, 0.65, 0, 0]))]).toEqual(["rechts"]);
    expect([...tastenAus(pad([-0.62, 0.9, 0, 0]))]).toEqual(["runter"]);
  });
});

describe("Tastenflanken mit Wiederholung (F01-S09/AK4)", () => {
  const s = (...t: Taste[]) => new Set<Taste>(t);

  it("eine beim ersten Stand gehaltene Taste zählt erst nach dem Loslassen", () => {
    const f = new Flanken();
    expect(f.stand(s("a"), 0)).toEqual([]);
    expect(f.stand(s("a"), 1000)).toEqual([]);
    expect(f.stand(s(), 1100)).toEqual([]);
    expect(f.stand(s("a"), 1200)).toEqual(["a"]);
  });

  it("A meldet je Druck genau einmal, auch lange gehalten", () => {
    const f = new Flanken();
    f.stand(s(), 0);
    expect(f.stand(s("a"), 10)).toEqual(["a"]);
    for (let t = 20; t < 5000; t += 16) expect(f.stand(s("a"), t)).toEqual([]);
  });

  it("gehaltene Richtung wiederholt nach Pause gleichmäßig", () => {
    const f = new Flanken();
    f.stand(s(), 0);
    const meldungen: number[] = [];
    for (let t = 0; t <= 1000; t += 10)
      if (f.stand(s("runter"), t).length) meldungen.push(t);
    expect(meldungen[0]).toBe(0);
    expect(meldungen[1]).toBe(WIEDERHOLUNG.erste);
    expect(meldungen[2]! - meldungen[1]!).toBeGreaterThanOrEqual(WIEDERHOLUNG.danach);
    expect(meldungen[2]! - meldungen[1]!).toBeLessThan(WIEDERHOLUNG.danach + 10);
  });

  it("Dauerlast: bei 8 und bei 240 Bildern pro Sekunde gleich viele Wiederholungen", () => {
    const zaehle = (schritt: number) => {
      const f = new Flanken();
      f.stand(s(), 0);
      let n = 0;
      for (let t = 0; t <= 3000; t += schritt) n += f.stand(s("hoch"), t).length;
      return n;
    };
    const schnell = zaehle(1000 / 240);
    const langsam = zaehle(125);
    // Bei 8 Bildern je Sekunde fallen Wiederholungen auf Bildgrenzen; mehr
    // als je Bild eine gibt es nicht, weniger als die Hälfte auch nicht.
    expect(schnell).toBeGreaterThan(15);
    expect(langsam).toBeLessThanOrEqual(schnell);
    expect(langsam).toBeGreaterThan(schnell / 2);
  });

  it("Loslassen beendet die Wiederholung, erneutes Drücken meldet sofort", () => {
    const f = new Flanken();
    f.stand(s(), 0);
    f.stand(s("links"), 0);
    expect(f.stand(s(), 100)).toEqual([]);
    expect(f.stand(s(), 1000)).toEqual([]);
    expect(f.stand(s("links"), 1010)).toEqual(["links"]);
  });
});

describe("Wahl des Gamepads", () => {
  it("erstes verbundenes Gamepad mit Standardbelegung", () => {
    const a = pad([0, 0, 0, 0], {}, "");
    const b = pad();
    expect(waehle([null, a, b]).pad).toBe(b);
    expect(waehle([null, a]).pad).toBeNull();
    expect(waehle([null, a]).fremd).toBe(true);
    expect(waehle([{ ...b, connected: false }])).toEqual({ pad: null, fremd: false });
  });
});

describe("Zusammenwirken mit Tastatur (F01-S09/AK5)", () => {
  const lage = (l: Partial<typeof RUHE>) => ({ ...RUHE, ...l });

  it("Gamepad allein: Stick halb vor gibt halben Schub vor", () => {
    expect(schubAus(leer, keine, 0, lage({ vor: 0.5 })).z).toBeCloseTo(-0.5, 9);
    expect(schubAus(leer, keine, 0, lage({ seite: -1 })).x).toBeCloseTo(-1, 9);
    // Nach Drehung um 90° nach links führt „vor“ nach −x.
    expect(schubAus(leer, keine, Math.PI / 2, lage({ vor: 1 })).x).toBeCloseTo(-1, 9);
  });

  it("Gamepad und Taste zugleich sind nicht schneller als eines", () => {
    const s = schubAus(new Set(["KeyW"]), keine, 0, lage({ vor: 1, seite: 1 }));
    expect(laenge({ x: s.x, y: 0, z: s.z })).toBeCloseTo(1, 9);
    const y = schubAus(new Set(["Space"]), { auf: true, ab: false }, 0, lage({ auf: 1 }));
    expect(y.y).toBe(1);
  });

  it("Gegenrichtungen heben sich auf: Taste zurück, Stick voll vor", () => {
    expect(laenge(schubAus(new Set(["KeyS"]), keine, 0, lage({ vor: 1 })))).toBe(0);
    expect(schubAus(leer, keine, 0, lage({ auf: 1, ab: 1 })).y).toBe(0);
  });

  it("Drehung aus Stick und Taste zusammen begrenzt", () => {
    expect(drehungAus(leer, lage({ drehen: 0.4 }))).toBeCloseTo(0.4, 9);
    expect(drehungAus(new Set(["KeyE"]), lage({ drehen: 1 }))).toBe(1);
    expect(drehungAus(new Set(["KeyQ"]), lage({ drehen: 1 }))).toBe(0);
  });

  it("Heben aus dem Stick, umkehrbar (F01-S09/AK2, AK11)", () => {
    expect(hebungAus(lage({ heben: 0.4 }), false)).toBeCloseTo(0.4, 9);
    expect(hebungAus(lage({ heben: 0.4 }), true)).toBeCloseTo(-0.4, 9);
    expect(hebungAus(lage({ heben: -1 }), true)).toBe(1);
    expect(hebungAus(RUHE, true)).toBe(0);
    expect(Object.is(hebungAus(RUHE, true), -0)).toBe(false);
    expect(hebungAus(lage({ heben: 3 }), false)).toBe(1);
  });

  it("ohne Gamepad wie bisher", () => {
    expect(schubAus(new Set(["KeyW"]), keine, 0)).toEqual(
      schubAus(new Set(["KeyW"]), keine, 0, RUHE),
    );
  });
});

describe("Eigene Belegung des Gamepads (F01-S10/AK5, T261)", () => {
  it("Standardbelegung wie bisher", () => {
    const p = pad([0.5, -0.5, 0.4, -0.6], { 6: 0.3, 7: 1, 8: 1 });
    expect(lageAus(p, W, STANDARD_PAD)).toEqual(lageAus(p, W));
    expect(tastenAus(p, STANDARD_PAD)).toEqual(tastenAus(p));
  });

  it("auftauchen auf A, abtauchen auf RB: Knopf mit vollem Schub, Abzüge ohne Wirkung", () => {
    const b = { ...STANDARD_PAD, auf: 0, ab: 5 };
    expect(lageAus(pad([0, 0, 0, 0], { 0: 1 }), W, b).auf).toBe(1);
    expect(lageAus(pad([0, 0, 0, 0], { 5: 1 }), W, b).ab).toBe(1);
    const abzuege = lageAus(pad([0, 0, 0, 0], { 6: 1, 7: 1 }), W, b);
    expect(abzuege.auf).toBe(0);
    expect(abzuege.ab).toBe(0);
  });

  it("Abzug bleibt stufenlos, auch auf der anderen Aufgabe", () => {
    const b = { ...STANDARD_PAD, auf: 6, ab: 7 };
    const l = lageAus(pad([0, 0, 0, 0], { 6: 0.5 }), LINEAR, b);
    expect(l.auf).toBeGreaterThan(0.4);
    expect(l.auf).toBeLessThan(0.5);
    expect(l.ab).toBe(0);
  });

  it("getauschte Sticks: rechter Stick bewegt, linker dreht und hebt", () => {
    const b = { ...STANDARD_PAD, sticksTauschen: true };
    const l = lageAus(pad([1, 0, 0, -1]), W, b);
    expect(l.vor).toBe(1);
    expect(l.seite).toBe(0);
    expect(l.drehen).toBe(1);
    expect(l.heben).toBe(0);
    expect(lageAus(pad([0, -1, 0, 0]), W, b).heben).toBe(1);
  });

  it("Hilfe auf X: X meldet „ansicht“, die Ansicht-Taste nicht mehr", () => {
    const b = { ...STANDARD_PAD, hilfe: 2 };
    expect(tastenAus(pad([0, 0, 0, 0], { 2: 1 }), b)).toEqual(new Set(["ansicht"]));
    expect(tastenAus(pad([0, 0, 0, 0], { 8: 1 }), b)).toEqual(new Set());
  });

  it("der linke Stick wählt im Menü auch bei getauschten Sticks", () => {
    const b = { ...STANDARD_PAD, sticksTauschen: true };
    expect(tastenAus(pad([0, -1, 0, 0]), b)).toEqual(new Set(["hoch"]));
    expect(tastenAus(pad([0, 0, 0, -1]), b)).toEqual(new Set());
  });

  it("neu gedrückte Tasten", () => {
    expect([...gedrueckteKnoepfe(pad([0, 0, 0, 0], { 0: 1, 7: 0.9, 6: 0.2 }))]).toEqual([
      0, 7,
    ]);
    expect(neueKnoepfe(new Set([0]), new Set([0, 5, 3]))).toEqual([3, 5]);
    expect(neueKnoepfe(new Set([0, 5]), new Set([5]))).toEqual([]);
  });
});

describe("Abfrage des Browsers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("Abfangen beim Belegen: die nächste neue Taste statt einer Wirkung (F01-S10/AK5)", () => {
    let pads: (PadDaten | null)[] = [pad()];
    vi.stubGlobal("navigator", { getGamepads: () => pads });
    const g = new Gamepad(() => W);
    const tasten: Taste[] = [];
    const gefangen: number[] = [];
    g.beiTaste = (t) => void tasten.push(t);
    g.abfragen(0);
    // A drückt den Platz; im selben Bild beginnt das Abfangen.
    pads = [pad([0, 0, 0, 0], { 0: 1 })];
    g.beiTaste = (t) => {
      tasten.push(t);
      g.fange((k) => gefangen.push(k));
    };
    g.abfragen(16);
    g.beiTaste = (t) => void tasten.push(t);
    // A noch gehalten: kein Fang; dann B dazu: gefangen ist B, ohne Wirkung.
    g.abfragen(32);
    pads = [pad([0, 0, 0, 0], { 0: 1, 1: 1 })];
    g.abfragen(48);
    expect(gefangen).toEqual([1]);
    expect(tasten).toEqual(["a"]);
    // Nach dem Fang wirken gehaltene Tasten erst nach dem Loslassen.
    g.abfragen(64);
    pads = [pad()];
    g.abfragen(80);
    pads = [pad([0, 0, 0, 0], { 1: 1 })];
    g.abfragen(96);
    expect(tasten).toEqual(["a", "b"]);
    expect(gefangen).toEqual([1]);
  });

  it("Abfangen ohne neue Taste bleibt still; null beendet es", () => {
    const pads: (PadDaten | null)[] = [pad([0, 0, 0, 0], { 7: 1 })];
    vi.stubGlobal("navigator", { getGamepads: () => pads });
    const g = new Gamepad(() => W);
    const gefangen: number[] = [];
    g.abfragen(0);
    g.fange((k) => gefangen.push(k));
    g.abfragen(16);
    g.abfragen(32);
    g.fange(null);
    expect(gefangen).toEqual([]);
  });
  const kennwerte = () => {
    const w = standardwerte();
    return { totzone: w.gamepadTotzone, kennlinie: w.gamepadKennlinie };
  };

  it("ohne Gamepad-Schnittstelle oder bei gesperrtem Zugriff bleibt alles in Ruhe", () => {
    vi.stubGlobal("navigator", {});
    const g = new Gamepad(kennwerte);
    g.abfragen(0);
    expect(g.verbunden).toBe(false);
    vi.stubGlobal("navigator", {
      getGamepads: () => {
        throw new DOMException("gesperrt", "SecurityError");
      },
    });
    g.abfragen(16);
    expect(g.lage).toEqual(RUHE);
  });

  it("Verbinden und Trennen werden gemeldet; nach dem Trennen ruht die Lage", () => {
    let pads: (PadDaten | null)[] = [pad([0, -1, 0, 0])];
    vi.stubGlobal("navigator", { getGamepads: () => pads });
    const g = new Gamepad(kennwerte);
    const meldungen: boolean[] = [];
    g.beiVerbindung = (v) => meldungen.push(v);
    g.abfragen(0);
    expect(g.lage.vor).toBe(1);
    pads = [null];
    g.abfragen(16);
    expect(meldungen).toEqual([true, false]);
    expect(g.lage).toEqual(RUHE);
  });

  it("die Taste, mit der sich das Gamepad anmeldet, löst nichts aus", () => {
    let pads: (PadDaten | null)[] = [pad([0, 0, 0, 0], { 0: 1 })];
    vi.stubGlobal("navigator", { getGamepads: () => pads });
    const g = new Gamepad(kennwerte);
    const tasten: Taste[] = [];
    g.beiTaste = (t) => void tasten.push(t);
    g.abfragen(0);
    g.abfragen(16);
    pads = [pad()];
    g.abfragen(32);
    pads = [pad([0, 0, 0, 0], { 0: 1 })];
    g.abfragen(48);
    expect(tasten).toEqual(["a"]);
  });

  it("ein Gamepad ohne Standardbelegung wird erkannt, aber nicht genutzt", () => {
    vi.stubGlobal("navigator", { getGamepads: () => [pad([0, -1, 0, 0], {}, "")] });
    const g = new Gamepad(kennwerte);
    g.abfragen(0);
    expect(g.verbunden).toBe(false);
    expect(g.fremd).toBe(true);
    expect(g.lage).toEqual(RUHE);
  });

  it("Befund N6 (T266): A als Taste zum Auftauchen taucht nach einem Start mit A erst nach dem Loslassen", () => {
    let pads: (PadDaten | null)[] = [pad()];
    vi.stubGlobal("navigator", { getGamepads: () => pads });
    const g = new Gamepad(kennwerte);
    g.belegung = { ...g.belegung, auf: 0 };
    let imMenue = true;
    g.beiTaste = (t) => {
      // Das A startet das Spiel: ab jetzt kein Menü mehr.
      const war = imMenue;
      if (t === "a") imMenue = false;
      return war;
    };
    g.abfragen(0);
    pads = [pad([0, 0, 0, 0], { 0: 1 })];
    g.abfragen(16);
    expect(g.lage.auf).toBe(0);
    g.abfragen(32);
    expect(g.lage.auf).toBe(0);
    // Loslassen, erneut drücken: im Spiel taucht A auf.
    pads = [pad()];
    g.abfragen(48);
    pads = [pad([0, 0, 0, 0], { 0: 1 })];
    g.abfragen(64);
    expect(g.lage.auf).toBe(1);
    // A im Spiel ohne Menü sperrt nichts: gehalten taucht es weiter.
    g.abfragen(80);
    expect(g.lage.auf).toBe(1);
  });

  it("Standardwerte der Einstellungen liegen im erlaubten Bereich", () => {
    const k = kennwerte();
    expect(k.totzone).toBeGreaterThan(0);
    expect(k.kennlinie).toBeGreaterThanOrEqual(1);
  });
});

describe("Vibration (F01-S09/AK9)", () => {
  afterEach(() => vi.unstubAllGlobals());
  const kennwerte = () => ({ totzone: 0.15, kennlinie: 1.5 });

  it("rüttelt beim Öffnen leicht, beim Paar deutlicher, bei der Lösung am stärksten; nie beim Fehlgriff", () => {
    const o = ruettelnFuer("geoeffnet")!;
    const p = ruettelnFuer("paar")!;
    const l = ruettelnFuer("geloest")!;
    expect(o.duration).toBeLessThan(p.duration);
    expect(p.duration).toBeLessThan(l.duration);
    for (const r of [o, p, l]) {
      expect(r.strongMagnitude).toBeLessThanOrEqual(1);
      expect(r.weakMagnitude).toBeLessThanOrEqual(1);
    }
    expect(ruettelnFuer("fehlgriff")).toBeNull();
    expect(ruettelnFuer("keine")).toBeNull();
  });

  it("nutzt die Vibration des Geräts, ohne sie bleibt alles still", () => {
    const aufrufe: unknown[] = [];
    const mit = {
      ...pad(),
      vibrationActuator: {
        playEffect: (art: string, w: unknown) => {
          aufrufe.push([art, w]);
          return Promise.resolve("complete");
        },
      },
    };
    vi.stubGlobal("navigator", { getGamepads: () => [mit] });
    const g = new Gamepad(kennwerte);
    expect(g.ruetteln(ruettelnFuer("paar")!)).toBe(false);
    g.abfragen(0);
    expect(g.ruetteln(ruettelnFuer("paar")!)).toBe(true);
    expect(aufrufe).toEqual([["dual-rumble", ruettelnFuer("paar")]]);
    vi.stubGlobal("navigator", { getGamepads: () => [pad()] });
    g.abfragen(16);
    expect(g.ruetteln(ruettelnFuer("paar")!)).toBe(false);
  });

  it("Fehler des Browsers beim Rütteln bleiben ohne Folgen", async () => {
    const wirft = {
      ...pad(),
      vibrationActuator: {
        playEffect: () => {
          throw new Error("nicht erlaubt");
        },
      },
    };
    const lehntAb = {
      ...pad(),
      vibrationActuator: { playEffect: () => Promise.reject(new Error("abgelehnt")) },
    };
    vi.stubGlobal("navigator", { getGamepads: () => [wirft] });
    const g = new Gamepad(kennwerte);
    g.abfragen(0);
    expect(g.ruetteln(ruettelnFuer("geloest")!)).toBe(false);
    vi.stubGlobal("navigator", { getGamepads: () => [lehntAb] });
    g.abfragen(16);
    expect(g.ruetteln(ruettelnFuer("geloest")!)).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
  });
});
