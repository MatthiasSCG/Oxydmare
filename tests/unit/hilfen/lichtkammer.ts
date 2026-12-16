// Zufällige Lichtkammern für den Abgleich zwischen Lösbarkeitsprüfung und
// Spiel (T156, T170). Gemeinsame Testhilfe des Unit-Tests
// (tests/unit/abgleich.test.ts) und des Browsertests
// (tests/browser/abgleich.spec.ts), damit beide dieselben Kammern prüfen.

import type { Quader } from "../../../src/physik/kollision";
import { verfolgeStrahl, type Strahlweg } from "../../../src/physik/strahl";
import { v3, type V3 } from "../../../src/physik/vektor";
import { lichtquellen, lichtwelt } from "../../../src/welt/lichtwelt";
import { alsWelt, PERLE_RADIUS, type Kammer } from "../../../src/welt/testkammer";
import { zufallsquelle } from "./zufallskammer";

/** Zufällige Kammer: Leuchtqualle, ein bis zwei Spiegelmuscheln, Lichtauge, Klötze, Muscheln im Weg. */
export function lichtkammer(saat: number): Kammer {
  const z = zufallsquelle(saat);
  const zahl = (a: number, b: number) => a + z() * (b - a);
  // Rahmen wechselt (Maßnahme M23): Maße und Ursprung krumm.
  const x0 = zahl(-9.3, -6.1);
  const z0 = zahl(-9.7, -5.9);
  const raum: Quader = {
    min: v3(x0, zahl(-0.7, 0.4), z0),
    max: v3(x0 + zahl(13.1, 17.9), zahl(5.3, 8.2), z0 + zahl(12.7, 18.3)),
  };
  const { min, max } = raum;
  const P = (tx: number, ty: number, tz: number) =>
    v3(
      min.x + tx * (max.x - min.x),
      min.y + ty * (max.y - min.y),
      min.z + tz * (max.z - min.z),
    );
  const s = Math.SQRT1_2;
  const neben = (p: V3, dz: number) => v3(p.x, p.y, p.z + dz);
  const y = zahl(0.25, 0.75);
  // Qualle links, Spiegel rechts lenkt nach hinten, Auge hinten rechts; mit
  // zwei Spiegeln läuft der Strahl zurück nach links zum Auge.
  const zwei = z() < 0.5;
  const spiegel = [
    { pos: P(0.8, y, 0.75), normale: v3(-s, 0, -s), offen: true },
    ...(zwei ? [{ pos: P(0.8, y, 0.25), normale: v3(-s, 0, s), offen: true }] : []),
  ];
  const auge = zwei ? P(0.2, y, 0.25) : P(0.8, y, 0.1);
  const hindernisse = Array.from({ length: 3 + Math.floor(z() * 5) }, (): Quader => {
    const p = P(zahl(0.05, 0.9), zahl(0, 0.6), zahl(0.05, 0.9));
    return {
      min: p,
      max: v3(p.x + zahl(0.3, 2), p.y + zahl(0.3, 2), p.z + zahl(0.3, 2)),
    };
  });
  return {
    name: `Abgleich ${saat}`,
    raum,
    start: P(0.5, 0.5, 0.5),
    hindernisse,
    lichter: [{ pos: P(0.05, y, 0.75), richtung: v3(1, 0, 0) }],
    spiegel,
    augen: [{ pos: auge, tor: 0 }],
    // Eine Muschel nahe dem Strahl: Muscheln halten ihn auf, auch das muss passen.
    // Seitlich neben dem Strahl, 0,5 bis 1,2 von ihm entfernt: Mit dem Radius
    // 0,7 hält sie ihn manchmal auf, meist nicht (erste Fassung: genau im Weg,
    // der Strahl traf nie; die Selbstprüfung des Unit-Tests hat das gemeldet).
    // Die zweite Muschel unter der Decke, fern vom waagerechten Strahl, macht
    // ein Paar; das Spiel lädt keine Kammer ohne Paar (T170).
    muscheln: [
      { pos: neben(P(zahl(0.3, 0.6), y, 0.75), zahl(0.5, 1.2)), normale: v3(0, 1, 0) },
      { pos: P(0.5, 0.95, 0.5), normale: v3(0, -1, 0) },
    ],
  };
}

/** Weg des ersten Strahls ohne Perle, wie ihn die Lösbarkeitsprüfung sieht. */
export function strahlOhnePerle(k: Kammer): Strahlweg {
  const quelle = lichtquellen(k, () => false)[0]!;
  return verfolgeStrahl(
    quelle.start,
    quelle.richtung,
    lichtwelt(k, alsWelt(k), () => true, null),
  );
}

/** Wiederholbare Perlenorte im Raum der Kammer, mit Abstand des Radius zum Rand. */
export function perlenorte(k: Kammer, saat: number, anzahl: number): V3[] {
  const z = zufallsquelle(saat);
  const { min, max } = k.raum;
  return Array.from({ length: anzahl }, () =>
    v3(
      min.x + PERLE_RADIUS + z() * (max.x - min.x - 2 * PERLE_RADIUS),
      min.y + PERLE_RADIUS + z() * (max.y - min.y - 2 * PERLE_RADIUS),
      min.z + PERLE_RADIUS + z() * (max.z - min.z - 2 * PERLE_RADIUS),
    ),
  );
}
