import type { Taste } from "../gamepad";
import { T } from "../texte";
import { bedienen } from "./fokusnavigation";

// Spielende (F04-S05): Nach der letzten Kammer erscheint statt der
// Lösungstafel ein eigenes Abschlussbild in Schwarz und Gold. Es bietet an,
// eine beliebige Kammer erneut zu spielen oder von vorn zu beginnen; der
// Fortschritt bleibt dabei erhalten (AK2). Beide Knöpfe sind mit der Tastatur
// erreichbar, der erste hat beim Erscheinen den Fokus (AK3). Bei „Ruhige
// Kamera“ entfallen Schimmer und Aufsteigen (Attribut data-ruhig, AK3).

export class Abschluss {
  readonly element: HTMLDivElement;
  private readonly text: HTMLParagraphElement;
  private readonly kammerKnopf: HTMLButtonElement;
  beiKammerwahl: () => void = () => {};
  beiVonVorn: () => void = () => {};

  constructor(eltern: HTMLElement) {
    this.element = document.createElement("div");
    this.element.id = "abschluss";
    this.element.className = "abschluss";
    this.element.hidden = true;
    // Klicks im Abschlussbild erreichen das Spiel nicht.
    this.element.addEventListener("click", (e) => e.stopPropagation());
    const glanz = document.createElement("div");
    glanz.className = "abschluss-glanz";
    const titel = document.createElement("h1");
    titel.textContent = T.abschluss.titel;
    this.text = document.createElement("p");
    this.text.className = "abschluss-text";
    const knoepfe = document.createElement("div");
    knoepfe.className = "abschluss-knoepfe";
    this.kammerKnopf = this.knopf(T.abschluss.kammerWaehlen, "abschluss-kammern", () =>
      this.beiKammerwahl(),
    );
    knoepfe.append(
      this.kammerKnopf,
      this.knopf(T.abschluss.vonVorn, "abschluss-vorn", () => this.beiVonVorn()),
    );
    this.element.append(glanz, titel, this.text, knoepfe);
    eltern.append(this.element);
  }

  private knopf(text: string, aktion: string, wenn: () => void): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.dataset.aktion = aktion;
    b.addEventListener("click", wenn);
    return b;
  }

  zeige(kammern: number, kapitel: number, ruhig: boolean): void {
    this.text.textContent = T.abschluss.text(kammern, kapitel);
    this.element.toggleAttribute("data-ruhig", ruhig);
    this.element.hidden = false;
    this.kammerKnopf.focus();
  }

  verberge(): void {
    this.element.hidden = true;
  }

  get offen(): boolean {
    return !this.element.hidden;
  }

  /** Taste am Gamepad (F01-S09/AK4): A und Richtungen bedienen die beiden Knöpfe. */
  gamepadTaste(t: Taste): boolean {
    if (!this.offen) return false;
    bedienen(this.element, t);
    // Auch andere Tasten bleiben im Abschlussbild ohne Wirkung, wie die
    // Eingabetaste ohne Fokus auf einem Knopf (F04-S05).
    return t !== "ansicht";
  }
}
