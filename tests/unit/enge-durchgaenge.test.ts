// Enge Durchgänge (F06-S03, T101): Die Perle kommt mit Tastatur, Maus und
// Trackball durch Durchgänge ab 1,2 Einheiten, ohne hängen zu bleiben.
import { describe, expect, it } from "vitest";
import { standardwerte } from "../../src/einstellungen";
import { bewege, type Welt } from "../../src/physik/kollision";
import { beschleunige, neuePerle } from "../../src/physik/perle";
import { v3, type V3 } from "../../src/physik/vektor";
import { PERLE_RADIUS } from "../../src/welt/testkammer";

const w = standardwerte();

/** Wand quer zur z-Achse bei z = 0 mit einem Spalt der Breite b um x = 0, volle Höhe. */
function wandMitSpalt(b: number): Welt {
  return {
    raum: { min: v3(-6, 0, -6), max: v3(6, 4, 6) },
    hindernisse: [
      { min: v3(-6, 0, -0.3), max: v3(-b / 2, 4, 0.3) },
      { min: v3(b / 2, 0, -0.3), max: v3(6, 4, 0.3) },
    ],
  };
}

/** Boden bei y = 2 mit einem Loch der Breite b um x = 0 (in z durchgehend). */
function bodenMitLoch(b: number): Welt {
  return {
    raum: { min: v3(-6, 0, -3), max: v3(6, 6, 3) },
    hindernisse: [
      { min: v3(-6, 1.7, -3), max: v3(-b / 2, 2.3, 3) },
      { min: v3(b / 2, 1.7, -3), max: v3(6, 2.3, 3) },
    ],
  };
}

/**
 * Drei Sekunden Fahrt im festen Physiktakt. `geraet` bestimmt den Antrieb:
 * Tastatur als stetiger Schub, Maus und Trackball als Stöße je Schritt
 * (Zeigerbewegung, wie sie die Steuerung auf die Physikschritte verteilt).
 */
function fahre(welt: Welt, start: V3, richtung: V3, geraet: "tastatur" | "zeiger") {
  const z = neuePerle(start);
  for (let i = 0; i < 360; i++) {
    const antrieb =
      geraet === "tastatur"
        ? { schub: richtung, stoss: v3() }
        : {
            schub: v3(),
            stoss: v3(richtung.x * 0.08, richtung.y * 0.08, richtung.z * 0.08),
          };
    beschleunige(z, antrieb, w, 1 / 120);
    bewege(z, PERLE_RADIUS, welt, w, 1 / 120);
  }
  return z.pos;
}

describe("Enge Durchgänge (F06-S03)", () => {
  for (const b of [1.2, 1.4, 1.8]) {
    // Wer auf den Durchgang zielt, trifft ihn nie genau: Abweichung bis zur
    // Hälfte des Spielraums plus 0,1 Einheiten.
    const abweichung = (b - 1) / 2 + 0.1;
    for (const geraet of ["tastatur", "zeiger"] as const) {
      it(`AK2: Spalt ${b} waagrecht mit ${geraet === "tastatur" ? "Tastatur" : "Maus und Trackball"}`, () => {
        for (const dx of [-abweichung, 0, abweichung]) {
          const p = fahre(wandMitSpalt(b), v3(dx, 2, 3), v3(0, 0, -1), geraet);
          expect(p.z, `Abweichung ${dx}`).toBeLessThan(-1);
        }
      });
      it(`AK1, AK2: Loch ${b} senkrecht mit ${geraet === "tastatur" ? "Tastatur" : "Maus und Trackball"}`, () => {
        for (const dx of [-abweichung, 0, abweichung]) {
          const p = fahre(bodenMitLoch(b), v3(dx, 4.5, 0), v3(0, -1, 0), geraet);
          expect(p.y, `Abweichung ${dx}`).toBeLessThan(1);
        }
      });
    }
  }

  it("ein Spalt schmaler als die Perle bleibt zu", () => {
    const p = fahre(wandMitSpalt(0.95), v3(0, 2, 3), v3(0, 0, -1), "tastatur");
    // Die Perle sinkt ein Stück in die Öffnung ein, kommt aber nicht hindurch.
    expect(p.z).toBeGreaterThan(0);
  });
});
