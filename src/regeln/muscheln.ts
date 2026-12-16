// Spielregel der Atemmuscheln (F02-S01, F02-S02, F02-S03).
//
// Jede Muschel trägt ein Zeichen; jedes Zeichen kommt in einer Kammer genau
// zweimal vor. Regel beim Berühren einer Muschel:
//   - Ein erwachtes Paar reagiert nicht mehr (F02-S01/AK4).
//   - Die gerade einzeln geöffnete Muschel reagiert nicht erneut (F02-S01/AK5).
//   - Eine geschlossene Muschel öffnet sich (F02-S01/AK1). War keine andere
//     offen, ist sie nun die erste. War eine andere offen:
//       gleiches Zeichen  → beide erwachen und bleiben offen (F02-S02/AK1)
//       anderes Zeichen   → die erste schließt sich, die neue bleibt offen
//                           und ist die neue erste (F02-S02/AK2)
//   - Sind alle Muscheln erwacht, ist die Kammer gelöst (F02-S03/AK1).
// Reine Logik ohne Darstellung, damit sie vollständig testbar ist.

export type MuschelZustand = "zu" | "offen" | "erwacht";

export interface Muschel {
  zeichen: number;
  zustand: MuschelZustand;
}

export type Ereignis =
  | { art: "keine" }
  | { art: "geoeffnet"; muschel: number }
  | { art: "paar"; muscheln: [number, number] }
  | { art: "fehlgriff"; geschlossen: number; geoeffnet: number }
  | { art: "geloest"; muscheln: [number, number] };

export class Muschelspiel {
  readonly muscheln: Muschel[];
  /** Index der einzeln geöffneten Muschel, oder null. */
  erste: number | null = null;

  constructor(zeichen: readonly number[]) {
    pruefeZeichen(zeichen);
    this.muscheln = zeichen.map((z) => ({ zeichen: z, zustand: "zu" as const }));
  }

  beruehre(i: number): Ereignis {
    const m = this.muscheln[i];
    if (!m || m.zustand !== "zu") return { art: "keine" };
    const e = this.erste;
    if (e === null) {
      m.zustand = "offen";
      this.erste = i;
      return { art: "geoeffnet", muschel: i };
    }
    const vorher = this.muscheln[e]!;
    if (vorher.zeichen === m.zeichen) {
      vorher.zustand = m.zustand = "erwacht";
      this.erste = null;
      return this.geloest
        ? { art: "geloest", muscheln: [e, i] }
        : { art: "paar", muscheln: [e, i] };
    }
    vorher.zustand = "zu";
    m.zustand = "offen";
    this.erste = i;
    return { art: "fehlgriff", geschlossen: e, geoeffnet: i };
  }

  get paareGesamt(): number {
    return this.muscheln.length / 2;
  }

  get paareGeloest(): number {
    return this.muscheln.filter((m) => m.zustand === "erwacht").length / 2;
  }

  get geloest(): boolean {
    return this.muscheln.every((m) => m.zustand === "erwacht");
  }
}

/** Jedes Zeichen genau zweimal, mindestens ein Paar (F02-S03/AK4). */
export function pruefeZeichen(zeichen: readonly number[]): void {
  if (zeichen.length < 2) throw new Error("Eine Kammer braucht mindestens ein Paar.");
  const anzahl = new Map<number, number>();
  for (const z of zeichen) anzahl.set(z, (anzahl.get(z) ?? 0) + 1);
  for (const [z, n] of anzahl) {
    if (n !== 2)
      throw new Error(`Zeichen ${z} kommt ${n}-mal vor, erlaubt ist genau zweimal.`);
  }
}

/**
 * Verteilt `paare` Zeichenpaare zufällig auf 2·paare Plätze. `zufall` liefert
 * Zahlen in [0, 1); für Tests austauschbar.
 */
export function mischeZeichen(
  paare: number,
  zufall: () => number = Math.random,
): number[] {
  const z = Array.from({ length: paare * 2 }, (_, i) => Math.floor(i / 2));
  for (let i = z.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [z[i], z[j]] = [z[j]!, z[i]!];
  }
  return z;
}
