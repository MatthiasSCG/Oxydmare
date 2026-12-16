// Gemeinsamer Rückgängig-Verlauf für Text und Raum (F07-S05, T236).
//
// Der Verlauf besteht aus Textständen der Kammer. Ein Stand entsteht je
// Handlung des Bauenden: ein Element setzen, ein Pfeilschritt, ein Zug mit
// der Maus, Löschen, oder getippter Text nach der Lesepause (F07-S05/AK2).
// Da der Kammertext die einzige Quelle ist (Entscheidung in E45), stellt ein
// Textstand Raum, Text und Prüfergebnis gemeinsam wieder her (AK4).

/** Mindestens so viele Schritte bleiben erhalten (F07-S05/AK3). */
export const VERLAUF_SCHRITTE = 100;

export class Verlauf {
  private staende: string[];
  private pos = 0;

  constructor(
    start: string,
    private readonly grenze: number = VERLAUF_SCHRITTE,
  ) {
    this.staende = [start];
  }

  /** Aktueller Stand. */
  get stand(): string {
    return this.staende[this.pos]!;
  }

  get kannZurueck(): boolean {
    return this.pos > 0;
  }

  get kannVor(): boolean {
    return this.pos < this.staende.length - 1;
  }

  /**
   * Merkt einen neuen Stand als Schritt. Gleicher Text ist kein Schritt. Ein
   * neuer Schritt nach dem Rückgängigmachen verwirft die wiederholbaren.
   * Über der Grenze fällt der älteste Stand weg.
   */
  merke(text: string): void {
    if (text === this.stand) return;
    this.staende = this.staende.slice(0, this.pos + 1);
    this.staende.push(text);
    if (this.staende.length > this.grenze + 1) this.staende.shift();
    this.pos = this.staende.length - 1;
  }

  /** Einen Schritt zurück; null, wenn es keinen gibt. */
  zurueck(): string | null {
    if (!this.kannZurueck) return null;
    this.pos--;
    return this.stand;
  }

  /** Einen zurückgenommenen Schritt wiederholen; null, wenn es keinen gibt. */
  vor(): string | null {
    if (!this.kannVor) return null;
    this.pos++;
    return this.stand;
  }

  /** Anzahl der Schritte, die sich zurücknehmen lassen. */
  get schritte(): number {
    return this.pos;
  }
}
