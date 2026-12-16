// Tastenhilfe (F01-S03/AK4). Taste H blendet sie ein und aus; die
// Pausentafel zeigt sie ebenfalls. Ist ein Gamepad erkannt, zeigen Hilfe,
// Tafel und Menü statt der Tastatur dessen Belegung (F01-S09/AK8); welche
// Tabelle sichtbar ist, regelt das Kennzeichen `data-gamepad` am Dokument.
// Die Tabellen folgen der eigenen Belegung (F01-S10/AK7): `zeigeBelegung`
// schreibt alle Tabellen im Dokument neu.

import {
  namen,
  STANDARD_PAD,
  STANDARD_TASTEN,
  type Aktion,
  type Padbelegung,
  type Tastenbelegung,
} from "../belegung";
import { T } from "../texte";

type Zeilen = [string, string][];

/**
 * Fasst Namen zusammen und lässt eine Vorsilbe weg, die der vorige Name
 * schon trug: „Pfeil ↑“, „Pfeil ↓“ wird „Pfeil ↑ ↓“.
 */
export function kompakt(liste: readonly string[], trenner: string): string {
  let vorher = "";
  return liste
    .map((n) => {
      const i = n.lastIndexOf(" ");
      const vorsilbe = i > 0 ? n.slice(0, i) : "";
      const kurz = vorsilbe !== "" && vorsilbe === vorher ? n.slice(i + 1) : n;
      vorher = vorsilbe;
      return kurz;
    })
    .join(trenner);
}

/**
 * Erste und zweite Tasten einer Gruppe, etwa „W A S D, Pfeil ↑ ↓“. Fehlt
 * in der zweiten Gruppe eine Taste, solange danach noch eine folgt, steht
 * dort ein Strich; sonst rückte die nächste an ihre Stelle und gälte für die
 * falsche Bewegung (Befund N4 der Prüfung Phase 15). Ausnahme: Tragen alle
 * zweiten Tasten einen Pfeil im Namen, zeigt er die Richtung selbst, und die
 * Lücke entfällt (Standard: „Pfeil ↑ ↓“ für vor und zurück).
 */
function gruppe(b: Tastenbelegung, aktionen: readonly Aktion[]): string {
  const erste = aktionen.map((a) => namen(b, a)[0]!);
  const zweite: (string | null)[] = aktionen.map((a) => namen(b, a)[1] ?? null);
  while (zweite.length > 0 && zweite[zweite.length - 1] === null) zweite.pop();
  const belegte = zweite.filter((n): n is string => n !== null);
  const mitPfeil = belegte.every((n) => /[↑↓←→]/.test(n));
  const zweiteText = kompakt(
    mitPfeil ? belegte : zweite.map((n) => n ?? T.belegung.leer),
    " ",
  );
  return [kompakt(erste, " "), zweiteText].filter((s) => s !== "").join(", ");
}

/**
 * Ein Paar wie „Leertaste / Umschalt, R / F“; fehlt einer Seite die zweite
 * Taste, steht dort ein Strich, damit die Zuordnung eindeutig bleibt.
 */
function paar(b: Tastenbelegung, x: Aktion, y: Aktion): string {
  const a = namen(b, x);
  const c = namen(b, y);
  const teile = [kompakt([a[0]!, c[0]!], " / ")];
  if (a.length > 1 || c.length > 1)
    teile.push(kompakt([a[1] ?? T.belegung.leer, c[1] ?? T.belegung.leer], " / "));
  return teile.join(", ");
}

/** Zeilen der Tastaturhilfe aus der Belegung; Zeigegerät und feste Tasten unverändert. */
export function tastaturZeilen(b: Tastenbelegung): Zeilen {
  const h = T.hilfe;
  return [
    ...h.zeigegeraet,
    [gruppe(b, ["vor", "links", "zurueck", "rechts"]), h.bewegen],
    [paar(b, "auf", "ab"), h.tauchen],
    [paar(b, "drehenLinks", "drehenRechts"), h.drehen],
    [paar(b, "blickHeben", "blickSenken"), h.heben],
    ...h.fest,
  ];
}

/** Zeilen der Gamepad-Hilfe aus der Belegung. */
export function gamepadZeilen(b: Padbelegung): Zeilen {
  const h = T.hilfe;
  const n = T.belegung.padNamen;
  const [bewegen, blick] = b.sticksTauschen
    ? [h.stickRechts, h.stickLinks]
    : [h.stickLinks, h.stickRechts];
  return [
    [bewegen, h.bewegen],
    [blick, h.blickGamepad],
    [`${n[b.auf]} / ${n[b.ab]}`, h.tauchen],
    ...h.gamepadFest,
    [n[b.hilfe]!, h.dieseHilfe],
    h.steuerkreuz,
  ];
}

let tasten: Tastenbelegung = STANDARD_TASTEN;
let gamepad: Padbelegung = STANDARD_PAD;

function fuelle(t: HTMLTableElement, zeilen: Zeilen): void {
  t.replaceChildren();
  for (const [taste, wirkung] of zeilen) {
    const zeile = t.insertRow();
    zeile.insertCell().textContent = taste;
    zeile.insertCell().textContent = wirkung;
  }
}

function tabelle(zeilen: Zeilen, klasse: string): HTMLTableElement {
  const t = document.createElement("table");
  t.className = `belegung ${klasse}`;
  fuelle(t, zeilen);
  return t;
}

/** Belegung von Tastatur und Gamepad; sichtbar ist je nach Kennzeichen eine davon. */
export function belegungen(): HTMLTableElement[] {
  return [
    tabelle(tastaturZeilen(tasten), "belegung-tastatur"),
    tabelle(gamepadZeilen(gamepad), "belegung-gamepad"),
  ];
}

/** Übernimmt eine geänderte Belegung in alle Tabellen (F01-S10/AK7). */
export function zeigeBelegung(t: Tastenbelegung, g: Padbelegung): void {
  tasten = t;
  gamepad = g;
  for (const e of document.querySelectorAll<HTMLTableElement>("table.belegung-tastatur"))
    fuelle(e, tastaturZeilen(t));
  for (const e of document.querySelectorAll<HTMLTableElement>("table.belegung-gamepad"))
    fuelle(e, gamepadZeilen(g));
}

/** Setzt das Kennzeichen, ob ein Gamepad erkannt ist. */
export function gamepadErkannt(ja: boolean): void {
  document.body.toggleAttribute("data-gamepad", ja);
}

export class Hilfe {
  readonly element: HTMLElement;

  constructor(eltern: HTMLElement) {
    this.element = document.createElement("aside");
    this.element.id = "hilfe";
    this.element.className = "hilfe";
    this.element.hidden = true;
    const titel = document.createElement("h2");
    titel.textContent = T.hilfe.titel;
    this.element.append(titel, ...belegungen());
    eltern.append(this.element);
  }

  umschalten(): void {
    this.element.hidden = !this.element.hidden;
  }

  get offen(): boolean {
    return !this.element.hidden;
  }
}
