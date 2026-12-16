import { SPIELNAME } from "../config";
import { T } from "../texte";
import { belegungen } from "./hilfe";

// Start-, Pausen- und Lösungstafel im gemeinsamen Stil (F03-S04). Die Pause
// zeigt im Spiel das Menü; die Pausentafel bleibt als Ersatz ohne Menü.

export type TafelArt = "start" | "pause" | "geloest";

export class Tafel {
  readonly element: HTMLDivElement;
  private readonly titel: HTMLHeadingElement;
  private readonly hinweis: HTMLParagraphElement;
  readonly zusatz: HTMLDivElement;
  beiStart: () => void = () => {};

  constructor(eltern: HTMLElement) {
    this.element = document.createElement("div");
    this.element.className = "tafel";
    this.element.id = "tafel";
    this.titel = document.createElement("h1");
    this.hinweis = document.createElement("p");
    this.hinweis.className = "tafel-hinweis";
    this.zusatz = document.createElement("div");
    this.zusatz.className = "tafel-zusatz";
    // Solange kein Gamepad erkannt ist, ein Satz dazu unter der
    // Tastaturbelegung (F01-S09/AK8, T259); das Stilblatt blendet ihn mit der
    // Tastaturbelegung aus, sobald ein Gamepad erkannt ist.
    const gamepadHinweis = document.createElement("p");
    gamepadHinweis.className = "tafel-gamepad-hinweis";
    gamepadHinweis.textContent = T.tafel.gamepadMoeglich;
    this.zusatz.append(...belegungen(), gamepadHinweis);
    this.element.append(this.titel, this.hinweis, this.zusatz);
    this.element.addEventListener("click", () => this.beiStart());
    eltern.append(this.element);
  }

  zeige(art: TafelArt, sonderhinweis?: string): void {
    const titel: Record<TafelArt, string> = {
      start: SPIELNAME,
      pause: T.tafel.titelPause,
      geloest: T.tafel.titelGeloest,
    };
    const hinweis: Record<TafelArt, string> = {
      start: T.tafel.start,
      pause: T.tafel.pause,
      geloest: T.tafel.geloest,
    };
    this.titel.textContent = titel[art];
    this.hinweis.textContent = sonderhinweis ?? hinweis[art];
    // Nach der Lösung bleibt die erhellte Kammer gut sichtbar.
    this.zusatz.hidden = art === "geloest";
    this.element.dataset.art = art;
    this.element.hidden = false;
  }

  verberge(): void {
    this.element.hidden = true;
  }

  get sichtbar(): boolean {
    return !this.element.hidden;
  }
}
