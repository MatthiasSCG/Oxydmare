import { describe, expect, it } from "vitest";
import { standardwerte } from "../../src/einstellungen";
import {
  beschleunige,
  bewegeFrei,
  neuePerle,
  ohneAntrieb,
  type Antrieb,
  type PerleZustand,
} from "../../src/physik/perle";
import { Takt } from "../../src/physik/takt";
import { abstand, laenge, v3 } from "../../src/physik/vektor";

const werte = standardwerte();

/** Simuliert `sekunden` Echtzeit bei `fps` Bildern pro Sekunde. */
function simuliere(
  z: PerleZustand,
  sekunden: number,
  fps: number,
  antrieb: (t: number) => Antrieb,
): void {
  const takt = new Takt();
  let t = 0;
  const bilder = Math.round(sekunden * fps);
  for (let i = 0; i < bilder; i++) {
    takt.vorruecken(1 / fps, (dt) => {
      beschleunige(z, antrieb(t), werte, dt);
      bewegeFrei(z, dt);
      t += dt;
    });
  }
}

const vorwaerts = (): Antrieb => ({ schub: v3(0, 0, -1), stoss: v3() });

describe("Bewegungsmodell der Perle (F01-S01)", () => {
  it("F01-S01/AK1: bewegt sich in allen drei Raumrichtungen", () => {
    for (const richtung of [v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), v3(-1, -1, -1)]) {
      const z = neuePerle(v3());
      simuliere(z, 0.5, 60, () => ({ schub: richtung, stoss: v3() }));
      for (const achse of ["x", "y", "z"] as const) {
        expect(Math.sign(z.pos[achse])).toBe(Math.sign(richtung[achse]));
      }
    }
  });

  it("F01-S01/AK2: beschleunigt allmählich statt schlagartig", () => {
    const z = neuePerle(v3());
    const tempi: number[] = [];
    for (let i = 0; i < 6; i++) {
      simuliere(z, 0.1, 60, vorwaerts);
      tempi.push(laenge(z.vel));
    }
    // Geschwindigkeit steigt stetig, nach 0,1 s ist sie weit unter der Endgeschwindigkeit.
    for (let i = 1; i < tempi.length; i++)
      expect(tempi[i]).toBeGreaterThan(tempi[i - 1]!);
    const endtempo = werte.beschleunigung / werte.widerstand;
    expect(tempi[0]).toBeLessThan(0.2 * endtempo);
  });

  it("F01-S01/AK2: bremst allmählich statt schlagartig", () => {
    const z = neuePerle(v3());
    z.vel = v3(0, 0, -6);
    simuliere(z, 0.1, 60, ohneAntrieb);
    expect(laenge(z.vel)).toBeGreaterThan(5);
  });

  it("F01-S01/AK3: kommt ohne Eingabe sanft zur Ruhe", () => {
    const z = neuePerle(v3());
    z.vel = v3(4, 0, 3);
    simuliere(z, 1, 60, ohneAntrieb);
    expect(laenge(z.vel)).toBeLessThan(5 * 0.5);
    simuliere(z, 10, 60, ohneAntrieb);
    expect(laenge(z.vel)).toBe(0);
    // Der Bremsweg ist endlich: v0 / Widerstand.
    expect(abstand(z.pos, v3())).toBeCloseTo(5 / werte.widerstand, 1);
  });

  it("F01-S01/AK4: steigt oder sinkt ohne Eingabe nicht (neutraler Auftrieb)", () => {
    const z = neuePerle(v3(0, 3, 0));
    simuliere(z, 30, 60, ohneAntrieb);
    expect(z.pos.y).toBe(3);
    z.vel = v3(5, 0, 0);
    simuliere(z, 10, 60, ohneAntrieb);
    expect(z.pos.y).toBe(3);
  });

  it("F01-S01/AK5: gleiches Verhalten bei 30, 60 und 144 Bildern pro Sekunde", () => {
    const ergebnisse = [30, 60, 144].map((fps) => {
      const z = neuePerle(v3());
      simuliere(z, 3, fps, (t) =>
        t < 1.5 ? { schub: v3(1, 0, -1), stoss: v3() } : ohneAntrieb(),
      );
      return z.pos;
    });
    for (const p of ergebnisse.slice(1)) {
      expect(abstand(p, ergebnisse[0]!)).toBeLessThan(0.05);
    }
  });

  it("F01-S01/AK5: Zeigerstoß wirkt unabhängig von der Aufteilung auf Bilder", () => {
    // Gleiche Gesamtbewegung des Zeigers, einmal in einem, einmal in zehn Stößen.
    const a = neuePerle(v3());
    const b = neuePerle(v3());
    beschleunige(a, { schub: v3(), stoss: v3(0, 0, -3) }, werte, 1 / 120);
    for (let i = 0; i < 10; i++) {
      beschleunige(b, { schub: v3(), stoss: v3(0, 0, -0.3) }, werte, 0);
    }
    beschleunige(b, ohneAntrieb(), werte, 1 / 120);
    expect(a.vel.z).toBeCloseTo(b.vel.z, 6);
  });

  it("begrenzt die Geschwindigkeit auf die Höchstgeschwindigkeit", () => {
    const z = neuePerle(v3());
    beschleunige(z, { schub: v3(), stoss: v3(100, 0, 0) }, werte, 1 / 120);
    expect(laenge(z.vel)).toBeCloseTo(werte.hoechstgeschwindigkeit, 6);
  });
});

describe("Auf- und Abtauchen (F01-S04)", () => {
  it("F01-S04/AK3: senkrecht gelten dieselben Regeln für Trägheit und Widerstand", () => {
    const waagrecht = neuePerle(v3());
    const senkrecht = neuePerle(v3());
    waagrecht.vel = v3(4, 0, 0);
    senkrecht.vel = v3(0, 4, 0);
    simuliere(waagrecht, 0.7, 60, ohneAntrieb);
    simuliere(senkrecht, 0.7, 60, ohneAntrieb);
    expect(senkrecht.vel.y).toBeCloseTo(waagrecht.vel.x, 9);
    expect(senkrecht.pos.y).toBeCloseTo(waagrecht.pos.x, 9);
  });
});

describe("Fester Physiktakt", () => {
  it("überträgt angebrochene Schritte ins nächste Bild", () => {
    const takt = new Takt(0.01);
    let n = 0;
    expect(takt.vorruecken(0.025, () => n++)).toBeCloseTo(0.5);
    expect(n).toBe(2);
    takt.vorruecken(0.005, () => n++);
    expect(n).toBe(3);
  });

  it("begrenzt die Schritte nach einer langen Pause", () => {
    const takt = new Takt(0.01, 5);
    let n = 0;
    takt.vorruecken(10, () => n++);
    expect(n).toBe(5);
    n = 0;
    takt.vorruecken(0.0, () => n++);
    expect(n).toBeLessThanOrEqual(1);
  });
});
