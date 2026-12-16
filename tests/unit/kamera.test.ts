import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  folgeBewegung,
  freierAbstand,
  fuehreKamera,
  kamerarichtung,
  NEIGUNG,
  neigungsversatz,
  neueKamera,
  strahlQuader,
  winkeldifferenz,
  type KameraWerte,
} from "../../src/kamera";
import type { Welt } from "../../src/physik/kollision";
import { abstand, minus, normiert, v3, type V3 } from "../../src/physik/vektor";

const GRAD = Math.PI / 180;
const werte: KameraWerte = { abstand: 7, neigung: 22, nachlauf: 5, ruhig: false };
const leer: Welt = {
  raum: { min: v3(-50, 0, -50), max: v3(50, 50, 50) },
  hindernisse: [],
};

function laufe(
  fps: number,
  sekunden: number,
  ziel: (t: number) => V3,
  gier = 0,
  welt = leer,
  w = werte,
) {
  const z = neueKamera(ziel(0), gier, w.abstand);
  let e = fuehreKamera(z, ziel(0), gier, w, welt, 0);
  const n = Math.round(fps * sekunden);
  for (let i = 1; i <= n; i++) e = fuehreKamera(z, ziel(i / fps), gier, w, welt, 1 / fps);
  return { z, e };
}

describe("Orientierung durch die Kamera (F01-S05)", () => {
  it("F01-S05/AK1: folgt weich und unabhängig von der Bildrate", () => {
    // Perle springt um 5 Einheiten; die Kamera folgt allmählich.
    const ziel = (t: number) => (t > 0 ? v3(0, 2, -5) : v3(0, 2, 0));
    const kurz = laufe(60, 0.1, ziel);
    expect(kurz.z.fokus.z).toBeGreaterThan(-5 * 0.5);
    const a = laufe(30, 1, ziel).e.position;
    const b = laufe(144, 1, ziel).e.position;
    expect(abstand(a, b)).toBeLessThan(0.02);
  });

  it("F01-S05/AK2: Blick ganz gehoben, Perle am Boden: Kamera bleibt über dem Boden (T253)", () => {
    const welt: Welt = {
      raum: { min: v3(-5, 0, -5), max: v3(5, 5, 5) },
      hindernisse: [],
    };
    const unten = { ...werte, neigung: NEIGUNG.min };
    const { e } = laufe(60, 2, () => v3(0, 0.5, 0), 0, welt, unten);
    expect(e.position.y).toBeGreaterThanOrEqual(0.35 - 1e-9);
    // Die Kamera steht hinter der Perle und blickt auf sie.
    expect(e.position.z).toBeGreaterThan(0);
    expect(abstand(e.blickziel, v3(0, 0.5, 0))).toBeLessThan(1e-6);
    // Ganz gesenkt: Die Kamera stößt an die Decke, nicht durch sie.
    const oben = { ...werte, neigung: NEIGUNG.max };
    const o = laufe(60, 2, () => v3(0, 4.5, 0), 0, welt, oben).e;
    expect(o.position.y).toBeLessThanOrEqual(5 - 0.35 + 1e-9);
  });

  it("F01-S05/AK2: Kamera bleibt in der Kammer, auch wenn die Perle an der Wand ist", () => {
    const welt: Welt = {
      raum: { min: v3(-5, 0, -5), max: v3(5, 5, 5) },
      hindernisse: [],
    };
    const { e } = laufe(60, 2, () => v3(0, 1, 4.5), 0, welt);
    expect(e.position.z).toBeLessThanOrEqual(5 - 0.35 + 1e-9);
    expect(e.position.y).toBeLessThanOrEqual(5 - 0.35 + 1e-9);
  });

  it("F01-S05/AK2: rückt vor ein Hindernis, damit die Perle sichtbar bleibt", () => {
    // Wand zwischen Perle (z = 0) und Wunschposition der Kamera (z ≈ +6,5)
    const welt: Welt = {
      raum: leer.raum,
      hindernisse: [{ min: v3(-10, 0, 3), max: v3(10, 20, 3.5) }],
    };
    const { e } = laufe(60, 2, () => v3(0, 2, 0), 0, welt);
    expect(e.position.z).toBeLessThan(3 - 0.35 + 1e-9);
    // Sichtlinie von der Kamera zur Perle schneidet kein Hindernis.
    const d = normiert(minus(e.blickziel, e.position));
    const t = strahlQuader(e.position, d, welt.hindernisse[0]!);
    expect(t === null || t > abstand(e.position, e.blickziel)).toBe(true);
  });

  it("F01-S05/AK3, F05-S03/AK1: Kamera kippt nicht seitlich", () => {
    for (const gier of [0, 1, 2.5, -2]) {
      const { e } = laufe(60, 1, (t) => v3(t * 3, 2 + t, -t * 2), gier);
      const kam = new THREE.PerspectiveCamera();
      kam.position.set(e.position.x, e.position.y, e.position.z);
      kam.lookAt(e.blickziel.x, e.blickziel.y, e.blickziel.z);
      const rechts = new THREE.Vector3(1, 0, 0).applyQuaternion(kam.quaternion);
      expect(Math.abs(rechts.y)).toBeLessThan(1e-9);
    }
  });

  it("F01-S05/AK4: Blickrichtung folgt einer geänderten Gier weich", () => {
    const z = neueKamera(v3(0, 2, 0), 0, 7);
    fuehreKamera(z, v3(0, 2, 0), Math.PI / 2, werte, leer, 1 / 60);
    expect(z.gier).toBeGreaterThan(0);
    expect(z.gier).toBeLessThan(Math.PI / 4);
    for (let i = 0; i < 120; i++)
      fuehreKamera(z, v3(0, 2, 0), Math.PI / 2, werte, leer, 1 / 60);
    expect(z.gier).toBeCloseTo(Math.PI / 2, 3);
  });

  it("F01-S05/AK5: Blickrichtung folgt auf Wunsch der Bewegung", () => {
    let gier = 0;
    for (let i = 0; i < 300; i++) gier = folgeBewegung(gier, v3(-5, 0, 0), 1 / 60);
    // Bewegung nach −x entspricht Gier +90°
    expect(gier).toBeGreaterThan(Math.PI / 4);
  });

  it("folgt nicht, wenn die Perle auf die Kamera zu fährt oder langsam ist", () => {
    expect(folgeBewegung(0, v3(0, 0, 5), 1)).toBe(0);
    expect(folgeBewegung(0, v3(-0.5, 0, 0), 1)).toBe(0);
  });

  it("Ruhige Kamera folgt langsamer", () => {
    const ziel = (t: number) => (t > 0 ? v3(0, 2, -5) : v3(0, 2, 0));
    const normal = laufe(60, 0.3, ziel).z.fokus.z;
    const ruhig = laufe(60, 0.3, ziel, 0, leer, { ...werte, ruhig: true }).z.fokus.z;
    expect(ruhig).toBeGreaterThan(normal);
  });
});

describe("Hilfsfunktionen der Kamera", () => {
  it("Winkeldifferenz nimmt den kurzen Weg", () => {
    expect(winkeldifferenz(3, -3)).toBeCloseTo(2 * Math.PI - 6, 9);
    expect(winkeldifferenz(0, 1)).toBeCloseTo(1, 9);
  });

  it("Kamerarichtung bei Gier 0 zeigt nach hinten (+z) und nach oben", () => {
    const d = kamerarichtung(0, 30);
    expect(d.z).toBeGreaterThan(0);
    expect(d.y).toBeCloseTo(0.5, 9);
  });

  it("Neigung an den Grenzen: von unten bis −25°, von oben bis 80° (T253)", () => {
    const g = (grad: number) => Math.sin(grad * GRAD);
    expect(kamerarichtung(0, -25).y).toBeCloseTo(g(-25), 9);
    expect(kamerarichtung(0, -90).y).toBeCloseTo(g(NEIGUNG.min), 9);
    expect(kamerarichtung(0, 80).y).toBeCloseTo(g(80), 9);
    expect(kamerarichtung(0, 200).y).toBeCloseTo(g(NEIGUNG.max), 9);
    // Auch an der oberen Grenze bleibt eine waagrechte Richtung: „oben“ im
    // Bild ist bestimmt, die Kamera kippt nicht (F01-S05/AK3).
    const d = kamerarichtung(1, 200);
    expect(Math.hypot(d.x, d.z)).toBeGreaterThan(0.15);
  });

  it("Versatz zur Grundneigung bleibt in den Grenzen, bei jeder Grundneigung (T253)", () => {
    for (const grund of [0, 22, 70]) {
      expect(grund + neigungsversatz(-1000, grund)).toBe(NEIGUNG.min);
      expect(grund + neigungsversatz(1000, grund)).toBe(NEIGUNG.max);
      expect(neigungsversatz(5, grund)).toBe(5);
    }
    expect(neigungsversatz(NaN, 22)).toBe(0);
    // Dauerlast: 10 Minuten Stick gegen die Grenze, danach wirkt die
    // Gegenrichtung sofort.
    let v = 0;
    for (let i = 0; i < 36000; i++) v = neigungsversatz(v - 60 / 60, 22);
    expect(22 + v).toBe(NEIGUNG.min);
    v = neigungsversatz(v + 1, 22);
    expect(22 + v).toBe(NEIGUNG.min + 1);
  });

  it("freier Abstand misst bis zum Hindernis abzüglich Rand", () => {
    const welt: Welt = {
      raum: leer.raum,
      hindernisse: [{ min: v3(-1, -1, 4), max: v3(1, 1, 5) }],
    };
    expect(freierAbstand(v3(0, 0, 0), v3(0, 0, 1), welt)).toBeCloseTo(4 - 0.35, 9);
  });
});

describe("Kamera bei schneller Fahrt und beim Drehen (Befunde M3, M4 der Prüfung Phase 1)", () => {
  const saeule: Welt = {
    raum: leer.raum,
    hindernisse: [{ min: v3(-1, 0, -1), max: v3(1, 20, 1) }],
  };

  it("F01-S05/AK2: Perle bleibt bei 12 E/s um eine Säulenecke sichtbar", () => {
    // Szenario aus der Prüfung: Säule der Testkammer, Blick fest nach −x.
    // Die Perle fährt nach −x und biegt eng hinter der Säule nach −z ab.
    const s = { min: v3(-8, 0, -8), max: v3(-6.4, 10, -6.4) };
    const welt: Welt = {
      raum: { min: v3(-16, 0, -16), max: v3(16, 10, 16) },
      hindernisse: [s],
    };
    let p = v3(0, 2, -5.9);
    const z = neueKamera(p, Math.PI / 2, werte.abstand);
    let verdeckt = 0;
    for (let i = 0; i < 120 && p.z > -14; i++) {
      p =
        p.x > -8.5
          ? v3(Math.max(-8.5, p.x - 12 / 60), 2, p.z)
          : v3(p.x, 2, p.z - 12 / 60);
      const e = fuehreKamera(z, p, Math.PI / 2, werte, welt, 1 / 60);
      const l = abstand(e.position, p);
      const t = strahlQuader(e.position, normiert(minus(p, e.position)), s);
      // Sichtlinie zum Rand der Perle (Radius 0,5) darf nicht durch die Säule gehen.
      if (t !== null && t < l - 0.5) verdeckt++;
    }
    expect(verdeckt).toBe(0);
  });

  it("F05-S03/AK1: beim Drehen hinter eine Säule rückt die Kamera ohne großen Sprung heran", () => {
    // Perle steht neben der Säule, die Blickrichtung dreht mit 100°/s herum.
    const perle = v3(0, 2, 2.5);
    let gier = Math.PI;
    const z = neueKamera(perle, gier, werte.abstand);
    let groessterSprung = 0;
    let vorher = fuehreKamera(z, perle, gier, werte, saeule, 1 / 60).position;
    for (let i = 0; i < 240; i++) {
      gier -= (100 * Math.PI) / 180 / 60;
      const e = fuehreKamera(z, perle, gier, werte, saeule, 1 / 60);
      groessterSprung = Math.max(groessterSprung, abstand(e.position, vorher));
      vorher = e.position;
    }
    // Ohne Vorausschau sprang die Kamera in einem Bild um mehrere Einheiten.
    expect(groessterSprung).toBeLessThan(1);
  });
});
