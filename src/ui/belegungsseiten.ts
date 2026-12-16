import {
  AKTIONEN,
  anzeigename,
  belege,
  leere,
  padBelege,
  PAD_AUFGABEN,
  PAD_MENUE,
  PAD_TASTEN,
  STANDARD_PAD,
  STANDARD_TASTEN,
  tastenname,
  type Aktion,
  type Belegergebnis,
  type Padergebnis,
  type PadAufgabe,
  type Padbelegung,
  type Tastenbelegung,
} from "../belegung";
import { T } from "../texte";

/**
 * Meldung nach dem Belegen einer Taste der Tastatur (F01-S10/AK3, AK4).
 * `warLeer`: Der gewählte Platz war vorher leer; dann ist die Taste
 * verschoben, nicht getauscht (Befund N3 der Prüfung Phase 15).
 */
export function tastenmeldung(r: Belegergebnis, name: string, warLeer: boolean): string {
  const B = T.belegung;
  const n = name.trim() === "" ? B.dieseTaste : name;
  if (r.art === "gesperrt") return B.gesperrt(n);
  if (r.art === "letzte") return B.letzte(B.aktionen[r.aktion]);
  if (!r.getauscht) return "";
  const ort = B.aktionen[r.getauscht.aktion];
  return warLeer ? B.verschoben(n, ort) : B.getauscht(n, ort);
}

/** Name einer Gamepad-Taste, oder null außerhalb der Standardbelegung. */
const padName = (k: number): string | null =>
  Number.isInteger(k) && k >= 0 && k < PAD_TASTEN
    ? (T.belegung.padNamen[k] ?? null)
    : null;

/** Meldung nach dem Belegen einer Gamepad-Taste `k` für `aufgabe` (F01-S10/AK5). */
export function padmeldung(r: Padergebnis, k: number, aufgabe: PadAufgabe): string {
  const B = T.belegung;
  const name = padName(k);
  if (name === null) return B.padUnbekannt;
  if (r.art === "gesperrt") return B.padGesperrt(name, B.padAufgaben[aufgabe]);
  if (r.art === "tauschGesperrt")
    return B.padTauschGesperrt(
      name,
      B.padAufgaben[r.andere],
      padName(r.knopf) ?? String(r.knopf),
    );
  return r.getauscht ? B.getauscht(name, B.padAufgaben[r.getauscht]) : "";
}

// Seiten „Tasten belegen“ und „Gamepad belegen“ im Pausenmenü (F01-S10).
//
// Belegen läuft in zwei Schritten: Platz wählen (Klick, Eingabetaste, A am
// Gamepad), dann die neue Taste drücken. Solange ein Platz wartet, fängt die
// Seite Tastendrücke ab, bevor das Spiel, die Werkstatt oder das Menü sie
// sehen (Lauscher in der Fangphase am Fenster); so löst die gedrückte Taste
// nichts anderes aus. Escape bricht ab, ebenso ein Wechsel der Seite, das
// Schließen des Menüs und ein Fokusverlust des Fensters.

type Knopf = (text: string, aktion: string, wenn: () => void) => HTMLButtonElement;

/** Meldungszeile, die Bildschirmleser vorlesen. */
function meldungszeile(): HTMLParagraphElement {
  const p = document.createElement("p");
  p.className = "belegung-meldung";
  p.setAttribute("role", "status");
  return p;
}

function anleitung(text: string): HTMLParagraphElement {
  const p = document.createElement("p");
  p.className = "belegung-anleitung";
  p.textContent = text;
  return p;
}

export class Tastenseite {
  readonly element: HTMLDivElement;
  private belegung: Tastenbelegung = STANDARD_TASTEN;
  private fang: { aktion: Aktion; platz: 0 | 1 } | null = null;
  private readonly plaetze = new Map<string, HTMLButtonElement>();
  private readonly meldung = meldungszeile();
  beiAenderung: (b: Tastenbelegung) => void = () => {};

  constructor(knopf: Knopf, zurueck: () => void) {
    this.element = document.createElement("div");
    this.element.className = "menue-seite menue-belegung menue-tasten";
    this.element.hidden = true;
    const raster = document.createElement("div");
    raster.className = "belegung-raster";
    for (const a of AKTIONEN) {
      const name = document.createElement("span");
      name.className = "belegung-name";
      name.textContent = T.belegung.aktionen[a];
      raster.append(name);
      for (const platz of [0, 1] as const) {
        const b = knopf("", "platz", () => this.waehle(a, platz));
        b.dataset.taste = a;
        b.dataset.platz = String(platz);
        this.plaetze.set(`${a}:${platz}`, b);
        raster.append(b);
      }
    }
    const knoepfe = document.createElement("div");
    knoepfe.className = "menue-knoepfe";
    knoepfe.append(
      knopf(T.belegung.standard, "tasten-standard", () => this.standard()),
      knopf(T.menue.zurueck, "tasten-zurueck", zurueck),
    );
    this.element.append(
      anleitung(T.belegung.anleitungTasten),
      raster,
      this.meldung,
      knoepfe,
    );
    window.addEventListener("keydown", (e) => this.taste(e), { capture: true });
    window.addEventListener("blur", () => this.beende());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.beende();
    });
    this.zeichne();
  }

  /** Übernimmt die Belegung, etwa beim Öffnen des Menüs. */
  setze(b: Tastenbelegung): void {
    this.belegung = b;
    this.zeichne();
  }

  /** Wartet ein Platz auf eine Taste? */
  get wartet(): boolean {
    return this.fang !== null;
  }

  /** Bricht ein Belegen ab und leert die Meldung (Seitenwechsel, Menü zu). */
  zuruecksetzen(): void {
    this.beende();
    this.meldung.textContent = "";
  }

  /** Erster Platz, für den Fokus beim Öffnen der Seite. */
  get erster(): HTMLButtonElement {
    return this.plaetze.get("vor:0")!;
  }

  private waehle(aktion: Aktion, platz: 0 | 1): void {
    this.fang = { aktion, platz };
    this.meldung.textContent = "";
    this.zeichne();
  }

  private beende(): void {
    if (!this.fang) return;
    this.fang = null;
    this.zeichne();
  }

  private taste(e: KeyboardEvent): void {
    const f = this.fang;
    if (!f) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    const knopf = this.plaetze.get(`${f.aktion}:${f.platz}`)!;
    if (e.code === "Escape") {
      this.meldung.textContent = T.belegung.abgebrochen;
      this.beende();
      knopf.focus();
      return;
    }
    const name = tastenname(e.code, e.key);
    const warLeer = this.belegung[f.aktion][f.platz] === null;
    const r =
      e.code === "Delete" || e.code === "Backspace"
        ? leere(this.belegung, f.aktion, f.platz)
        : belege(this.belegung, f.aktion, f.platz, { code: e.code, name });
    this.meldung.textContent = tastenmeldung(r, name, warLeer);
    if (r.art === "belegt" && r.belegung !== this.belegung) {
      this.belegung = r.belegung;
      this.beiAenderung(r.belegung);
    }
    this.beende();
    knopf.focus();
  }

  private standard(): void {
    this.beende();
    this.belegung = STANDARD_TASTEN;
    this.zeichne();
    this.meldung.textContent = T.belegung.standardGesetzt;
    this.beiAenderung(STANDARD_TASTEN);
  }

  private zeichne(): void {
    const B = T.belegung;
    for (const a of AKTIONEN)
      for (const platz of [0, 1] as const) {
        const knopf = this.plaetze.get(`${a}:${platz}`)!;
        const wartet = this.fang?.aktion === a && this.fang.platz === platz;
        const x = this.belegung[a][platz];
        const taste = x ? anzeigename(x) : B.leer;
        knopf.textContent = wartet ? B.tasteDruecken : taste;
        knopf.classList.toggle("wartet", wartet);
        knopf.setAttribute(
          "aria-label",
          B.platz(B.aktionen[a], platz + 1, knopf.textContent),
        );
      }
  }
}

export class Padseite {
  readonly element: HTMLDivElement;
  private belegung: Padbelegung = STANDARD_PAD;
  private fang: PadAufgabe | null = null;
  private readonly plaetze = new Map<PadAufgabe, HTMLButtonElement>();
  private readonly tauschen: HTMLInputElement;
  private readonly meldung = meldungszeile();
  beiAenderung: (b: Padbelegung) => void = () => {};
  /** Ist ein Gamepad mit Standardbelegung verbunden? */
  gamepadDa: () => boolean = () => false;
  /** Ist nur ein Gamepad ohne Standardbelegung verbunden (Befund N3, T263)? */
  gamepadFremd: () => boolean = () => false;
  /** Startet (Rückruf) oder beendet (null) das Abfangen der nächsten Gamepad-Taste. */
  beiFang: (wenn: ((knopf: number) => void) | null) => void = () => {};

  constructor(knopf: Knopf, zurueck: () => void) {
    this.element = document.createElement("div");
    this.element.className = "menue-seite menue-belegung menue-padbelegung";
    this.element.hidden = true;
    const raster = document.createElement("div");
    raster.className = "belegung-raster belegung-raster-pad";
    for (const a of PAD_AUFGABEN) {
      const name = document.createElement("span");
      name.className = "belegung-name";
      name.textContent = T.belegung.padAufgaben[a];
      const b = knopf("", "padplatz", () => this.waehle(a));
      b.dataset.aufgabe = a;
      this.plaetze.set(a, b);
      raster.append(name, b);
    }
    const zeile = document.createElement("label");
    zeile.className = "menue-zeile";
    zeile.title = T.belegung.sticksTauschenHilfe;
    const name = document.createElement("span");
    name.textContent = T.belegung.sticksTauschen;
    this.tauschen = document.createElement("input");
    this.tauschen.type = "checkbox";
    this.tauschen.name = "sticksTauschen";
    const anzeige = document.createElement("output");
    this.tauschen.addEventListener("input", () => {
      this.beende();
      this.belegung = { ...this.belegung, sticksTauschen: this.tauschen.checked };
      this.zeichne();
      this.beiAenderung(this.belegung);
    });
    zeile.append(name, this.tauschen, anzeige);
    const knoepfe = document.createElement("div");
    knoepfe.className = "menue-knoepfe";
    knoepfe.append(
      knopf(T.belegung.standard, "pad-standard", () => this.standard()),
      knopf(T.menue.zurueck, "pad-zurueck", zurueck),
    );
    this.element.append(
      anleitung(T.belegung.anleitungPad),
      raster,
      zeile,
      this.meldung,
      knoepfe,
    );
    // Escape auf der Tastatur bricht ein Belegen am Gamepad ab.
    window.addEventListener(
      "keydown",
      (e) => {
        if (!this.fang || e.code !== "Escape") return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.abbrechen();
      },
      { capture: true },
    );
    window.addEventListener("blur", () => this.beende());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.beende();
    });
    this.zeichne();
  }

  setze(b: Padbelegung): void {
    this.belegung = b;
    this.zeichne();
  }

  get wartet(): boolean {
    return this.fang !== null;
  }

  get erster(): HTMLButtonElement {
    return this.plaetze.get("auf")!;
  }

  zuruecksetzen(): void {
    this.beende();
    this.meldung.textContent = "";
  }

  /** Bricht ein Belegen mit Meldung ab (Escape, Menü-Taste, Gamepad getrennt). */
  abbrechen(): void {
    if (!this.fang) return;
    const knopf = this.plaetze.get(this.fang)!;
    this.beende();
    this.meldung.textContent = T.belegung.abgebrochen;
    knopf.focus();
  }

  private waehle(a: PadAufgabe): void {
    if (!this.gamepadDa()) {
      this.beende();
      this.meldung.textContent = this.gamepadFremd()
        ? T.tafel.gamepadFremd
        : T.belegung.keinGamepad;
      return;
    }
    this.fang = a;
    this.meldung.textContent = "";
    this.zeichne();
    this.beiFang((k) => this.gefangen(k));
  }

  private beende(): void {
    if (!this.fang) return;
    this.fang = null;
    this.beiFang(null);
    this.zeichne();
  }

  private gefangen(k: number): void {
    const a = this.fang;
    if (!a) return;
    if (k === PAD_MENUE) {
      this.abbrechen();
      return;
    }
    const knopf = this.plaetze.get(a)!;
    const r = padBelege(this.belegung, a, k);
    this.fang = null;
    this.beiFang(null);
    this.meldung.textContent = padmeldung(r, k, a);
    if (r.art === "belegt") {
      this.belegung = r.belegung;
      this.beiAenderung(r.belegung);
    }
    this.zeichne();
    knopf.focus();
  }

  private standard(): void {
    this.beende();
    this.belegung = STANDARD_PAD;
    this.zeichne();
    this.meldung.textContent = T.belegung.standardGesetzt;
    this.beiAenderung(STANDARD_PAD);
  }

  private zeichne(): void {
    const B = T.belegung;
    for (const a of PAD_AUFGABEN) {
      const knopf = this.plaetze.get(a)!;
      const wartet = this.fang === a;
      knopf.textContent = wartet ? B.padDruecken : B.padNamen[this.belegung[a]]!;
      knopf.classList.toggle("wartet", wartet);
      knopf.setAttribute("aria-label", B.padPlatz(B.padAufgaben[a], knopf.textContent));
    }
    this.tauschen.checked = this.belegung.sticksTauschen;
    const anzeige = this.tauschen.nextElementSibling;
    if (anzeige)
      anzeige.textContent = this.belegung.sticksTauschen ? T.menue.ja : T.menue.nein;
  }
}
