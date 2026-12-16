// Selbstprüfung der Testhilfe für Zufallskammern (T106, Maßnahme M23):
// Eine Hilfe, die verspricht, den Rahmen zu variieren, muss das auch tun.
import { describe, expect, it } from "vitest";
import { PERLE_RADIUS } from "../../src/welt/testkammer";
import { erreichbarkeit, RASTER_FEIN, RASTER_GROB } from "../../src/welt/erreichbarkeit";
import {
  einbahnkammer,
  lichtsteinkammer,
  wechselkammer,
  zufallskammer,
  zufallsquelle,
} from "./hilfen/zufallskammer";

const kammern = Array.from({ length: 30 }, (_, i) =>
  zufallskammer(i + 1, { rahmen: true }),
);

/** Liegt w auf einem Vielfachen der Rasterweite s? */
const aufRaster = (w: number, s: number) => Math.abs(w / s - Math.round(w / s)) < 1e-9;

describe("Zufallskammern mit variablem Rahmen (T106)", () => {
  it("Raummaße und Raumursprung wechseln und liegen nicht auf den Rastern", () => {
    const breiten = new Set(kammern.map((k) => (k.raum.max.x - k.raum.min.x).toFixed(3)));
    const ursprung = new Set(kammern.map((k) => k.raum.min.z.toFixed(3)));
    expect(breiten.size).toBe(kammern.length);
    expect(ursprung.size).toBe(kammern.length);
    for (const k of kammern)
      for (const a of ["x", "y", "z"] as const) {
        const mass = k.raum.max[a] - k.raum.min[a];
        expect(aufRaster(mass, RASTER_GROB) && aufRaster(mass, RASTER_FEIN), k.name).toBe(
          false,
        );
      }
  });

  it("der Start liegt immer im Raum mit Platz für die Perle, am Rand dicht an Decke und Rückwand", () => {
    for (let saat = 1; saat <= 30; saat++)
      for (const startAmRand of [false, true]) {
        const k = zufallskammer(saat, { rahmen: true, startAmRand });
        for (const a of ["x", "y", "z"] as const) {
          expect(k.start[a] - k.raum.min[a], k.name).toBeGreaterThanOrEqual(PERLE_RADIUS);
          expect(k.raum.max[a] - k.start[a], k.name).toBeGreaterThanOrEqual(PERLE_RADIUS);
        }
        if (startAmRand) {
          expect(k.raum.max.y - k.start.y).toBeLessThan(0.8);
          expect(k.raum.max.z - k.start.z).toBeLessThan(0.8);
        }
      }
  });

  it("gleiche Saat ergibt dieselbe Kammer, ohne Rahmen den festen Raum", () => {
    expect(zufallskammer(5, { rahmen: true })).toEqual(
      zufallskammer(5, { rahmen: true }),
    );
    expect(zufallskammer(5).raum).toEqual(zufallskammer(9).raum);
    const z = zufallsquelle(3);
    const werte = Array.from({ length: 1000 }, z);
    expect(Math.min(...werte)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...werte)).toBeLessThan(1);
  });

  it("Aussperrprüfung mit Einbahnweg in wechselndem Rahmen (Befund M5, Phase 7)", () => {
    let aussagekraeftig = 0;
    for (let saat = 1; saat <= 10; saat++) {
      const { kammer, trennwand } = einbahnkammer(saat, false);
      const e = erreichbarkeit(kammer);
      const erreichbar = (vorn: boolean) =>
        kammer.muscheln!.filter(
          (m, i) => !e.muscheln.includes(i) && m.pos.z > trennwand === vorn,
        ).length;
      // Nur aussagekräftig, wenn vorn und hinten etwas erreichbar ist.
      if (erreichbar(true) > 0 && erreichbar(false) > 0) {
        aussagekraeftig++;
        expect(e.aussperrungen, kammer.name).toBeGreaterThanOrEqual(erreichbar(true));
      }
      // Mit offener Tür als Rückweg: nie ausgesperrt.
      const mit = einbahnkammer(saat, true).kammer;
      expect(erreichbarkeit(mit).aussperrungen, mit.name).toBe(0);
    }
    expect(aussagekraeftig).toBeGreaterThanOrEqual(6);
  }, 60_000);

  it("Wechselschalter in wechselndem Rahmen: Aussperren erkannt, sonst keines (T127)", () => {
    for (let saat = 1; saat <= 6; saat++) {
      const aus = wechselkammer(saat, true);
      // Selbstprüfung: Nach dem Freihalten bleiben Zufallshindernisse übrig (acht Wandteile).
      expect(aus.hindernisse.length - 8, aus.name).toBeGreaterThanOrEqual(8);
      const e = erreichbarkeit(aus);
      expect(e.muscheln, aus.name).toEqual([]);
      expect(e.offeneTore, aus.name).toEqual([0, 1, 2]);
      expect(e.aussperrungen, aus.name).toBe(2);
      const sicher = wechselkammer(saat, false);
      const f = erreichbarkeit(sicher);
      expect(f.muscheln, sicher.name).toEqual([]);
      expect(f.aussperrungen, sicher.name).toBe(0);
    }
  }, 60_000);

  it("Spiegel und Leuchtsteine in wechselndem Rahmen: Aussperren erkannt, sonst keines (T142)", () => {
    for (let saat = 1; saat <= 6; saat++) {
      const sicher = lichtsteinkammer(saat, false);
      // Selbstprüfung: Nach dem Freihalten bleiben Zufallshindernisse übrig (drei Wandteile).
      expect(sicher.hindernisse.length - 3, sicher.name).toBeGreaterThanOrEqual(8);
      const e = erreichbarkeit(sicher);
      expect(e, sicher.name).toMatchObject({
        muscheln: [],
        offeneTore: [0],
        steine: [],
        sockel: [],
        aussperrungen: 0,
      });
      const aus = lichtsteinkammer(saat, true);
      const f = erreichbarkeit(aus);
      expect(f, aus.name).toMatchObject({ muscheln: [], offeneTore: [0], sockel: [] });
      expect(f.aussperrungen, aus.name).toBe(2);
    }
  }, 60_000);

  it("Inhalt bleibt im Raum: Muscheln, Schalter und Tor", () => {
    for (const k of kammern) {
      const im = (p: { x: number; y: number; z: number }) =>
        (["x", "y", "z"] as const).every(
          (a) => p[a] >= k.raum.min[a] && p[a] <= k.raum.max[a],
        );
      for (const m of [...k.muscheln!, ...k.schalter!])
        expect(im(m.pos), k.name).toBe(true);
      expect(im(k.tore![0]!.bereich.min) && im(k.tore![0]!.bereich.max), k.name).toBe(
        true,
      );
    }
  });
});
