// Umgebung des Lichtstrahls, gemeinsam für Spiel und Lösbarkeitsprüfung
// (T156, Maßnahme M31). Bis dahin baute jede Seite sie selbst; die
// Unterschiede (Perle, Glocke) führten zu den Befunden H1 und N1 der Prüfung
// von Phase 9. Was den Strahl aufhält und wo er beginnt, steht nur hier.

import type { Welt } from "../physik/kollision";
import type { Strahlwelt } from "../physik/strahl";
import { v3, type V3 } from "../physik/vektor";
import {
  AUGE_RADIUS,
  LICHT_STARTABSTAND,
  PERLE_RADIUS,
  SOCKEL_STARTABSTAND,
  SPIEGEL_RADIUS,
  type Kammer,
} from "./testkammer";

/**
 * Strahlwelt einer Kammer (F06-S09/AK1 bis AK3). Den Strahl halten auf:
 * Hindernisse und geschlossene Tore (aus `welt`), Muscheln samt Glocken und
 * Schalter (ihre Körper aus `welt`), zugeklappte Spiegelmuscheln und
 * Rückseiten, und die Perle, sofern angegeben. Spiegelmuscheln, Sockel und
 * Steine halten ihn sonst nicht auf; Lichtaugen sind die Ziele.
 */
export function lichtwelt(
  kammer: Kammer,
  welt: Welt,
  spiegelOffen: (j: number) => boolean,
  perle: V3 | null,
): Strahlwelt {
  const feste = (welt.kugeln ?? []).slice(
    0,
    (kammer.muscheln ?? []).length + (kammer.schalter ?? []).length,
  );
  return {
    raum: kammer.raum,
    hindernisse: welt.hindernisse,
    kugeln: perle ? [...feste, { mitte: perle, radius: PERLE_RADIUS }] : feste,
    spiegel: (kammer.spiegel ?? []).map((s, j) => ({
      mitte: s.pos,
      normale: s.normale,
      radius: SPIEGEL_RADIUS,
      sperrt: !spiegelOffen(j),
      einseitig: true,
    })),
    ziele: (kammer.augen ?? []).map((a) => ({ mitte: a.pos, radius: AUGE_RADIUS })),
  };
}

export interface Lichtquelle {
  /** Beginn des Strahls, vor der Quelle. */
  start: V3;
  richtung: V3;
  /** Leuchtqualle immer; Lichtsockel nur mit eingesetztem Stein. */
  an: boolean;
}

/**
 * Quellen einer Kammer in fester Reihenfolge: Leuchtquallen, danach
 * Lichtsockel (F06-S09/AK1, F06-S10/AK2).
 */
export function lichtquellen(
  kammer: Kammer,
  sockelBelegt: (j: number) => boolean,
): Lichtquelle[] {
  const vor = (pos: V3, r: V3, abstand: number) =>
    v3(pos.x + r.x * abstand, pos.y + r.y * abstand, pos.z + r.z * abstand);
  return [
    ...(kammer.lichter ?? []).map((l) => ({
      start: vor(l.pos, l.richtung, LICHT_STARTABSTAND),
      richtung: l.richtung,
      an: true,
    })),
    ...(kammer.sockel ?? []).flatMap((s, j) =>
      s.richtung
        ? [
            {
              start: vor(s.pos, s.richtung, SOCKEL_STARTABSTAND),
              richtung: s.richtung,
              an: sockelBelegt(j),
            },
          ]
        : [],
    ),
  ];
}
