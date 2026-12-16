import { describe, expect, it } from "vitest";
import {
  HOECHSTE_REFLEXIONEN,
  reflektiere,
  spiegelNormale,
  verfolgeStrahl,
  type Strahlwelt,
} from "../../src/physik/strahl";
import { abstand, normiert, v3 } from "../../src/physik/vektor";

const raum = { min: v3(-10, 0, -10), max: v3(10, 10, 10) };
const leer: Strahlwelt = { raum, hindernisse: [], spiegel: [] };
const nah = (a: { x: number; y: number; z: number }, b: typeof a) => abstand(a, b) < 1e-6;

describe("Spike Lichtstrahl mit Spiegeln (T072)", () => {
  it("läuft gerade bis zur Kammerwand", () => {
    const w = verfolgeStrahl(v3(0, 5, 0), v3(1, 0, 0), leer);
    expect(w.ende).toEqual({ art: "raum" });
    expect(nah(w.punkte[1]!, v3(10, 5, 0))).toBe(true);
  });

  it("wird am Spiegel um 90 Grad umgelenkt und trifft das Ziel", () => {
    const w = verfolgeStrahl(v3(-8, 5, 0), v3(1, 0, 0), {
      ...leer,
      spiegel: [{ mitte: v3(0, 5, 0), normale: v3(-1, 0, 1), radius: 0.8 }],
      ziele: [{ mitte: v3(0, 5, 6), radius: 0.5 }],
    });
    expect(w.spiegel).toEqual([0]);
    expect(w.ende).toEqual({ art: "ziel", index: 0 });
    expect(nah(w.punkte[1]!, v3(0, 5, 0))).toBe(true);
  });

  it("kann in der Senkrechten umgelenkt werden (dreidimensional)", () => {
    const w = verfolgeStrahl(v3(-8, 2, 0), v3(1, 0, 0), {
      ...leer,
      spiegel: [{ mitte: v3(0, 2, 0), normale: v3(-1, 1, 0), radius: 0.8 }],
      ziele: [{ mitte: v3(0, 8, 0), radius: 0.5 }],
    });
    expect(w.ende).toEqual({ art: "ziel", index: 0 });
  });

  it("Hindernis und Perle unterbrechen den Strahl", () => {
    const ziele = [{ mitte: v3(8, 5, 0), radius: 0.5 }];
    const hinter = verfolgeStrahl(v3(-8, 5, 0), v3(1, 0, 0), {
      ...leer,
      ziele,
      hindernisse: [{ min: v3(0, 0, -1), max: v3(1, 10, 1) }],
    });
    expect(hinter.ende).toEqual({ art: "hindernis", index: 0 });
    const perle = verfolgeStrahl(v3(-8, 5, 0), v3(1, 0, 0), {
      ...leer,
      ziele,
      kugeln: [{ mitte: v3(0, 5.3, 0), radius: 0.5 }],
    });
    expect(perle.ende).toEqual({ art: "kugel", index: 0 });
  });

  it("verfehlt einen Spiegel knapp außerhalb seines Radius", () => {
    const w = verfolgeStrahl(v3(-8, 5.81, 0), v3(1, 0, 0), {
      ...leer,
      spiegel: [{ mitte: v3(0, 5, 0), normale: v3(-1, 0, 1), radius: 0.8 }],
    });
    expect(w.spiegel).toEqual([]);
  });

  it("streift eine Hinderniskante, ohne Fehler oder Durchschlupf", () => {
    // Strahl genau auf Höhe der Oberkante: gilt als Treffer, nie als Lücke.
    const w = verfolgeStrahl(v3(-8, 2, 0), v3(1, 0, 0), {
      ...leer,
      hindernisse: [{ min: v3(0, 0, -1), max: v3(1, 2, 1) }],
    });
    expect(w.ende.art).toBe("hindernis");
  });

  it("zwei gegenüberstehende Spiegel: Endlosschleife wird begrenzt", () => {
    const w = verfolgeStrahl(v3(0, 5, 0), v3(1, 0, 0), {
      ...leer,
      spiegel: [
        { mitte: v3(4, 5, 0), normale: v3(-1, 0, 0), radius: 1 },
        { mitte: v3(-4, 5, 0), normale: v3(1, 0, 0), radius: 1 },
      ],
    });
    expect(w.ende).toEqual({ art: "zu viele Reflexionen" });
    expect(w.spiegel).toHaveLength(HOECHSTE_REFLEXIONEN + 1);
  });

  it("spiegelt auch auf der Rückseite (Befund N7, Phase 5)", () => {
    // Normale zeigt vom Strahl weg; trotzdem Umlenkung nach +z.
    const w = verfolgeStrahl(v3(-8, 5, 0), v3(1, 0, 0), {
      ...leer,
      spiegel: [{ mitte: v3(0, 5, 0), normale: v3(1, 0, -1), radius: 0.8 }],
      ziele: [{ mitte: v3(0, 5, 6), radius: 0.5 }],
    });
    expect(w.ende).toEqual({ art: "ziel", index: 0 });
  });

  it("ein Strahl ohne Richtung ergibt einen leeren Weg statt ungültiger Zahlen", () => {
    const w = verfolgeStrahl(v3(0, 5, 0), v3(0, 0, 0), leer);
    expect(w.punkte).toEqual([v3(0, 5, 0)]);
    expect(w.spiegel).toEqual([]);
  });

  it("Reflexion erhält den Betrag, Drehstellungen ergeben acht Richtungen", () => {
    const r = reflektiere(normiert(v3(1, 0.3, 0.2)), v3(0, 0, 1));
    expect(Math.hypot(r.x, r.y, r.z)).toBeCloseTo(1, 12);
    expect(spiegelNormale(2).x).toBeCloseTo(1, 12);
    expect(nah(spiegelNormale(8), spiegelNormale(0))).toBe(true);
  });

  it("Rechenzeit: 50 Hindernisse, 10 Spiegel, ein Strahl unter 0,05 ms", () => {
    const hindernisse = Array.from({ length: 50 }, (_, i) => ({
      min: v3(-9 + (i % 10) * 1.8, 0, -9 + Math.floor(i / 10) * 3.6),
      max: v3(-8.6 + (i % 10) * 1.8, 1, -8.6 + Math.floor(i / 10) * 3.6),
    }));
    const spiegel = Array.from({ length: 10 }, (_, i) => ({
      mitte: v3(-8 + i * 1.7, 5, (i % 2) * 4 - 2),
      normale: spiegelNormale(i),
      radius: 0.8,
    }));
    const w: Strahlwelt = { raum, hindernisse, spiegel };
    const n = 5000;
    const beginn = performance.now();
    for (let i = 0; i < n; i++) verfolgeStrahl(v3(-9.5, 5, -2), v3(1, 0, 0.3), w);
    const jeStrahl = (performance.now() - beginn) / n;
    expect(jeStrahl).toBeLessThan(0.05);
  });
});
