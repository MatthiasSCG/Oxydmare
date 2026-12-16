import { T } from "../texte";

// Fortschrittsanzeige der Atemmuscheln (F02-S04/AK2): oben in der Mitte,
// je Paar ein Punkt (golden gefüllt = erwacht, Umriss = noch offen) und die
// Zahl der gelösten Paare. Nach einigen Sekunden ohne Änderung tritt sie
// zurück und erscheint wieder, sobald sich etwas ändert oder das Spiel
// pausiert (F03-S04/AK1).

/** Zeit ohne Änderung, nach der die Anzeige zurücktritt, in Millisekunden. */
export const RUHE_NACH = 4000;

export class Fortschrittsanzeige {
  readonly element: HTMLDivElement;
  private readonly punkte: HTMLDivElement;
  private readonly text: HTMLSpanElement;
  private uhr: number | undefined;

  constructor(eltern: HTMLElement) {
    this.element = document.createElement("div");
    this.element.id = "fortschritt";
    this.element.className = "fortschritt";
    this.punkte = document.createElement("div");
    this.punkte.className = "punkte";
    this.text = document.createElement("span");
    this.text.className = "zahl";
    this.element.append(this.punkte, this.text);
    this.element.hidden = true;
    eltern.append(this.element);
  }

  /** Zeigt die Anzeige; ohne `dauerhaft` tritt sie nach `RUHE_NACH` zurück. */
  wecke(dauerhaft = false): void {
    this.element.classList.remove("ruhend");
    window.clearTimeout(this.uhr);
    if (dauerhaft) return;
    this.uhr = window.setTimeout(() => this.element.classList.add("ruhend"), RUHE_NACH);
  }

  /** Zeigt `geloest` von `gesamt` Paaren; gesamt 0 blendet die Anzeige aus. */
  zeige(geloest: number, gesamt: number): void {
    this.element.hidden = gesamt === 0;
    if (gesamt === 0) return;
    if (this.punkte.childElementCount !== gesamt) {
      this.punkte.replaceChildren(
        ...Array.from({ length: gesamt }, () => {
          const p = document.createElement("span");
          p.className = "punkt";
          return p;
        }),
      );
    }
    [...this.punkte.children].forEach((p, i) => p.classList.toggle("voll", i < geloest));
    this.text.textContent = T.anzeige.paare(geloest, gesamt);
    this.element.dataset.geloest = String(geloest);
    this.wecke();
  }
}
