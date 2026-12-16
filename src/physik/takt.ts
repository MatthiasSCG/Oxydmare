// Fester Physiktakt (F01-S01/AK5). Die Physik rechnet immer mit derselben
// Schrittweite, unabhängig davon, wie viele Bilder der Rechner pro Sekunde
// zeichnet. Übrige Zeit wird ins nächste Bild übertragen.

export const PHYSIK_SCHRITT = 1 / 120;

export class Takt {
  private rest = 0;

  constructor(
    readonly schrittweite = PHYSIK_SCHRITT,
    /** Obergrenze je Bild, verhindert Aufholschleifen nach Pausen. */
    readonly maxSchritte = 15,
  ) {}

  /**
   * Rückt um die vergangene Echtzeit vor und ruft `schritt` so oft wie nötig.
   * Liefert den Anteil (0 bis 1) des angebrochenen Schritts, mit dem die
   * Darstellung zwischen letztem und aktuellem Zustand überblendet.
   */
  vorruecken(
    dtEcht: number,
    schritt: (dt: number, nr: number, anzahl: number) => void,
  ): number {
    this.rest += Math.max(0, dtEcht);
    // Anzahl der Schritte dieses Bildes vorab, damit Eingaben gleichmäßig
    // auf die Schritte verteilt werden können.
    const anzahl = Math.min(this.maxSchritte, Math.floor(this.rest / this.schrittweite));
    let n = 0;
    while (n < anzahl) {
      schritt(this.schrittweite, n, anzahl);
      this.rest -= this.schrittweite;
      n++;
    }
    if (n === this.maxSchritte) this.rest = Math.min(this.rest, this.schrittweite);
    return this.rest / this.schrittweite;
  }

  zuruecksetzen(): void {
    this.rest = 0;
  }
}
