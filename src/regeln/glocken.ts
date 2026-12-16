// Spielregel der Glasglocken (F06-S07, T121).
//
// Eine Glocke schützt eine Muschel. Berührt die Perle sie langsamer als
// GLOCKE_GRENZE, hebt sie sich und bleibt bis zum Neubeginn gehoben (AK2).
// Ist die Perle schneller, springt das Glas: Die Glocke klirrt und lässt sich
// HEILDAUER Sekunden lang nicht heben, danach ist sie wieder heil (AK3).
// Ein Fehler kostet also nur Zeit.
//
// Die Geschwindigkeit ist die Annäherung senkrecht zur Glocke, nicht das
// Tempo insgesamt: Wer an der Glocke entlanggleitet, stößt nicht an.

/**
 * Grenzgeschwindigkeit in Einheiten je Sekunde (AK4). Erreichbar mit jedem
 * Gerät bei jeder Reglerstellung: Ein Bildpunkt Zeigerbewegung gibt höchstens
 * 0,15 E/s, und ohne Eingabe wird die Perle im Wasser nur langsamer, sodass
 * man jede Glocke ausgleitend erreicht. Ein Tastendruck dauert mindestens
 * ein Bild: bei 60 Bildern je Sekunde und Standardschub 9 E/s² etwa
 * 0,15 E/s, bei sehr niedriger Bildrate mehr (berichtigt nach Befund N4,
 * Phase 8; ein Physikschritt allein war die falsche Rechengrundlage).
 */
export const GLOCKE_GRENZE = 1.5;

/** Sekunden, bis eine gesprungene Glocke wieder heil ist. */
export const HEILDAUER = 3;

export type GlockenZustand = "zu" | "gesprungen" | "gehoben";

export type Glockenereignis = "gehoben" | "gesprungen" | "keine";

export class Glocken {
  /** Zeitpunkt, bis zu dem eine Glocke gesprungen ist, je Muschelindex. */
  private readonly sprungBis = new Map<number, number>();
  readonly gehoben = new Set<number>();

  /** @param muscheln Indizes der Muscheln mit Glocke. */
  constructor(readonly muscheln: ReadonlySet<number>) {}

  zustand(i: number, zeit: number): GlockenZustand {
    if (this.gehoben.has(i)) return "gehoben";
    return (this.sprungBis.get(i) ?? -Infinity) > zeit ? "gesprungen" : "zu";
  }

  /** Ist die Glocke über Muschel i noch geschlossen (heil oder gesprungen)? */
  geschlossen(i: number): boolean {
    return this.muscheln.has(i) && !this.gehoben.has(i);
  }

  /**
   * Die Perle berührt die Glocke über Muschel i mit der Annäherung `tempo`
   * (senkrecht zur Glocke, Einheiten je Sekunde) zur Spielzeit `zeit`.
   */
  beruehre(i: number, tempo: number, zeit: number): Glockenereignis {
    if (!this.muscheln.has(i)) return "keine";
    const z = this.zustand(i, zeit);
    if (z !== "zu") return "keine";
    if (tempo > GLOCKE_GRENZE) {
      this.sprungBis.set(i, zeit + HEILDAUER);
      return "gesprungen";
    }
    this.gehoben.add(i);
    return "gehoben";
  }

  /** Anteil der Heilung einer gesprungenen Glocke, 0 frisch gesprungen bis 1 heil. */
  heilung(i: number, zeit: number): number {
    const bis = this.sprungBis.get(i);
    if (bis === undefined || bis <= zeit) return 1;
    return 1 - (bis - zeit) / HEILDAUER;
  }

  zuruecksetzen(): void {
    this.sprungBis.clear();
    this.gehoben.clear();
  }
}
