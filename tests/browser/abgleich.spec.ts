import { expect, test } from "./testbasis";
import { starteDirekt } from "./hilfen";
import { mischen, type V3 } from "../../src/physik/vektor";
import { perleHaeltStrahlAuf } from "../../src/welt/erreichbarkeit";
import { lichtkammer, perlenorte, strahlOhnePerle } from "../unit/hilfen/lichtkammer";

// Abgleich zwischen Lösbarkeitsprüfung und laufendem Spiel (T170, Befund M1
// der Zwischenprüfung Phase 10). Der Unit-Test tests/unit/abgleich.test.ts
// vergleicht die Prüfung nur mit den gemeinsamen Funktionen; hier rechnet
// die Spielklasse selbst den Strahl, mit ihrer Welt, ihren Spiegelstellungen
// und ihrer Perle. Dieselben Zufallskammern.
//
// Der Test ruft die Strahlverfolgung der Spielklasse (verfolgeLicht, sonst
// einmal je Bild) direkt auf, statt je Perlenort ein Bild abzuwarten: Jedes
// Bild kostet im Container eine volle Darstellung ohne Grafikkarte, und die
// erste Fassung belastete das Prüftor so, dass der Ladezeittest scheiterte.
// Das Spiel ist pausiert: Kein Auge löst aus. Das Auslösen in der
// Bildschleife prüft tests/browser/licht.spec.ts.

test("T170: Strahl des Spiels und Urteil der Lösbarkeitsprüfung stimmen für Zufallskammern überein", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  let verglichen = 0;
  let treffer = 0;
  let aufgehalten = 0;
  for (let saat = 1; saat <= 40; saat++) {
    const k = lichtkammer(saat);
    const ohne = strahlOhnePerle(k);
    const trifft = ohne.ende.art === "ziel";
    const orte = perlenorte(k, 2000 + saat, trifft ? 60 : 10);
    // Dazu Orte mitten auf dem Strahl: Dort muss die Perle ihn aufhalten.
    if (trifft)
      for (let i = 0; i + 1 < ohne.punkte.length; i++)
        orte.push(mischen(ohne.punkte[i]!, ohne.punkte[i + 1]!, 0.5));
    // Grenzlagen entscheidet die Rundung; ausgelassen wie im Unit-Test.
    const geprueft = orte.filter(
      (p) =>
        perleHaeltStrahlAuf(p, ohne.punkte, 0.01) ===
        perleHaeltStrahlAuf(p, ohne.punkte, -0.01),
    );
    const enden = await page.evaluate(
      ({ k, orte }) => {
        const s = window.oxydmare;
        s.ladeKammer(k);
        s.pausiert = true;
        // Privat in der Spielklasse; zur Laufzeit erreichbar.
        const verfolge = () =>
          (s as unknown as { verfolgeLicht(): void }).verfolgeLicht();
        return orte.map((p) => {
          s.perle.pos = { ...p };
          verfolge();
          return s.strahlwege[0]?.ende.art ?? "kein Strahl";
        });
      },
      { k, orte: geprueft },
    );
    geprueft.forEach((p: V3, n) => {
      const spiel = enden[n] === "ziel";
      const pruefung = trifft && !perleHaeltStrahlAuf(p, ohne.punkte);
      expect(
        spiel,
        `${k.name}, Perle bei ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}: Spiel ${enden[n]}`,
      ).toBe(pruefung);
      verglichen++;
      if (spiel) treffer++;
      if (trifft && !spiel) aufgehalten++;
    });
  }
  // Selbstprüfung: Beide Fälle kommen in nennenswerter Zahl vor.
  expect(verglichen).toBeGreaterThan(1000);
  expect(treffer).toBeGreaterThan(300);
  expect(aufgehalten).toBeGreaterThan(30);
  expect(fehler).toEqual([]);
});
