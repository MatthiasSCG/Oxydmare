// Abgleich zwischen Lösbarkeitsprüfung und Spiel (T156, Maßnahme M31,
// Lernlog L016). Die Prüfung verfolgt den Lichtstrahl ohne Perle und fragt
// dann, ob die Perle ihn an einem Ort aufhielte (perleHaeltStrahlAuf). Das
// Spiel verfolgt ihn mit der Perle als Kugel (lichtwelt mit Perle). Für
// zufällige Kammern und Perlenorte müssen beide dasselbe sagen: Trifft der
// Strahl im Spiel das Lichtauge genau dann, wenn er es ohne Perle trifft und
// die Perle ihn nicht aufhält?
//
// Grenze dieses Tests (Befund M1 der Zwischenprüfung Phase 10): Er ruft
// lichtwelt und verfolgeStrahl auf, nicht die Spielklasse. Den Strahl des
// laufenden Spiels vergleicht tests/browser/abgleich.spec.ts mit denselben
// Kammern (T170).
import { describe, expect, it } from "vitest";
import { verfolgeStrahl } from "../../src/physik/strahl";
import { perleHaeltStrahlAuf } from "../../src/welt/erreichbarkeit";
import { lichtquellen, lichtwelt } from "../../src/welt/lichtwelt";
import { alsWelt } from "../../src/welt/testkammer";
import { lichtkammer, perlenorte, strahlOhnePerle } from "./hilfen/lichtkammer";

describe("Abgleich Lösbarkeitsprüfung und Spiel: Perle im Strahl (T156)", () => {
  it("für Zufallskammern und Perlenorte sagen Prüfung und Spiel dasselbe", () => {
    let treffer = 0;
    let aufgehalten = 0;
    let verglichen = 0;
    let kammernMitTreffer = 0;
    for (let saat = 1; saat <= 40; saat++) {
      const k = lichtkammer(saat);
      const welt = alsWelt(k);
      const quelle = lichtquellen(k, () => false)[0]!;
      const ohne = strahlOhnePerle(k);
      if (ohne.ende.art === "ziel") kammernMitTreffer++;
      for (const p of perlenorte(k, 1000 + saat, 150)) {
        // Grenzlagen (Abstand fast genau der Radius) entscheidet die Rundung; ausgelassen.
        if (
          perleHaeltStrahlAuf(p, ohne.punkte, 0.01) !==
          perleHaeltStrahlAuf(p, ohne.punkte, -0.01)
        )
          continue;
        const spiel =
          verfolgeStrahl(
            quelle.start,
            quelle.richtung,
            lichtwelt(k, welt, () => true, p),
          ).ende.art === "ziel";
        const pruefung = ohne.ende.art === "ziel" && !perleHaeltStrahlAuf(p, ohne.punkte);
        expect(
          pruefung,
          `${k.name}, Perle bei ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}`,
        ).toBe(spiel);
        verglichen++;
        if (spiel) treffer++;
        if (ohne.ende.art === "ziel" && !spiel) aufgehalten++;
      }
    }
    // Selbstprüfung: Beide Fälle kommen in nennenswerter Zahl vor (Stand T156:
    // 5996 Vergleiche, 2225 Treffer, 22 von der Perle aufgehalten; 15 der 40
    // Kammern treffen das Auge ohne Perle, nachgezählt in T170).
    expect(verglichen).toBeGreaterThan(5000);
    expect(treffer).toBeGreaterThan(200);
    expect(aufgehalten).toBeGreaterThan(15);
    expect(kammernMitTreffer).toBeGreaterThanOrEqual(10);
  });
});
