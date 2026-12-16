// Eingabe von Trackball, Maus und Tastatur (F01-S02, F01-S03, F01-S04).
//
// Steuerungsschema (Phase 1):
//   Zeigegerät bewegen      Perle anstoßen, bezogen auf die Blickrichtung
//   linke / rechte Taste    auftauchen / abtauchen (Spiel allein mit Trackball)
//   Mausrad / Scrollring    Blickrichtung drehen
//   W A S D, Pfeil hoch/runter   bewegen
//   Leertaste / Umschalt    auftauchen / abtauchen (alternativ R / F)
//   Q / E, Pfeil links/rechts    Blickrichtung drehen
//   T / G, Bild auf/ab           Blick heben / senken (F01-S03/AK5, T259)
// Die Wirkungen von Zeigegerät und Tastatur addieren sich, ebenso die des
// Gamepads (F01-S09, Abfrage und Umrechnung in src/gamepad.ts). Die Tasten
// sind die Standardbelegung; seit F01-S10 gilt die eigene Belegung aus
// src/belegung.ts.
//
// Die Umrechnung in Bewegungsrichtungen ist als reine Funktion getrennt von
// der Ereignisbehandlung, damit sie ohne Browser testbar ist.

import {
  aktivIn,
  istSpieltaste,
  STANDARD_TASTEN,
  type Aktion,
  type Tastenbelegung,
} from "./belegung";
import { RUHE, type Lage } from "./gamepad";
import { mal, normiert, laenge, plus, v3, type V3 } from "./physik/vektor";

/** Tasten, die einmalig eine Funktion auslösen. */
export const FUNKTIONSTASTEN = {
  start: ["Enter", "NumpadEnter"],
  hilfe: ["KeyH", "F1"],
  // Nur mit Strg + Alt (Spielfassung, F05-S06; Begründung in src/config.ts).
  einstellungen: ["KeyJ"],
  neustart: ["KeyN"],
  // Wechsel zwischen Bauen und Probe in der Werkstatt (F07-S02/AK3); im
  // Spiel ohne Wirkung.
  probe: ["KeyP"],
} as const;

export type Funktion = keyof typeof FUNKTIONSTASTEN;

/** Tasten, mit denen Knöpfe, Regler und Schalter bedient werden. */
const BEDIENTASTEN = new Set([
  "Enter",
  "NumpadEnter",
  "Space",
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

/** Tasten, die bei stehendem Spiel Regler in großen Schritten verstellen und Listen rollen. */
const BLAETTERTASTEN = new Set(["PageUp", "PageDown", "Home", "End"]);

export function aktiv(
  gedrueckt: ReadonlySet<string>,
  a: Aktion,
  b: Tastenbelegung = STANDARD_TASTEN,
): boolean {
  return aktivIn(b, a, gedrueckt);
}

/**
 * Waagrechte Richtungen zur Blickrichtung `gier` (Bogenmaß).
 * Gier 0 blickt in Richtung −z.
 */
export function richtungen(gier: number): { vorne: V3; rechts: V3 } {
  return {
    vorne: v3(-Math.sin(gier), 0, -Math.cos(gier)),
    rechts: v3(Math.cos(gier), 0, -Math.sin(gier)),
  };
}

export interface Maustasten {
  auf: boolean;
  ab: boolean;
}

const begrenzt = (v: number) => Math.min(Math.max(v, -1), 1);

/**
 * Schub aus Tastatur, Maustasten und Gamepad, je Achse −1 bis 1. Die
 * Wirkungen addieren sich; waagrecht ist der Schub zusammen auf die Länge 1
 * begrenzt, senkrecht auf ±1, damit zwei Geräte zugleich nicht schneller
 * machen als eines (F01-S03/AK2, F01-S09/AK5).
 */
export function schubAus(
  gedrueckt: ReadonlySet<string>,
  maus: Maustasten,
  gier: number,
  pad: Lage = RUHE,
  b: Tastenbelegung = STANDARD_TASTEN,
): V3 {
  const f = +aktiv(gedrueckt, "vor", b) - +aktiv(gedrueckt, "zurueck", b) + pad.vor;
  const s = +aktiv(gedrueckt, "rechts", b) - +aktiv(gedrueckt, "links", b) + pad.seite;
  const { vorne, rechts } = richtungen(gier);
  let waagrecht = plus(mal(vorne, f), mal(rechts, s));
  if (laenge(waagrecht) > 1) waagrecht = normiert(waagrecht);
  const auf = aktiv(gedrueckt, "auf", b) || maus.auf;
  const ab = aktiv(gedrueckt, "ab", b) || maus.ab;
  return v3(waagrecht.x, begrenzt(+auf - +ab + pad.auf - pad.ab), waagrecht.z);
}

/**
 * Stoß aus der Zeigerbewegung (Bildpunkte). Kugel oder Maus nach vorn
 * (Zeiger nach oben, dy < 0) bewegt die Perle nach vorn.
 */
export function stossAus(
  dx: number,
  dy: number,
  gier: number,
  empfindlichkeit: number,
  umkehren: boolean,
): V3 {
  const { vorne, rechts } = richtungen(gier);
  const f = umkehren ? dy : -dy;
  return mal(plus(mal(vorne, f), mal(rechts, dx)), empfindlichkeit);
}

/**
 * Drehrichtung der Blickrichtung aus Tastatur und rechtem Stick des
 * Gamepads: −1 links, 1 rechts, zusammen begrenzt (F01-S09/AK2, AK5).
 */
export function drehungAus(
  gedrueckt: ReadonlySet<string>,
  pad: Lage = RUHE,
  b: Tastenbelegung = STANDARD_TASTEN,
): number {
  return begrenzt(
    +aktiv(gedrueckt, "drehenRechts", b) -
      +aktiv(gedrueckt, "drehenLinks", b) +
      pad.drehen,
  );
}

/**
 * Heben (positiv) oder Senken (negativ) des Blicks aus rechtem Stick und
 * Tastatur, zusammen −1 bis 1 (F01-S09/AK2, AK11, F01-S03/AK5). Grundeinstellung:
 * Stick nach vorn hebt den Blick; `umkehren` dreht das um, wie in
 * Flugspielen. Die Tasten tragen ihre Richtung im Namen und kehren sich
 * nicht um (Entscheidung in E50).
 */
export function hebungAus(
  pad: Lage,
  umkehren: boolean,
  gedrueckt: ReadonlySet<string> = new Set(),
  b: Tastenbelegung = STANDARD_TASTEN,
): number {
  const stick = begrenzt(pad.heben);
  const tasten = +aktiv(gedrueckt, "blickHeben", b) - +aktiv(gedrueckt, "blickSenken", b);
  const h = begrenzt((umkehren ? -stick : stick) + tasten);
  return h === 0 ? 0 : h;
}

/** Rastungen eines Mausrads aus einem WheelEvent, unabhängig vom Gerät. */
export function rastenAus(deltaY: number, deltaMode: number): number {
  if (deltaMode === 1) return deltaY / 3; // Zeilen
  if (deltaMode === 2) return deltaY; // Seiten
  return deltaY / 100; // Bildpunkte
}

/**
 * Sammelt Eingaben zwischen zwei Bildern. Zeigerbewegung, Maustasten und
 * Mausrad zählen nur bei gefangenem Zeiger, damit das Bedienen von
 * Menüs die Perle nicht bewegt.
 */
export class Eingabe {
  readonly gedrueckt = new Set<string>();
  readonly maus: Maustasten = { auf: false, ab: false };
  /** Eigene Belegung der Tastatur (F01-S10). */
  belegung: Tastenbelegung = STANDARD_TASTEN;
  /**
   * Fragt den Browser direkt. Ein zwischengespeicherter Wert wäre zu spät:
   * Das Ereignis „pointerlockchange“ kann nach dem ersten Mausereignis bei
   * bereits gefangenem Zeiger eintreffen.
   */
  get zeigerGefangen(): boolean {
    return document.pointerLockElement === this.ziel;
  }
  private dx = 0;
  private dy = 0;
  private rasten = 0;
  /** Wird bei Funktionstasten aufgerufen (nur beim ersten Drücken). */
  beiFunktion: (f: Funktion) => void = () => {};
  /** Wird aufgerufen, wenn der Zeiger gefangen oder freigegeben wird. */
  beiZeigerfang: (gefangen: boolean) => void = () => {};
  /** Escape ohne gefangenen Zeiger. */
  beiEscape: () => void = () => {};
  /** true, solange Bedienelemente Vorrang vor Spieltasten haben (Spiel steht). */
  bedienungHatVorrang: () => boolean = () => false;

  constructor(private readonly ziel: HTMLElement) {
    window.addEventListener("keydown", (e) => this.taste(e, true));
    window.addEventListener("keyup", (e) => this.taste(e, false));
    window.addEventListener("blur", () => this.loslassen());
    document.addEventListener("mousemove", (e) => {
      if (!this.zeigerGefangen) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    document.addEventListener("mousedown", (e) => {
      if (!this.zeigerGefangen) return;
      if (e.button === 0) this.maus.auf = true;
      if (e.button === 2) this.maus.ab = true;
    });
    document.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.maus.auf = false;
      if (e.button === 2) this.maus.ab = false;
    });
    ziel.addEventListener("contextmenu", (e) => e.preventDefault());
    document.addEventListener(
      "wheel",
      (e) => {
        if (!this.zeigerGefangen) return;
        e.preventDefault();
        this.rasten += rastenAus(e.deltaY, e.deltaMode);
      },
      { passive: false },
    );
    document.addEventListener("pointerlockchange", () => {
      if (!this.zeigerGefangen) this.maus.auf = this.maus.ab = false;
      this.beiZeigerfang(this.zeigerGefangen);
    });
  }

  private taste(e: KeyboardEvent, unten: boolean): void {
    // Losgelassen ist losgelassen, wo auch immer: Sonst bliebe eine Taste
    // hängen, die während des Umbelegens gehalten wurde und danach keine
    // Spieltaste mehr ist (Befund N2 der Prüfung Phase 15).
    if (!unten) this.gedrueckt.delete(e.code);
    // In Textfeldern gehören Tasten dem Feld. Regler und Schalter im
    // Einstellungsfeld lassen die Spieltasten durch, damit beim Justieren
    // weitergespielt werden kann.
    const t = e.target;
    const imTextfeld =
      t instanceof HTMLTextAreaElement ||
      t instanceof HTMLSelectElement ||
      (t instanceof HTMLInputElement && !["range", "checkbox"].includes(t.type));
    if (imTextfeld) {
      // Escape verlässt das Textfeld, danach wirken die Spieltasten wieder.
      if (unten && e.code === "Escape") (t as HTMLElement).blur();
      return;
    }
    // Steht das Spiel (Pausenmenü, Tafeln), gehören Bedientasten dem
    // fokussierten Knopf, Regler oder Schalter. So ist das Menü allein mit der
    // Tastatur bedienbar (Befund M1 der Prüfung Phase 3, F01-S03/AK3).
    const bedienelement = t instanceof HTMLButtonElement || t instanceof HTMLInputElement;
    if (bedienelement && this.bedienungHatVorrang() && BEDIENTASTEN.has(e.code)) return;
    // Blättertasten gehören bei stehendem Spiel immer dem Menü: große Schritte
    // am Regler, Rollen langer Listen (Befund N1 der Prüfung Phase 15).
    if (this.bedienungHatVorrang() && BLAETTERTASTEN.has(e.code)) return;
    if (istSpieltaste(this.belegung, e.code)) {
      e.preventDefault();
      if (unten) this.gedrueckt.add(e.code);
      else this.gedrueckt.delete(e.code);
      return;
    }
    if (!unten || e.repeat) return;
    if (e.code === "Escape") {
      if (!this.zeigerGefangen) this.beiEscape();
      return;
    }
    for (const [f, codes] of Object.entries(FUNKTIONSTASTEN) as [
      Funktion,
      readonly string[],
    ][]) {
      if (!codes.includes(e.code)) continue;
      // Das Einstellungsfeld öffnet nur Strg + Alt + J (F05-S06/AK2), auf
      // deutscher Tastatur auch Alt Gr + J, das der Browser als Strg + Alt
      // meldet. Alle übrigen Funktionen nur ohne Strg, Alt und Meta: Strg + H
      // bleibt dem Browser (Verlauf), Alt + N dem Betriebssystem (T171,
      // Befund N2 der Zwischenprüfung Phase 10).
      const versteckt = f === "einstellungen";
      const passt = versteckt
        ? e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey
        : !e.ctrlKey && !e.altKey && !e.metaKey;
      if (!passt) continue;
      e.preventDefault();
      this.beiFunktion(f);
    }
  }

  loslassen(): void {
    this.gedrueckt.clear();
    this.maus.auf = this.maus.ab = false;
  }

  /**
   * Fordert den Zeigerfang an. Liefert false, wenn der Browser ablehnt,
   * etwa kurz nach einer Freigabe per Escape.
   */
  zeigerFangen(): Promise<boolean> {
    try {
      const r = this.ziel.requestPointerLock() as unknown;
      if (r instanceof Promise)
        return r.then(
          () => true,
          () => false,
        );
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }

  zeigerFreigeben(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Liefert die seit dem letzten Abholen gesammelte Zeigerbewegung. */
  zeigerAbholen(): { dx: number; dy: number } {
    const r = { dx: this.dx, dy: this.dy };
    this.dx = this.dy = 0;
    return r;
  }

  /** Liefert die seit dem letzten Abholen gesammelten Rastungen des Mausrads. */
  rastenAbholen(): number {
    const r = this.rasten;
    this.rasten = 0;
    return r;
  }
}
