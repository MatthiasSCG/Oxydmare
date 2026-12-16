// Leistungsziele der Lösbarkeitsprüfung (T090, Konzept Vollausbau).
// Die Grenzen liegen mit großem Abstand über den gemessenen Werten (große
// Kammer etwa 18 ms), damit der Test auch unter Last im Prüftor verlässlich
// ist. Er fängt keine kleinen Verschlechterungen, aber jeden Rückfall in die
// Größenordnung vor dem Belegungsraster (4,9 s).
// Läuft in einem eigenen Durchgang nach den übrigen Unit-Tests
// (`npm run test:leistung`, T122): Im parallelen Lauf konkurrierte er mit den
// rechenintensiven Zufallstests und überschritt die Grenze ohne Rückfall.
import { describe, expect, it } from "vitest";
import { erreichbarkeit } from "../../src/welt/erreichbarkeit";
import { KAMMERN } from "../../src/welt/kammern";
import { grosseKammer } from "../leistung/belastung";

function median(f: () => void, laeufe = 3): number {
  const zeiten: number[] = [];
  for (let i = 0; i < laeufe; i++) {
    const t = performance.now();
    f();
    zeiten.push(performance.now() - t);
  }
  return zeiten.sort((a, b) => a - b)[Math.floor(laeufe / 2)]!;
}

describe("Leistungsziele der Lösbarkeitsprüfung (T090)", () => {
  it("große Kammer der Vollversion in unter 300 ms", () => {
    const k = grosseKammer();
    expect(median(() => erreichbarkeit(k))).toBeLessThan(300);
  });

  // Bis T124 „alle Kammern zusammen unter 2 Sekunden“ bei 14 Kammern. Mit 24
  // Kammern, davon sieben im feinen Raster (Einbahnwege, Wechselschalter),
  // lag die Summe einzeln bei 1,5 s und im Prüftor bei 2,4 s. Die Grenzen
  // wachsen deshalb mit der Kammerzahl; das Ziel des Konzepts (30 Kammern
  // unter einer Minute) bleibt weit unterschritten. Messung je Kammer:
  // tests/leistung/je-kammer.messung.ts (seit Kapitel 5 teuerste Lichtgrund
  // mit 0,56 s, alle 30 zusammen 2,3 s, Messung T152). Im Prüftor brauchte
  // dieselbe Kammer einmal 1,7 s (T154); die Grenze je Kammer liegt deshalb
  // bei 3 s, gut fünfmal über dem Messwert, wie es der Grundsatz oben verlangt.
  // Ein Rückfall in die Größenordnung vor dem Belegungsraster fiele weiter auf.
  // Seit T210: Die Messung vom 2026-11-26 (T193) ergab je nach Last auf dem
  // Rechner für alle 30 Kammern 3,7 bis 9,9 s und für Lichtgrund 0,8 bis
  // 3,9 s; im Prüftor scheiterte der Schnitt einmal mit 213 ms ohne Rückfall.
  // Die Grenzen folgen deshalb dem höchsten gemessenen Wert unter Last mit
  // Abstand: je Kammer 6 s, im Schnitt 500 ms. Der Rückfall auf 4,9 s für eine
  // große Kammer allein fällt weiter im Test darüber auf (300 ms).
  it("jede Kammer der Folge unter sechs Sekunden, im Schnitt unter 500 ms", () => {
    let summe = 0;
    for (const k of KAMMERN) {
      const t = performance.now();
      erreichbarkeit(k);
      const ms = performance.now() - t;
      summe += ms;
      expect(ms, k.name).toBeLessThan(6000);
    }
    expect(summe / KAMMERN.length).toBeLessThan(500);
  });
});
