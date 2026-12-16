// Werkstatt für eigene Kammern (F07-S02, T202; Editorkonzept, Abschnitte
// „So arbeitet der Sponsor damit“ und „Zustände und Übergänge“).
//
// Links der Raum, rechts der Kammertext. Eine Drittelsekunde nach der letzten
// Änderung wird der Text gelesen (kammertext.ts); ist er gültig, zeigt der
// Raum den neuen Stand, sonst bleibt der letzte gültige stehen und die
// Meldung nennt den Grund. Die Bau-Kamera fliegt frei durch Wände, ohne
// seitliches Kippen, gedämpft wie die ruhige Kamera. Zwei Sekunden nach der
// letzten Änderung wird gesichert, sofern der Text die Größengrenzen
// einhält. Die Verknüpfung mit Spiel, Steuerung und Speicher liegt in
// main.ts; dieses Modul kennt nur Oberfläche, Text und Kamera.

import type { V3 } from "../physik/vektor";
import { T } from "../texte";
import type { Kammer } from "../welt/testkammer";
import { formatiereKammer, leseKammertext, type Leseergebnis } from "./kammertext";
import { aehnlichesKapitel } from "./einordnung";
import { Hintergrundpruefung } from "./hintergrundpruefung";
import { freigebbar, urteil, type Urteil } from "./pruefurteil";
import { ortAus, ortVon, type Elementbezug, type Ort } from "./meldungen";
import {
  AUF_FLAECHEN,
  aufEbene,
  bezugspunkt,
  elementUnter,
  flaecheUnter,
  fuegeAn,
  gerasterterSchritt,
  gerasterterVersatz,
  loesche,
  neuesElement,
  pfeilschritt,
  schnitt,
  verschiebe,
  versetzeAuf,
  WERKZEUGE,
  RASTER,
  eckeAm,
  forme,
  quaderVon,
  seiteFuer,
  type Seiten,
  type Flaechentreffer,
  type Strahl,
  type Werkzeug,
} from "./bauen";
import { Verlauf } from "./verlauf";
import { VERBINDBAR, verbinde, verbindungen } from "./verbinden";
import { felder, leseFeld, setzeFeld } from "./eigenschaften";

type Roh = Record<string, unknown>;

/**
 * Tasten für Werkzeuge (F07-S04/AK6; T229, T230): Ziffer n wählt das n-te
 * Werkzeug der Leiste, oben und auf dem Ziffernblock.
 */
const WERKZEUGTASTEN: Record<string, Werkzeug> = Object.fromEntries(
  WERKZEUGE.slice(0, 9).flatMap((w, i) => [
    [`Digit${i + 1}`, w],
    [`Numpad${i + 1}`, w],
  ]),
);
const PFEILE = {
  ArrowUp: "vor",
  ArrowDown: "zurueck",
  ArrowLeft: "links",
  ArrowRight: "rechts",
  PageUp: "hoch",
  PageDown: "runter",
} as const;

/** Raum und Hindernisse aus dem rohen Text, als Flächen für das Setzen mit der Maus. */
function flaechenAus(roh: Roh): { raum: Ort; hindernisse: Ort[] } | null {
  const raum = Array.isArray(roh.raum) && roh.raum.length === 6 ? ortVon(roh.raum) : null;
  if (!raum) return null;
  const hindernisse = Array.isArray(roh.hindernisse)
    ? roh.hindernisse.flatMap((h: unknown) =>
        Array.isArray(h) && h.length === 6
          ? [ortVon(h)].filter((o): o is Ort => !!o)
          : [],
      )
    : [];
  return { raum, hindernisse };
}

/** Laufendes Ziehen eines gewählten Elements mit der linken Maustaste. */
interface Zug {
  bezug: Elementbezug;
  /** Text vor dem Ziehen; jede Bewegung rechnet von ihm aus, ohne Rundungsfehler aufzuhäufen. */
  roh: Roh;
  /** Griffpunkt auf der waagrechten Ebene, auf der das Element gezogen wird. */
  griff: V3 | null;
  /** Gegriffene Ecke beim Formen mit Umschalt; null beim Verschieben (T232). */
  ecke: Seiten | null;
  bewegt: boolean;
  letzter: string;
}

/** Wartezeit nach der letzten Änderung, bis der Text gelesen wird (ms). */
export const LESEPAUSE = 330;
/** Wartezeit nach der letzten Änderung, bis gesichert wird (ms, F07-S02/AK5). */
export const SICHERPAUSE = 2000;
/** Fluggeschwindigkeit der Bau-Kamera in Einheiten je Sekunde. */
const FLUGTEMPO = 6;
/** Drehung je Bildpunkt beim Ziehen mit der rechten Maustaste (Bogenmaß bzw. Grad). */
const DREHUNG = 0.004;
const NEIGUNG_JE_PUNKT = 0.2;

export interface BauKamera {
  pos: V3;
  gier: number;
  neigung: number;
}

/** Tasten der Bau-Kamera, wie die Spieltasten, ohne seitliches Kippen. */
const FLUG: Record<string, [number, number, number]> = {
  KeyW: [0, 0, 1],
  KeyS: [0, 0, -1],
  KeyA: [-1, 0, 0],
  KeyD: [1, 0, 0],
  KeyR: [0, 1, 0],
  KeyF: [0, -1, 0],
};

export class Werkstatt {
  readonly element: HTMLDivElement;
  readonly textfeld: HTMLTextAreaElement;
  private readonly meldung: HTMLParagraphElement;
  private readonly zustand: HTMLParagraphElement;
  private readonly koordinaten: HTMLParagraphElement;
  // Prüfung beim Bauen (F07-S03, T203): läuft im Hintergrund nach jeder
  // gültigen Lesung; eine neue Lesung bricht die laufende ab.
  private readonly pruefung = new Hintergrundpruefung();
  private readonly pruefzeile: HTMLParagraphElement;
  private readonly freigabeKnopf: HTMLButtonElement;
  private readonly massKnopf: HTMLButtonElement;
  /** Urteil zum Text `geprueftText`; nur dann darf freigegeben werden. */
  urteil: Urteil | null = null;
  private geprueftText: string | null = null;
  private freigegeben = false;
  private datei = "";
  private readonly hilfe: HTMLDivElement;
  private readonly fertigKnopf: HTMLButtonElement;
  private lesezeit: number | undefined;
  /** Eine Änderung wartet noch auf das Lesen nach der Lesepause. */
  private lesenOffen = false;
  private sicherzeit: number | undefined;
  private gesichertText = "";
  private fertigGefragt = false;
  /** Ein anderes Fenster hat die offene Kammer geändert (Befund M3). */
  private fremd = false;
  /** Letzte gültige Kammer; sie zeigt der Raum und mit ihr startet die Probe. */
  gueltig: Kammer | null = null;
  /** Ergebnis der letzten Lesung, für Tests und die Prüfung (T203). */
  letztes: Leseergebnis | null = null;
  readonly kamera: BauKamera = { pos: { x: 0, y: 4, z: 10 }, gier: 0, neigung: -15 };
  private gedrueckt = new Set<string>();
  private ziehen: { x: number; y: number } | null = null;
  private letzteZeit = 0;
  private schleife = 0;
  // Bauen mit der Maus (F07-S04, Spike S2 in T229).
  /** Gewähltes Werkzeug der Leiste. */
  werkzeug: Werkzeug = "waehlen";
  /** Gewähltes Element im Kammertext, oder null. */
  auswahl: Elementbezug | null = null;
  private zug: Zug | null = null;
  /** Nächster Klick auf ein Tor verbindet das gewählte Element (T233). */
  private verbinden = false;
  private readonly verbindenKnopf: HTMLButtonElement;
  /** Rasterweite beim Setzen, Ziehen und für Pfeile; 0 heißt aus (Schritte von 0,1, T232). */
  raster = RASTER;
  private readonly rasterKnopf: HTMLButtonElement;
  /** Eigenschaften des gewählten Elements (F07-S04/AK4, T234). */
  private readonly eigenschaftsfeld: HTMLDivElement;
  /** Gezeigter Stand des Felds; gleicher Stand baut nichts neu, der Fokus bleibt. */
  private eigenschaftsStand = "";
  private readonly werkzeugKnoepfe = new Map<Werkzeug, HTMLButtonElement>();
  // Gemeinsamer Verlauf für Text und Raum (F07-S05, T236).
  private verlauf = new Verlauf("");
  private readonly zurueckKnopf: HTMLButtonElement;
  private readonly vorKnopf: HTMLButtonElement;

  /** Gültige Kammer gelesen: Raum neu aufbauen. */
  beiGueltig: (k: Kammer) => void = () => {};
  /** Stelle eines Fehlers im Raum hervorheben, null hebt die Hervorhebung auf (F07-S03/AK1). */
  beiMarkierung: (ort: Ort | null) => void = () => {};
  /** Text sichern; liefert true, wenn es gelang. */
  beiSichern: (text: string) => boolean = () => true;
  beiProbe: () => void = () => {};
  beiFertig: () => void = () => {};
  /** Kammer mit diesem Text freigeben; liefert true, wenn es gelang. */
  beiFreigabe: (text: string) => boolean = () => false;
  /** Strahl der Kamera durch den Zeiger, in Bildschirmkoordinaten −1 bis 1. */
  strahlUnter: (x: number, y: number) => Strahl | null = () => null;
  /** Gewähltes Element im Raum zeigen, null hebt die Anzeige auf. */
  beiAuswahl: (ort: Ort | null) => void = () => {};
  /** Vorschau des Elements, das ein Klick setzen würde; null hebt sie auf. */
  beiVorschau: (ort: Ort | null) => void = () => {};
  /** Verbindungen von Schaltern, Lichtaugen und Sockeln zu ihren Toren (T233). */
  beiVerbindungen: (linien: [V3, V3][]) => void = () => {};

  constructor(
    eltern: HTMLElement,
    private readonly leinwand: HTMLElement,
  ) {
    const W = T.werkstatt;
    this.element = document.createElement("div");
    this.element.id = "werkstatt";
    this.element.className = "werkstatt";
    this.element.hidden = true;
    // Klicks und Tasten in der Werkstatt erreichen das Spiel nicht.
    this.element.addEventListener("click", (e) => e.stopPropagation());

    const titel = document.createElement("h1");
    titel.textContent = W.titel;
    const bedienung = document.createElement("p");
    bedienung.className = "werkstatt-bedienung";
    bedienung.textContent = W.bedienung;

    this.textfeld = document.createElement("textarea");
    this.textfeld.className = "werkstatt-text";
    this.textfeld.spellcheck = false;
    this.textfeld.setAttribute("aria-label", W.titel);
    // Getippter Text beendet einen laufenden Zug, sonst überschriebe ihn die
    // nächste Mausbewegung (T238, dieselbe Fehlerklasse wie Entf im Zug).
    this.textfeld.addEventListener("input", () => {
      this.zugBeenden();
      this.geaendert();
    });
    // Rückgängig des Textfelds selbst (etwa über das Kontextmenü) wirkt auf
    // den gemeinsamen Verlauf (F07-S05, T236); der eigene Verlauf des Felds
    // ginge verloren, sobald die Werkstatt den Text selbst setzt.
    this.textfeld.addEventListener("beforeinput", (e) => {
      if (e.inputType !== "historyUndo" && e.inputType !== "historyRedo") return;
      e.preventDefault();
      if (e.inputType === "historyUndo") this.rueckgaengig();
      else this.wiederholen();
    });

    this.meldung = document.createElement("p");
    this.meldung.className = "werkstatt-meldung";
    this.meldung.setAttribute("role", "status");
    this.zustand = document.createElement("p");
    this.zustand.className = "werkstatt-zustand";
    // Speicherfehler und Änderungen aus anderen Fenstern werden vorgelesen (T244).
    this.zustand.setAttribute("role", "status");
    this.pruefzeile = document.createElement("p");
    this.pruefzeile.className = "werkstatt-pruefung";
    this.pruefzeile.setAttribute("role", "status");
    this.koordinaten = document.createElement("p");
    this.koordinaten.className = "werkstatt-koordinaten";

    this.hilfe = document.createElement("div");
    this.hilfe.className = "werkstatt-hilfe";
    this.hilfe.hidden = true;
    const tabelle = document.createElement("table");
    for (const [feld, sinn, beispiel] of W.format) {
      const zeile = tabelle.insertRow();
      const a = zeile.insertCell();
      a.textContent = feld;
      const b = zeile.insertCell();
      b.textContent = sinn;
      const c = zeile.insertCell();
      const code = document.createElement("code");
      code.textContent = beispiel;
      c.append(code);
    }
    this.hilfe.append(tabelle);

    const knopf = (text: string, aktion: string, wenn: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.dataset.aktion = aktion;
      b.addEventListener("click", wenn);
      return b;
    };
    this.fertigKnopf = knopf(W.fertig, "werkstatt-fertig", () => this.fertig());
    const knoepfe = document.createElement("div");
    knoepfe.className = "menue-knoepfe";
    knoepfe.append(
      knopf(W.probe, "werkstatt-probe", () => this.beiProbe()),
      (this.freigabeKnopf = knopf(W.pruefung.freigeben, "werkstatt-freigeben", () =>
        this.freigeben(),
      )),
      (this.massKnopf = knopf(
        W.pruefung.mass,
        "werkstatt-mass",
        () => void this.messe(),
      )),
      knopf(W.kurzhilfe, "werkstatt-hilfe", () => this.hilfeUmschalten()),
      this.fertigKnopf,
    );

    // Werkzeugleiste (F07-S04/AK1, AK6): Knöpfe mit Tastatur erreichbar,
    // dazu die Ziffern 1 bis 9 außerhalb des Textfelds.
    const Z = W.werkzeuge;
    const leiste = document.createElement("div");
    leiste.className = "werkstatt-werkzeuge";
    leiste.setAttribute("role", "toolbar");
    leiste.setAttribute("aria-label", Z.titel);
    for (const w of WERKZEUGE) {
      const b = knopf(Z[w], `werkzeug-${w}`, () => this.waehleWerkzeug(w));
      this.werkzeugKnoepfe.set(w, b);
      leiste.append(b);
    }
    // Rückgängig und Wiederholen als Knöpfe (F07-S05/AK1).
    this.zurueckKnopf = knopf(Z.rueckgaengig, "werkstatt-rueckgaengig", () =>
      this.rueckgaengig(),
    );
    this.vorKnopf = knopf(Z.wiederholen, "werkstatt-wiederholen", () =>
      this.wiederholen(),
    );
    // Verbinden (F07-S04/AK3): nach dem gewählten Schalter das Tor anklicken.
    this.verbindenKnopf = knopf(Z.verbinden, "werkstatt-verbinden", () =>
      this.setzeVerbinden(!this.verbinden),
    );
    this.verbindenKnopf.disabled = true;
    // Raster an oder aus (F07-S04/AK2, T232).
    this.rasterKnopf = knopf(Z.raster, "werkstatt-raster", () => this.schalteRaster());
    this.rasterKnopf.setAttribute("aria-pressed", "true");
    leiste.append(
      this.verbindenKnopf,
      this.rasterKnopf,
      this.zurueckKnopf,
      this.vorKnopf,
    );
    const mausbedienung = document.createElement("p");
    mausbedienung.className = "werkstatt-bedienung";
    mausbedienung.textContent = Z.bedienung;
    this.waehleWerkzeug("waehlen");
    this.eigenschaftsfeld = document.createElement("div");
    this.eigenschaftsfeld.className = "werkstatt-eigenschaften";
    this.eigenschaftsfeld.setAttribute("role", "group");
    this.eigenschaftsfeld.setAttribute("aria-label", W.eigenschaften.titel);
    this.eigenschaftsfeld.hidden = true;

    this.element.append(
      titel,
      bedienung,
      leiste,
      mausbedienung,
      this.eigenschaftsfeld,
      this.textfeld,
      this.meldung,
      this.pruefzeile,
      this.zustand,
      this.koordinaten,
      knoepfe,
      this.hilfe,
    );
    eltern.append(this.element);

    // Bau-Kamera: Tasten nur, wenn nicht ins Textfeld getippt wird
    // (Befund M3 der Prüfung Phase 12), Drehen bei gedrückter rechter Taste.
    window.addEventListener("keydown", (e) => {
      if (!this.offen) return;
      // Strg + Z und Strg + Y (auch Strg + Umschalt + Z) wirken überall in der
      // Werkstatt auf den gemeinsamen Verlauf, auch im Textfeld (F07-S05/AK1).
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        (e.code === "KeyZ" || e.code === "KeyY")
      ) {
        e.preventDefault();
        if (e.code === "KeyY" || e.shiftKey) this.wiederholen();
        else this.rueckgaengig();
        return;
      }
      if (this.imTextfeld(e)) return;
      if (e.code in FLUG) this.gedrueckt.add(e.code);
      else this.bautaste(e);
    });
    window.addEventListener("keyup", (e) => this.gedrueckt.delete(e.code));
    window.addEventListener("blur", () => {
      this.gedrueckt.clear();
      this.zugBeenden();
    });
    // Schließen oder Verbergen des Tabs sichert sofort, ohne die Sicherpause
    // von zwei Sekunden abzuwarten (Befund N4 der Prüfung Phase 14, T245).
    window.addEventListener("pagehide", () => this.sichereJetzt());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "hidden") return;
      // Verborgen wie ein Fensterwechsel, auch ohne Fokusverlust (T249,
      // Befund N3): Flugtasten los, ein Zug endet als ein Schritt; danach
      // sichern, damit der Zug mitgesichert ist.
      this.gedrueckt.clear();
      this.zugBeenden();
      this.sichereJetzt();
    });
    leinwand.addEventListener("mousedown", (e) => {
      if (!this.offen) return;
      if (e.button === 2) this.ziehen = { x: e.clientX, y: e.clientY };
      if (e.button === 0) this.klick(e.clientX, e.clientY, e.shiftKey);
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 2) this.ziehen = null;
      if (e.button === 0) this.zugBeenden();
    });
    leinwand.addEventListener("mouseleave", () => this.beiVorschau(null));
    leinwand.addEventListener("mousemove", (e) => {
      if (!this.offen) return;
      if (this.zug) this.zieheWeiter(e.clientX, e.clientY);
      if (this.ziehen) {
        this.kamera.gier -= (e.clientX - this.ziehen.x) * DREHUNG;
        this.kamera.neigung = Math.max(
          -80,
          Math.min(
            80,
            this.kamera.neigung - (e.clientY - this.ziehen.y) * NEIGUNG_JE_PUNKT,
          ),
        );
        this.ziehen = { x: e.clientX, y: e.clientY };
      }
      this.zeigeKoordinaten(e.clientX, e.clientY);
    });
  }

  get offen(): boolean {
    return !this.element.hidden;
  }

  private imTextfeld(e: Event): boolean {
    const t = e.target;
    // Auch Auswahllisten des Eigenschaftsfelds behalten ihre Tasten (T234):
    // Pfeile wählen dort eine Richtung, Ziffern wechseln kein Werkzeug.
    return (
      t instanceof HTMLTextAreaElement ||
      t instanceof HTMLInputElement ||
      t instanceof HTMLSelectElement
    );
  }

  /** Öffnet die Werkstatt mit einem Kammertext; liest ihn sofort. */
  oeffne(text: string, datei: string, freigegeben = false): void {
    this.fremd = false;
    this.freigegeben = freigegeben;
    this.urteil = null;
    this.geprueftText = null;
    this.datei = datei;
    this.textfeld.value = text;
    this.gesichertText = text;
    this.gueltig = null;
    this.fertigGefragt = false;
    this.fertigKnopf.textContent = T.werkstatt.fertig;
    this.zustand.textContent = T.werkstatt.gesichert;
    // Jede Kammer beginnt ohne Auswahl und mit dem Werkzeug „Wählen“, und mit
    // einem neuen Verlauf; er gilt, solange die Werkstatt offen ist (F07-S05/AK3).
    this.auswahl = null;
    this.zug = null;
    this.waehleWerkzeug("waehlen");
    this.verlauf = new Verlauf(text);
    this.verlaufKnoepfe();
    const e = this.lies();
    // Startblick: hinter und über dem Start, Blick in die Kammer (−z).
    const s = e.art === "kammer" ? e.kammer.start : null;
    if (s) {
      this.kamera.pos = { x: s.x, y: s.y + 2, z: s.z + 4 };
      this.kamera.gier = 0;
      this.kamera.neigung = -15;
    }
    this.zeige();
  }

  /** Zeigt das Werkstattfeld (auch nach einer Probe) und startet die Bau-Kamera. */
  zeige(): void {
    this.element.hidden = false;
    this.letzteZeit = performance.now();
    cancelAnimationFrame(this.schleife);
    const schritt = (t: number) => {
      this.fliege(Math.min(0.1, (t - this.letzteZeit) / 1000));
      this.letzteZeit = t;
      if (this.offen) this.schleife = requestAnimationFrame(schritt);
    };
    this.schleife = requestAnimationFrame(schritt);
    this.textfeld.focus();
  }

  /** Verbirgt das Feld (Probe oder Verlassen); offene Änderungen werden gesichert. */
  verberge(): void {
    // Ein laufender Zug wird ein Schritt im Verlauf, wie beim Loslassen
    // (Befund M1 der Prüfung Phase 14, T245); vorher ging er verloren.
    this.zugBeenden();
    this.sichereJetzt();
    // Eine laufende Prüfung oder Schwierigkeitsmessung endet mit der
    // Werkstatt; der Worker wird dabei beendet (Befund N1, Prüfung Phase 13).
    this.pruefung.abbrechen();
    this.element.hidden = true;
    this.gedrueckt.clear();
    this.ziehen = null;
    this.zug = null;
    // Probe oder Verlassen beenden ein angefangenes Verbinden (T233).
    this.setzeVerbinden(false);
    cancelAnimationFrame(this.schleife);
  }

  private fliege(dt: number): void {
    let [rechts, hoch, vor] = [0, 0, 0];
    for (const c of this.gedrueckt) {
      const r = FLUG[c];
      if (!r) continue;
      rechts += r[0];
      hoch += r[1];
      vor += r[2];
    }
    if (rechts === 0 && hoch === 0 && vor === 0) return;
    const g = this.kamera.gier;
    const s = FLUGTEMPO * dt;
    const p = this.kamera.pos;
    this.kamera.pos = {
      x: p.x + (Math.cos(g) * rechts - Math.sin(g) * vor) * s,
      y: p.y + hoch * s,
      z: p.z + (-Math.sin(g) * rechts - Math.cos(g) * vor) * s,
    };
  }

  /** Strahl unter einem Punkt des Bildschirms. */
  private strahl(cx: number, cy: number): Strahl | null {
    const r = this.leinwand.getBoundingClientRect();
    return this.strahlUnter(
      ((cx - r.left) / r.width) * 2 - 1,
      -((cy - r.top) / r.height) * 2 + 1,
    );
  }

  /** Aktueller Text als Objekt, auch wenn er das Kammerformat noch nicht erfüllt (etwa eine ungerade Zahl Muscheln). */
  private roh(): Roh | null {
    const e = leseKammertext(this.textfeld.value, this.datei);
    if (e.art === "kammer") return e.roh;
    if (e.art === "syntax") return null;
    // Auch über einer Größengrenze bleibt der Text bearbeitbar, sonst ließe
    // sich etwa die 25. Muschel nicht mehr wählen oder löschen (Befund N1
    // der Prüfung Phase 14, T246).
    try {
      const r: unknown = JSON.parse(this.textfeld.value);
      return r && typeof r === "object" && !Array.isArray(r) ? (r as Roh) : null;
    } catch {
      return null;
    }
  }

  /** Fläche unter dem Zeiger, nach dem aktuellen Text. */
  private flaeche(s: Strahl | null, roh: Roh | null): Flaechentreffer | null {
    const f = roh && flaechenAus(roh);
    return s && f ? flaecheUnter(f, s) : null;
  }

  private zeigeKoordinaten(cx: number, cy: number): void {
    const roh = this.roh();
    const t = this.flaeche(this.strahl(cx, cy), roh);
    const p = t?.punkt;
    const f = (z: number) => T.format.zahl(Math.round(z * 10) / 10);
    this.koordinaten.textContent = p
      ? T.werkstatt.koordinaten(f(p.x), f(p.y), f(p.z))
      : T.werkstatt.keineFlaeche;
    // Vorschau dessen, was ein Klick setzen würde (Spike S2).
    this.beiVorschau(
      t && roh && !this.zug ? (this.neuesElement(t, roh)?.ort ?? null) : null,
    );
  }

  /** Element, das das gewählte Werkzeug an dieser Stelle setzen würde. */
  private neuesElement(
    t: Flaechentreffer,
    roh: Roh,
  ): { art: string; wert: unknown; ort: Ort | null } | null {
    const neu = neuesElement(this.werkzeug, t, roh, this.kamera.gier, this.raster);
    return neu && { ...neu, ort: ortVon(neu.wert) };
  }

  /** Werkzeug wählen; die Auswahl bleibt, die Vorschau folgt beim nächsten Zeigen. */
  waehleWerkzeug(w: Werkzeug): void {
    this.werkzeug = w;
    if (this.verbinden) this.setzeVerbinden(false);
    for (const [art, b] of this.werkzeugKnoepfe)
      b.setAttribute("aria-pressed", String(art === w));
    // Ohne Element an dieser Stelle (etwa Glocke an der Wand) keine Vorschau.
    this.beiVorschau(null);
  }

  /** Übernimmt einen mit der Maus geänderten Text, als hätte der Bauende ihn getippt. */
  private setzeText(roh: Roh, sofort = false): void {
    const text = formatiereKammer(roh);
    if (text === this.textfeld.value) return;
    this.textfeld.value = text;
    this.geaendert();
    // Jede Handlung ist ein Schritt; ein Zug mit der Maus erst an seinem Ende
    // (F07-S05/AK2).
    if (!this.zug) this.merke();
    this.zeigeAuswahl();
    if (sofort) this.lies();
  }

  /** Aktuellen Text als Schritt im Verlauf merken. */
  private merke(): void {
    this.verlauf.merke(this.textfeld.value);
    this.verlaufKnoepfe();
  }

  private verlaufKnoepfe(): void {
    this.zurueckKnopf.disabled = !this.verlauf.kannZurueck;
    this.vorKnopf.disabled = !this.verlauf.kannVor;
  }

  /** Einen Schritt zurück (F07-S05/AK1, AK4): Text, Raum und Prüfung folgen. */
  rueckgaengig(): void {
    this.springe(() => this.verlauf.zurueck());
  }

  /** Einen zurückgenommenen Schritt wiederholen (F07-S05/AK1). */
  wiederholen(): void {
    this.springe(() => this.verlauf.vor());
  }

  private springe(ziel: () => string | null): void {
    // Hat ein anderes Fenster die Kammer geändert, wirken die Werkzeuge nicht.
    if (this.fremd) return;
    // Ein laufender Zug und getippter Text in der Lesepause zählen zuerst als Schritt.
    this.zugBeenden();
    this.liesAusstehendes();
    const text = ziel();
    if (text === null) return;
    this.textfeld.value = text;
    this.geaendert();
    this.lies();
  }

  /** Zeigt das gewählte Element im Raum; fehlt es im Text, entfällt die Auswahl. */
  private zeigeAuswahl(): void {
    const roh = this.roh();
    const ort = this.auswahl && roh ? ortAus(roh, this.auswahl) : null;
    // Ein gerade unlesbarer Text (etwa eine offene Klammer beim Tippen) hebt
    // die Auswahl nicht auf; sie erscheint wieder, sobald er lesbar ist.
    if (!ort && roh) this.auswahl = null;
    this.beiAuswahl(ort);
    // Verbindungen folgen jedem lesbaren Stand (T233).
    if (roh) this.beiVerbindungen(verbindungen(roh));
    this.zeigeEigenschaften(roh);
    this.verbindenKnopf.disabled = !this.auswahl || !VERBINDBAR.has(this.auswahl.art);
    if (this.verbindenKnopf.disabled && this.verbinden) this.setzeVerbinden(false);
  }

  /**
   * Eigenschaften des gewählten Elements (F07-S04/AK4, T234): je Feld ein
   * Zahlenfeld, eine Auswahl oder ein Kontrollkästchen mit den Grenzen des
   * Formats. Eine Änderung ist ein Schritt wie eine Handlung mit der Maus.
   */
  private zeigeEigenschaften(roh: Roh | null): void {
    const E = T.werkstatt.eigenschaften;
    const e = this.auswahl;
    const liste = e && roh ? felder(roh, e) : [];
    const stand = JSON.stringify([e, liste, liste.map((f) => leseFeld(roh!, e!, f))]);
    if (stand === this.eigenschaftsStand) return;
    this.eigenschaftsStand = stand;
    const fokus = (document.activeElement as HTMLElement | null)?.dataset?.feld;
    this.eigenschaftsfeld.replaceChildren();
    this.eigenschaftsfeld.hidden = liste.length === 0;
    if (!e || !roh) return;
    for (const f of liste) {
      const name = document.createElement("label");
      name.textContent = `${E.feld[f.schluessel] ?? f.schluessel} `;
      const wert = leseFeld(roh, e, f);
      let feld: HTMLInputElement | HTMLSelectElement;
      if (f.art === "zahl") {
        const i = document.createElement("input");
        i.type = "number";
        i.min = String(f.min);
        i.max = String(f.max);
        i.step = String(f.schritt);
        i.value = typeof wert === "number" ? String(wert) : "";
        i.addEventListener("change", () =>
          this.setzeEigenschaft(f.schluessel, Number(i.value)),
        );
        feld = i;
      } else if (f.art === "schalter") {
        const i = document.createElement("input");
        i.type = "checkbox";
        i.checked = wert === true;
        i.addEventListener("change", () =>
          this.setzeEigenschaft(f.schluessel, i.checked),
        );
        // Tasten gehören dem Feld wie beim Textfeld (Befund N2 der Prüfung
        // Phase 14, T246): Das Spiel behandelt Kontrollkästchen sonst als
        // durchlässig, und Escape, P oder H wirkten auf die Werkstatt. Strg-
        // Kombinationen wie Strg + Z bleiben dem gemeinsamen Verlauf.
        i.addEventListener("keydown", (e) => {
          if (e.ctrlKey || e.metaKey) return;
          if (e.code === "Escape") i.blur();
          e.stopPropagation();
        });
        feld = i;
      } else {
        const s = document.createElement("select");
        f.richtungen.forEach((r, n) => {
          const o = document.createElement("option");
          o.value = String(n);
          o.textContent = E.richtung[r.join(",")] ?? r.join(", ");
          s.append(o);
        });
        if (wert === -1) {
          const o = document.createElement("option");
          o.value = "-1";
          o.textContent = E.andere;
          o.disabled = true;
          s.append(o);
        }
        s.value = String(wert);
        s.addEventListener("change", () =>
          this.setzeEigenschaft(f.schluessel, Number(s.value)),
        );
        feld = s;
      }
      feld.dataset.feld = f.schluessel;
      name.append(feld);
      this.eigenschaftsfeld.append(name);
      if (fokus === f.schluessel) feld.focus();
    }
  }

  private setzeEigenschaft(schluessel: string, wert: number | boolean): void {
    this.zugBeenden();
    const roh = this.roh();
    if (this.fremd || !this.auswahl || !roh) return;
    // Ein unveränderter Wert (etwa schon auf der Grenze) baut das Feld neu,
    // damit es den begrenzten Wert zeigt.
    this.eigenschaftsStand = "";
    this.setzeText(setzeFeld(roh, this.auswahl, schluessel, wert), true);
    this.zeigeEigenschaften(this.roh());
  }

  /**
   * Verbinden an- oder ausschalten; an nur mit einem gewählten Schalter,
   * Lichtauge oder Sockel (Tabelle „Bedienzustände des Editors“).
   */
  private setzeVerbinden(an: boolean): void {
    this.verbinden =
      an && !!this.auswahl && VERBINDBAR.has(this.auswahl.art) && !this.fremd;
    this.verbindenKnopf.setAttribute("aria-pressed", String(this.verbinden));
  }

  /** Läuft gerade ein Verbinden? Für Tests. */
  get verbindetGerade(): boolean {
    return this.verbinden;
  }

  /** Linke Maustaste im Raum: setzen mit einem Elementwerkzeug, sonst wählen und Ziehen beginnen. */
  private klick(cx: number, cy: number, umschalt = false): void {
    // Ein Zug, dessen Loslassen das Fenster nicht erreichte, endet hier (T238).
    this.zugBeenden();
    if (this.fremd) return;
    const s = this.strahl(cx, cy);
    const roh = this.roh();
    if (!s || !roh) return;
    const t = this.flaeche(s, roh);
    // Verbinden (F07-S04/AK3, T233): Ein Klick auf ein Tor verbindet das
    // gewählte Element damit; jeder Klick beendet das Verbinden.
    if (this.verbinden) {
      const ziel = elementUnter(roh, s, t?.abstand ?? Infinity);
      const quelle = this.auswahl;
      this.setzeVerbinden(false);
      if (quelle && ziel?.art === "tore" && ziel.index !== null)
        this.setzeText(verbinde(roh, quelle, ziel.index), true);
      return;
    }
    if (this.werkzeug !== "waehlen") {
      const neu = t && this.neuesElement(t, roh);
      if (!neu) return;
      const { roh: mit, bezug } = fuegeAn(roh, neu.art, neu.wert);
      this.auswahl = bezug;
      this.setzeText(mit, true);
      return;
    }
    this.auswahl = elementUnter(roh, s, t?.abstand ?? Infinity);
    this.zeigeAuswahl();
    if (!this.auswahl) return;
    // Griff auf der Höhe, an der der Strahl das Element trifft.
    const ort = ortAus(roh, this.auswahl);
    const ein = ort ? schnitt(s, ort) : null;
    const y = ein ? s.ursprung.y + s.richtung.y * Math.max(ein.ein, 0) : 0;
    const griff = aufEbene(s, y);
    // Mit Umschalt formt der Zug einen Quader an der gegriffenen Ecke (T232).
    const q = umschalt ? quaderVon(roh, this.auswahl) : null;
    this.zug = {
      bezug: this.auswahl,
      roh,
      griff,
      ecke: q && griff ? eckeAm(q, griff) : null,
      bewegt: false,
      letzter: "",
    };
    this.beiVorschau(null);
  }

  /**
   * Ziehen: Muscheln und Schalter wandern über die Flächen und wechseln dabei
   * auch auf Wand oder Decke; alle übrigen Elemente gleiten waagrecht auf der
   * Höhe des Griffs, im Raster.
   */
  private zieheWeiter(cx: number, cy: number): void {
    const z = this.zug!;
    const s = this.strahl(cx, cy);
    if (!s) return;
    let neu: Roh | null = null;
    const r = this.raster;
    // Die Lage rastet, nicht nur der Versatz (T249, Befund N5): beim Formen
    // die gegriffenen Seiten, beim Verschieben der Bezugspunkt.
    if (z.ecke && z.griff) {
      // Formen mit Umschalt (T232): die gegriffene Ecke folgt dem Zeiger.
      const p = aufEbene(s, z.griff.y);
      const q = quaderVon(z.roh, z.bezug);
      if (p && q) {
        const seite = (i: number, a: "x" | "z") => q[z.ecke![a] === "max" ? i + 3 : i]!;
        neu = forme(z.roh, z.bezug, z.ecke, {
          x: gerasterterVersatz(seite(0, "x"), p.x - z.griff.x, r),
          y: 0,
          z: gerasterterVersatz(seite(2, "z"), p.z - z.griff.z, r),
        });
      }
    } else if (AUF_FLAECHEN.has(z.bezug.art)) {
      const t = this.flaeche(s, z.roh);
      if (t) neu = versetzeAuf(z.roh, z.bezug, t, r);
    } else if (z.griff) {
      const p = aufEbene(s, z.griff.y);
      const b = bezugspunkt(z.roh, z.bezug);
      if (p && b)
        neu = verschiebe(z.roh, z.bezug, {
          x: gerasterterVersatz(b.x, p.x - z.griff.x, r),
          y: 0,
          z: gerasterterVersatz(b.z, p.z - z.griff.z, r),
        });
    }
    if (!neu) return;
    const text = formatiereKammer(neu);
    if (text === z.letzter) return;
    z.letzter = text;
    z.bewegt = true;
    this.setzeText(neu);
  }

  /** Ende des Ziehens: der Raum folgt sofort, ohne die Lesepause abzuwarten. */
  private zugBeenden(): void {
    const z = this.zug;
    this.zug = null;
    if (z?.bewegt && this.offen) {
      this.merke();
      this.lies();
    }
  }

  /** Tasten für Werkzeuge und das gewählte Element, außerhalb des Textfelds. */
  private bautaste(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const w = WERKZEUGTASTEN[e.code];
    if (w) {
      e.preventDefault();
      this.waehleWerkzeug(w);
      return;
    }
    if (e.code === "KeyV") {
      e.preventDefault();
      this.setzeVerbinden(!this.verbinden);
      return;
    }
    if (e.code === "KeyG") {
      e.preventDefault();
      this.schalteRaster();
      return;
    }
    if (!this.auswahl || this.fremd) return;
    // Entf oder ein Pfeil mitten im Ziehen oder Formen beendet den Zug zuerst.
    // Sonst rechnete die nächste Mausbewegung vom Stand vor dem Zug und holte
    // ein gelöschtes Element zurück oder verwarf den Pfeilschritt (T238,
    // gefunden beim Abgleich der Tabelle der Bedienzustände).
    if (this.zug && (e.code === "Delete" || e.code === "Backspace" || e.code in PFEILE))
      this.zugBeenden();
    const roh = this.roh();
    if (!roh) return;
    if (e.code === "Delete" || e.code === "Backspace") {
      e.preventDefault();
      const bezug = this.auswahl;
      this.auswahl = null;
      this.setzeText(loesche(roh, bezug), true);
      // Auch wenn der Text gleich bleibt (der Startpunkt lässt sich nicht
      // löschen), folgen Anzeige, Eigenschaftsfeld und Verbinden der Auswahl.
      this.zeigeAuswahl();
      return;
    }
    const p = PFEILE[e.code as keyof typeof PFEILE];
    if (!p) return;
    e.preventDefault();
    const schritt = pfeilschritt(p, this.kamera.gier, this.raster || 0.1);
    // Umschalt + Pfeil formt einen Quader: Die Seite in Blickrichtung wandert
    // (T232). Elemente ohne Quader verschieben sich wie ohne Umschalt. Der
    // erste Schritt bringt die Lage auf das Raster (T249, Befund N5).
    if (e.shiftKey && quaderVon(roh, this.auswahl)) {
      const seiten = seiteFuer(p, this.kamera.gier);
      const d = gerasterterSchritt(roh, this.auswahl, schritt, this.raster, seiten);
      this.setzeText(forme(roh, this.auswahl, seiten, d));
      return;
    }
    const d = gerasterterSchritt(roh, this.auswahl, schritt, this.raster);
    this.setzeText(verschiebe(roh, this.auswahl, d));
  }

  /** Raster an (0,5) oder aus (Schritte von 0,1), mit G oder dem Knopf (F07-S04/AK2, T232). */
  schalteRaster(): void {
    this.raster = this.raster > 0 ? 0 : RASTER;
    this.rasterKnopf.setAttribute("aria-pressed", String(this.raster > 0));
  }

  /**
   * Escape beim Bauen: zuerst Auswahl und Elementwerkzeug aufheben, erst
   * danach die Werkstatt verlassen (Tabelle „Bedienzustände des Editors“).
   */
  escape(): void {
    // Zuerst endet ein angefangenes Verbinden; die Auswahl bleibt.
    if (this.verbinden) {
      this.setzeVerbinden(false);
      return;
    }
    if (this.auswahl || this.werkzeug !== "waehlen") {
      // Der Zug wird ein Schritt im Verlauf (Befund M1, T245).
      this.zugBeenden();
      this.auswahl = null;
      // Über zeigeAuswahl, damit auch Eigenschaftsfeld und Knopf „Verbinden“
      // der Auswahl folgen (gefunden in T234).
      this.zeigeAuswahl();
      this.waehleWerkzeug("waehlen");
      return;
    }
    this.fertig();
  }

  private geaendert(): void {
    // Nach einer Änderung aus einem anderen Fenster bleibt dessen Hinweis stehen.
    this.zustand.textContent = this.fremd
      ? T.werkstatt.fremdGeaendert
      : T.werkstatt.nichtGesichert;
    // Jede Änderung hebt die Freigabe auf (main.ts setzt sie im Speicher zurück).
    this.freigegeben = false;
    this.knoepfeStellen();
    this.fertigGefragt = false;
    this.fertigKnopf.textContent = T.werkstatt.fertig;
    clearTimeout(this.lesezeit);
    clearTimeout(this.sicherzeit);
    this.lesenOffen = true;
    this.lesezeit = window.setTimeout(() => this.lies(), LESEPAUSE);
    // Zurück auf dem gesicherten Stand (etwa mit Strg + Z) ist nichts zu
    // sichern; die Anzeige sagt es, und „Fertig“ fragt nicht nach (Befund N4).
    if (!this.fremd && this.textfeld.value === this.gesichertText)
      this.zustand.textContent = T.werkstatt.gesichert;
    else this.sicherzeit = window.setTimeout(() => this.sichereJetzt(), SICHERPAUSE);
  }

  /**
   * Die Probe braucht einen gültigen Text (Befund M2 der Prüfung Phase 14,
   * T245). Vorher spielte sie still den letzten gültigen Stand, nach
   * Rückgängig sogar einen zurückgenommenen.
   */
  probeNichtMoeglich(): void {
    this.zustand.textContent = T.werkstatt.probeUngueltig;
    // P beendet ein angefangenes Verbinden auch ohne Probe (Tabelle der
    // Bedienzustände, Zeile „Verbinden“).
    this.setzeVerbinden(false);
  }

  /**
   * Liest eine noch ausstehende Änderung sofort. Die Probe startet sonst mit
   * dem Stand vor der Lesepause: Ein Pfeilschritt und gleich danach P hätte
   * die Kammer ohne den Schritt gezeigt (Tabelle „Bedienzustände des Editors“).
   */
  liesAusstehendes(): void {
    if (this.lesenOffen) this.lies();
  }

  /** Freigabe nur für den geprüften, unveränderten und gesicherten Text. */
  private knoepfeStellen(): void {
    const aktuell = this.geprueftText === this.textfeld.value;
    this.freigabeKnopf.disabled =
      this.freigegeben || this.fremd || !aktuell || !freigebbar(this.urteil);
    this.massKnopf.disabled = !this.freigegeben;
  }

  private async pruefe(e: Extract<Leseergebnis, { art: "kammer" }>): Promise<void> {
    const text = this.textfeld.value;
    this.urteil = null;
    this.geprueftText = null;
    this.pruefzeile.textContent = this.freigegeben
      ? T.werkstatt.pruefung.freigegeben
      : T.werkstatt.pruefung.laeuft;
    this.knoepfeStellen();
    const u = urteil(await this.pruefung.pruefe(e.roh, this.datei));
    if (u.art === "abgebrochen") return;
    this.urteil = u;
    this.geprueftText = text;
    // Unerreichbare Muschel oder zugebauter Startpunkt: Stelle im Raum (AK1, AK2).
    const ort = "element" in u ? ortAus(e.roh, u.element) : null;
    this.beiMarkierung(ort);
    if (!this.freigegeben)
      this.pruefzeile.textContent = ort
        ? `${u.meldung} ${T.kammermeldung.stelle}`
        : u.meldung;
    this.knoepfeStellen();
  }

  private freigeben(): void {
    if (!freigebbar(this.urteil) || this.geprueftText !== this.textfeld.value) return;
    if (!this.sichereJetzt() || !this.beiFreigabe(this.textfeld.value)) return;
    this.freigegeben = true;
    this.pruefzeile.textContent = T.werkstatt.pruefung.freigegeben;
    this.knoepfeStellen();
    this.massKnopf.focus();
  }

  /** Schwierigkeitsmaß auf Wunsch, nach der Freigabe (F07-S03/AK5). */
  private async messe(): Promise<void> {
    const e = leseKammertext(this.textfeld.value, this.datei);
    if (e.art !== "kammer") return;
    this.pruefzeile.textContent = T.werkstatt.pruefung.massLaeuft;
    const r = await this.pruefung.pruefe(e.roh, this.datei, true);
    // Abgebrochen heißt: Der Text hat sich geändert, die Anzeige stellt die
    // neue Prüfung. Ein Fehler bleibt nicht auf „Berechne …“ stehen (Befund N3).
    if (r.art === "abgebrochen") return;
    if (r.art !== "ergebnis" || r.wert === undefined) {
      this.pruefzeile.textContent = T.werkstatt.pruefung.massFehler;
      return;
    }
    const w = Math.round(r.wert * 10) / 10;
    this.pruefzeile.textContent = T.werkstatt.pruefung.massErgebnis(
      T.format.zahl(w),
      aehnlichesKapitel(w),
    );
  }

  /** Liest den Text; ein gültiger Stand ersetzt den Raum, sonst bleibt der alte. */
  lies(): Leseergebnis {
    clearTimeout(this.lesezeit);
    this.lesenOffen = false;
    // Getippter Text wird nach der Lesepause ein Schritt (F07-S05/AK2);
    // während eines Zugs zählt erst dessen Ende.
    if (!this.zug) this.merke();
    const e = leseKammertext(this.textfeld.value, this.datei);
    this.letztes = e;
    // Getippter Text kann das gewählte Element verschoben oder gelöscht haben.
    this.zeigeAuswahl();
    if (e.art === "kammer") {
      this.meldung.textContent = "";
      this.beiMarkierung(null);
      this.gueltig = e.kammer;
      this.beiGueltig(e.kammer);
      void this.pruefe(e);
    } else {
      const ort = e.art === "format" ? e.ort : null;
      this.meldung.textContent = ort
        ? `${e.meldung} ${T.kammermeldung.stelle}`
        : e.meldung;
      this.beiMarkierung(ort);
      this.pruefung.abbrechen();
      this.urteil = null;
      this.geprueftText = null;
      this.pruefzeile.textContent = T.werkstatt.pruefung.wartet;
      this.knoepfeStellen();
    }
    return e;
  }

  /**
   * Übernimmt einen Text, der außerhalb der Werkstatt geändert und gesichert
   * wurde, etwa beim Umbenennen aus dem Menü der Probe. Sonst wiche der
   * gesicherte Text vom Textfeld ab, und Freigeben schlüge still fehl
   * (Befund N4, Prüfung Phase 13).
   */
  uebernimmGesichert(text: string): void {
    if (text === this.textfeld.value) return;
    this.textfeld.value = text;
    this.gesichertText = text;
    this.lies();
  }

  /**
   * Ein anderes Fenster hat die Kammer geändert oder gelöscht, die hier offen
   * ist (F07-S01/AK4, Befund M3 der Prüfung Phase 13). Ab jetzt sichert diese
   * Werkstatt nichts mehr, sonst überschriebe sie die Arbeit des anderen
   * Fensters ohne Meldung. „Fertig“ fragt einmal nach und verlässt die
   * Werkstatt dann ohne zu sichern; erneutes Öffnen zeigt den neuen Stand.
   */
  fremdGeaendert(): void {
    // Ein laufender Zug endet sofort; sonst änderte er den Text weiter,
    // obwohl die Werkzeuge nicht mehr wirken (T249, Befund N3).
    this.zugBeenden();
    this.fremd = true;
    clearTimeout(this.sicherzeit);
    this.zustand.textContent = T.werkstatt.fremdGeaendert;
    this.knoepfeStellen();
  }

  /**
   * Der Browser hat nicht gespeichert, etwa weil der Speicher voll oder
   * gesperrt ist (Befund H1 der Prüfung Phase 14, T244). Die Zustandszeile
   * sagt es, statt „Gesichert.“ zu zeigen; „Fertig“ fragt dann nach.
   */
  speicherfehler(meldung: string): void {
    this.zustand.textContent = meldung;
  }

  /** Wurde die offene Kammer in einem anderen Fenster geändert? */
  get vonFremdGeaendert(): boolean {
    return this.fremd;
  }

  /**
   * Sichert den Text, sofern er die Größengrenzen einhält (F07-S02/AK5,
   * F07-S03/AK6). Ein unvollständiger Text wird gesichert: Er ist Arbeit des
   * Bauenden.
   */
  sichereJetzt(): boolean {
    clearTimeout(this.sicherzeit);
    if (this.fremd) return false;
    const text = this.textfeld.value;
    if (text === this.gesichertText) return true;
    const e = leseKammertext(text, this.datei);
    if (e.art === "zu-gross" || e.art === "grenze") return false;
    if (!this.beiSichern(text)) return false;
    this.gesichertText = text;
    this.zustand.textContent = T.werkstatt.gesichert;
    return true;
  }

  /** Verlassen; ist etwas nicht gesichert, wird einmal nachgefragt (F07-S02/AK5). */
  fertig(): void {
    if (!this.sichereJetzt() && !this.fertigGefragt) {
      this.fertigGefragt = true;
      this.fertigKnopf.textContent = T.werkstatt.fertigBestaetigen;
      this.fertigKnopf.focus();
      return;
    }
    this.beiFertig();
  }

  hilfeUmschalten(): void {
    this.hilfe.hidden = !this.hilfe.hidden;
  }
}
