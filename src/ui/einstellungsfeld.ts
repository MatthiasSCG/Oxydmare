import { VERSION } from "../config";
import { T } from "../texte";
import {
  DEFINITIONEN,
  alsText,
  speichern,
  standardwerte,
  type Definition,
  type Gruppe,
  type Schluessel,
  type Werte,
} from "../einstellungen";

// Einstellungsfeld zum Justieren des Spielgefühls (F01-S07). Ein- und
// Ausblenden mit der Taste J. Änderungen wirken sofort und werden lokal
// gespeichert. „Werte kopieren“ legt sie als Text in die Zwischenablage.

const GRUPPEN: Gruppe[] = ["Steuerung", "Bewegung", "Kamera", "Komfort", "Klang"];

export class Einstellungsfeld {
  readonly element: HTMLElement;
  private readonly eingaben = new Map<string, HTMLInputElement>();
  private readonly anzeigen = new Map<string, HTMLOutputElement>();
  private readonly meldung: HTMLParagraphElement;
  private readonly ausweich: HTMLTextAreaElement;
  /** Wird nach jeder Änderung mit den neuen Werten aufgerufen. */
  beiAenderung: (w: Werte) => void = () => {};
  beiSchliessen: () => void = () => {};

  constructor(
    eltern: HTMLElement,
    private werte: Werte,
    private readonly speicher: Storage | null,
  ) {
    this.element = document.createElement("aside");
    this.element.id = "einstellungsfeld";
    this.element.className = "einstellungsfeld";
    this.element.hidden = true;
    this.element.innerHTML =
      `<header><h2>Einstellungen</h2>` +
      `<span class="bildrate" title="Bilder pro Sekunde"></span><span>Strg + Alt + J schließt</span></header>`;

    for (const gruppe of GRUPPEN) {
      const fs = document.createElement("fieldset");
      const legende = document.createElement("legend");
      legende.textContent = T.gruppen[gruppe];
      fs.append(legende);
      for (const [k, d] of Object.entries(DEFINITIONEN) as [string, Definition][]) {
        if (d.gruppe === gruppe) fs.append(this.zeile(k, d));
      }
      this.element.append(fs);
    }

    const knoepfe = document.createElement("div");
    knoepfe.className = "knoepfe";
    knoepfe.append(
      this.knopf("Werte kopieren", "kopieren", () => void this.kopieren()),
      this.knopf("Standard", "standard", () => this.zuruecksetzen()),
      this.knopf("Schließen", "schliessen", () => this.beiSchliessen()),
    );
    this.meldung = document.createElement("p");
    this.meldung.className = "meldung";
    this.meldung.setAttribute("role", "status");
    this.ausweich = document.createElement("textarea");
    this.ausweich.className = "ausweich";
    this.ausweich.readOnly = true;
    this.ausweich.hidden = true;
    this.element.append(knoepfe, this.meldung, this.ausweich);
    // Klicks im Feld nicht an die Tafel darunter weitergeben.
    this.element.addEventListener("click", (e) => e.stopPropagation());
    eltern.append(this.element);
  }

  private zeile(k: string, d: Definition): HTMLElement {
    const zeile = document.createElement("label");
    zeile.className = "zeile";
    zeile.title = T.einstellungen[k as Schluessel].hilfe;
    const name = document.createElement("span");
    name.textContent = T.einstellungen[k as Schluessel].name;
    const eingabe = document.createElement("input");
    eingabe.name = k;
    eingabe.dataset.schluessel = k;
    const anzeige = document.createElement("output");
    if (d.art === "zahl") {
      eingabe.type = "range";
      eingabe.min = String(d.min);
      eingabe.max = String(d.max);
      eingabe.step = String(d.schritt);
    } else {
      eingabe.type = "checkbox";
    }
    eingabe.addEventListener("input", () => this.uebernehmen(k, d, eingabe));
    this.eingaben.set(k, eingabe);
    this.anzeigen.set(k, anzeige);
    zeile.append(name, eingabe, anzeige);
    this.setzeAnzeige(k, d);
    return zeile;
  }

  private knopf(text: string, name: string, aktion: () => void): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.dataset.aktion = name;
    b.addEventListener("click", aktion);
    return b;
  }

  private uebernehmen(k: string, d: Definition, e: HTMLInputElement): void {
    const neu = d.art === "zahl" ? Number(e.value) : e.checked;
    this.werte = { ...this.werte, [k]: neu } as Werte;
    this.setzeAnzeige(k, d);
    speichern(this.speicher, this.werte);
    this.beiAenderung(this.werte);
  }

  private setzeAnzeige(k: string, d: Definition): void {
    const v = (this.werte as Record<string, number | boolean>)[k]!;
    const e = this.eingaben.get(k)!;
    const a = this.anzeigen.get(k)!;
    if (d.art === "zahl") {
      e.value = String(v);
      const einheit = T.einstellungen[k as Schluessel].einheit;
      a.textContent = `${v}${einheit ? " " + einheit : ""}`;
    } else {
      e.checked = Boolean(v);
      a.textContent = v ? "ja" : "nein";
    }
    const geaendert = v !== (standardwerte() as Record<string, number | boolean>)[k];
    a.classList.toggle("geaendert", geaendert);
  }

  private aktualisiereAlle(): void {
    for (const [k, d] of Object.entries(DEFINITIONEN) as [string, Definition][]) {
      this.setzeAnzeige(k, d);
    }
  }

  /** Übernimmt Werte, die an anderer Stelle geändert wurden (Pausenmenü). */
  setzeWerte(w: Werte): void {
    this.werte = w;
    this.aktualisiereAlle();
  }

  zuruecksetzen(): void {
    this.werte = standardwerte();
    speichern(this.speicher, this.werte, true);
    this.aktualisiereAlle();
    this.beiAenderung(this.werte);
    this.melde("Standardwerte wiederhergestellt.");
  }

  async kopieren(): Promise<void> {
    const text = alsText(this.werte, VERSION, new Date().toISOString().slice(0, 10));
    try {
      await navigator.clipboard.writeText(text);
      this.ausweich.hidden = true;
      this.melde("Werte kopiert. Sie lassen sich jetzt als Text einfügen.");
    } catch {
      // Ausweg, falls der Browser das Kopieren verweigert: Text markieren.
      this.ausweich.value = text;
      this.ausweich.hidden = false;
      this.ausweich.select();
      this.melde("Kopieren nicht erlaubt. Text ist markiert, bitte mit Strg+C kopieren.");
    }
  }

  private melde(text: string): void {
    this.meldung.textContent = text;
  }

  zeigeBildrate(fps: number): void {
    const e = this.element.querySelector(".bildrate");
    if (e) e.textContent = `${Math.round(fps)} B/s`;
  }

  get offen(): boolean {
    return !this.element.hidden;
  }

  oeffnen(): void {
    this.element.hidden = false;
    this.melde("");
  }

  schliessen(): void {
    this.element.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
  }
}
