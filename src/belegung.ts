// Frei belegbare Tasten von Tastatur und Gamepad (F01-S10, E51).
//
// Die Belegung der Tastatur ordnet jeder Bewegung zwei Plätze zu; ein Platz
// hält die Lage einer Taste (Code des Browsers, unabhängig von der Sprache
// der Tastatur) und ihre Aufschrift beim Belegen. Die Belegung des Gamepads
// legt die Tasten für auftauchen, abtauchen und Hilfe fest und ob die Sticks
// getauscht sind. Alles hier sind reine Funktionen ohne Browser; Speichern
// geht über eine Schnittstelle wie `localStorage`. Namen der Sondertasten
// stehen im Textkatalog (Befund N5 der Prüfung Phase 15).

import { T } from "./texte";

/** Bewegungen der Perle und der Kamera, in der Reihenfolge der Belegungsseite. */
export const AKTIONEN = [
  "vor",
  "zurueck",
  "links",
  "rechts",
  "auf",
  "ab",
  "drehenLinks",
  "drehenRechts",
  "blickHeben",
  "blickSenken",
] as const;

export type Aktion = (typeof AKTIONEN)[number];

/** Eine belegte Taste: Lage auf der Tastatur und Aufschrift. */
export interface Belegt {
  readonly code: string;
  readonly name: string;
}

export type Platz = Belegt | null;
export type Plaetze = readonly [Platz, Platz];
export type Tastenbelegung = Readonly<Record<Aktion, Plaetze>>;

/** Linke und rechte Umschalttaste gelten als eine Taste (F01-S10, Hinweise). */
export const UMSCHALT = "Shift";

/** Code, wie ihn die Belegung führt. */
export function belegcode(code: string): string {
  return code === "ShiftLeft" || code === "ShiftRight" ? UMSCHALT : code;
}

/** Wirkt ein Platz mit diesem Code bei den gedrückten Tasten? */
export function gedruecktIn(code: string, gedrueckt: ReadonlySet<string>): boolean {
  return code === UMSCHALT
    ? gedrueckt.has("ShiftLeft") || gedrueckt.has("ShiftRight")
    : gedrueckt.has(code);
}

const t = (code: string, name: string): Belegt => Object.freeze({ code, name });
const p = (a: Platz, b: Platz): Plaetze => Object.freeze([a, b] as const);

/**
 * Fester Name einer Sondertaste aus dem Textkatalog, oder null für Tasten,
 * deren Aufschrift von der Tastatur abhängt.
 */
export function sondername(code: string): string | null {
  const c = belegcode(code);
  const fest = T.belegung.tastennamen[c];
  if (fest) return fest;
  if (/^Numpad\d$/.test(c)) return T.belegung.ziffernblock(c.slice(6));
  return null;
}

/** Sondertaste mit dem Namen aus dem Katalog. */
const s = (code: string): Belegt => t(code, sondername(code) ?? code);

export const STANDARD_TASTEN: Tastenbelegung = Object.freeze({
  vor: p(t("KeyW", "W"), s("ArrowUp")),
  zurueck: p(t("KeyS", "S"), s("ArrowDown")),
  links: p(t("KeyA", "A"), null),
  rechts: p(t("KeyD", "D"), null),
  auf: p(s("Space"), t("KeyR", "R")),
  ab: p(s(UMSCHALT), t("KeyF", "F")),
  drehenLinks: p(t("KeyQ", "Q"), s("ArrowLeft")),
  drehenRechts: p(t("KeyE", "E"), s("ArrowRight")),
  blickHeben: p(t("KeyT", "T"), s("PageUp")),
  blickSenken: p(t("KeyG", "G"), s("PageDown")),
});

/**
 * Tasten mit fester Aufgabe (F01-S10/AK4, Entscheidung in E51): Pause und
 * Abbrechen, Menüs, Hilfe, Neubeginn, Probe, Einstellungsfeld, Leeren eines
 * Platzes, dazu Tasten des Browsers und des Betriebssystems.
 */
const FEST = new Set([
  "Escape",
  "Enter",
  "NumpadEnter",
  "Tab",
  "KeyH",
  "KeyN",
  "KeyP",
  "KeyJ",
  "Delete",
  "Backspace",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "OSLeft",
  "OSRight",
  "ContextMenu",
  "CapsLock",
  "NumLock",
  "ScrollLock",
  "Pause",
  "PrintScreen",
  "Unidentified",
  "",
]);

/**
 * Codes, die der Browser für Tasten meldet (`KeyboardEvent.code`), nach den
 * Gruppen der Spezifikation „UI Events KeyboardEvent code Values“ des W3C:
 * Schreibfeld, Steuerblock, Pfeile, Ziffernblock, Funktions- und
 * Medientasten. Ein anderer Code stammt von keiner Taste und wirkte nie; ein
 * gespeicherter Eintrag damit gilt als beschädigt (Befund M5 der Prüfung
 * Phase 15). Seltene Tasten außerhalb dieser Gruppen lassen sich nicht
 * belegen.
 */
const CODE_FORM =
  /^(?:Key[A-Z]|Digit\d|Numpad[A-Za-z0-9]{1,20}|Arrow(?:Up|Down|Left|Right)|F\d{1,2}|Shift|Space|Backquote|Minus|Equal|Bracket(?:Left|Right)|Backslash|Semicolon|Quote|Comma|Period|Slash|Intl[A-Za-z]{1,12}|Home|End|PageUp|PageDown|Insert|Lang\d|Convert|NonConvert|KanaMode|(?:Audio|Media|Browser|Launch)[A-Za-z0-9]{1,20})$/;

export function gesperrt(code: string): boolean {
  return FEST.has(code) || /^F\d{1,2}$/.test(code) || !CODE_FORM.test(code);
}

/** Höchstlänge einer gespeicherten Aufschrift. */
const NAME_LAENGE = 24;

/**
 * Aufschrift einer Taste aus Code und gemeldetem Zeichen (`KeyboardEvent.key`).
 * Druckbare Zeichen gelten, wie die Tastatur sie meldet, in Großbuchstaben;
 * tote Tasten (etwa ^) und Sondertasten erhalten einen festen Namen.
 */
export function tastenname(code: string, zeichen: string): string {
  const c = belegcode(code);
  const fest = sondername(c);
  if (fest) return fest;
  if (zeichen === "Dead") return T.belegung.totetasten[c] ?? c;
  if ([...zeichen].length === 1 && zeichen.trim() !== "") return zeichen.toUpperCase();
  if (/^Key[A-Z]$/.test(c)) return c.slice(3);
  if (/^Digit\d$/.test(c)) return c.slice(5);
  return c;
}

/**
 * Angezeigter Name eines Platzes: für Sondertasten der Name aus dem
 * Textkatalog, sonst die beim Belegen gemeldete Aufschrift.
 */
export function anzeigename(x: Belegt): string {
  return sondername(x.code) ?? x.name;
}

/** Namen der Plätze einer Bewegung, leere ausgelassen. */
export function namen(b: Tastenbelegung, a: Aktion): string[] {
  return b[a].flatMap((x) => (x ? [anzeigename(x)] : []));
}

/** Wo eine Taste belegt ist, oder null. */
export function fundort(
  b: Tastenbelegung,
  code: string,
): { aktion: Aktion; platz: 0 | 1 } | null {
  const c = belegcode(code);
  for (const a of AKTIONEN)
    for (const platz of [0, 1] as const)
      if (b[a][platz]?.code === c) return { aktion: a, platz };
  return null;
}

export type Belegergebnis =
  | {
      art: "belegt";
      belegung: Tastenbelegung;
      /** Bewegung und Platz, die im Tausch die alte Taste erhalten haben. */
      getauscht: { aktion: Aktion; platz: 0 | 1 } | null;
    }
  | { art: "gesperrt" }
  /** Die Bewegung `aktion` verlöre ihre einzige Taste. */
  | { art: "letzte"; aktion: Aktion };

function mit(b: Tastenbelegung, a: Aktion, platz: 0 | 1, wert: Platz): Tastenbelegung {
  const neu = { ...b } as Record<Aktion, Plaetze>;
  neu[a] = platz === 0 ? p(wert, b[a][1]) : p(b[a][0], wert);
  return Object.freeze(neu);
}

const leer = (x: Plaetze) => x[0] === null && x[1] === null;

/**
 * Belegt einen Platz mit einer Taste (F01-S10/AK2 bis AK4). Ist die Taste an
 * anderer Stelle belegt, erhält jene Stelle die bisherige Taste dieses
 * Platzes (Tausch). Verlöre die andere Bewegung dabei ihre einzige Taste,
 * bleibt alles, wie es ist.
 */
export function belege(
  b: Tastenbelegung,
  aktion: Aktion,
  platz: 0 | 1,
  taste: Belegt,
): Belegergebnis {
  const code = belegcode(taste.code);
  if (gesperrt(code)) return { art: "gesperrt" };
  const neu: Belegt = t(code, taste.name.slice(0, NAME_LAENGE));
  const alt = b[aktion][platz];
  const ort = fundort(b, code);
  if (!ort || (ort.aktion === aktion && ort.platz === platz))
    return { art: "belegt", belegung: mit(b, aktion, platz, neu), getauscht: null };
  let ergebnis = mit(b, ort.aktion, ort.platz, alt);
  ergebnis = mit(ergebnis, aktion, platz, neu);
  if (leer(ergebnis[ort.aktion])) return { art: "letzte", aktion: ort.aktion };
  return { art: "belegt", belegung: ergebnis, getauscht: ort };
}

/** Leert einen Platz; die letzte Taste einer Bewegung bleibt (F01-S10/AK2). */
export function leere(b: Tastenbelegung, aktion: Aktion, platz: 0 | 1): Belegergebnis {
  if (b[aktion][platz] === null) return { art: "belegt", belegung: b, getauscht: null };
  const neu = mit(b, aktion, platz, null);
  if (leer(neu[aktion])) return { art: "letzte", aktion };
  return { art: "belegt", belegung: neu, getauscht: null };
}

/** Ist eine Taste irgendeiner Bewegung zugeordnet? */
export function istSpieltaste(b: Tastenbelegung, code: string): boolean {
  return fundort(b, code) !== null;
}

/** Ist eine Bewegung bei den gedrückten Tasten aktiv? */
export function aktivIn(
  b: Tastenbelegung,
  a: Aktion,
  gedrueckt: ReadonlySet<string>,
): boolean {
  return b[a].some((x) => x !== null && gedruecktIn(x.code, gedrueckt));
}

// --- Gamepad -------------------------------------------------------------

/** Belegbare Aufgaben des Gamepads (F01-S10/AK5). */
export const PAD_AUFGABEN = ["auf", "ab", "hilfe"] as const;
export type PadAufgabe = (typeof PAD_AUFGABEN)[number];

export interface Padbelegung {
  readonly auf: number;
  readonly ab: number;
  readonly hilfe: number;
  /** Rechter Stick bewegt, linker Stick lenkt den Blick. */
  readonly sticksTauschen: boolean;
}

/** Tasten der Standardbelegung des Browsers: RT 7, LT 6, Ansicht 8. */
export const STANDARD_PAD: Padbelegung = Object.freeze({
  auf: 7,
  ab: 6,
  hilfe: 8,
  sticksTauschen: false,
});

/** Zahl der Tasten der Standardbelegung (0 bis 15). */
export const PAD_TASTEN = 16;
/** Menü-Taste: Pause, bleibt fest. */
export const PAD_MENUE = 9;
/** A, B und Steuerkreuz bedienen die Menüs; die Hilfe darf dort nicht liegen. */
const PAD_MENUETASTEN: readonly number[] = [0, 1, 12, 13, 14, 15];

/** Darf die Aufgabe auf diese Taste (Entscheidung in E51)? */
export function padErlaubt(aufgabe: PadAufgabe, knopf: number): boolean {
  if (!Number.isInteger(knopf) || knopf < 0 || knopf >= PAD_TASTEN) return false;
  if (knopf === PAD_MENUE) return false;
  return aufgabe !== "hilfe" || !PAD_MENUETASTEN.includes(knopf);
}

export type Padergebnis =
  | { art: "belegt"; belegung: Padbelegung; getauscht: PadAufgabe | null }
  | { art: "gesperrt" }
  /** Die Taste liegt bei `andere`; der Tausch legte `andere` auf `knopf`, wo sie nicht sein darf. */
  | { art: "tauschGesperrt"; andere: PadAufgabe; knopf: number };

/** Belegt eine Aufgabe; liegt die Taste schon bei einer anderen, tauschen beide. */
export function padBelege(
  b: Padbelegung,
  aufgabe: PadAufgabe,
  knopf: number,
): Padergebnis {
  if (!padErlaubt(aufgabe, knopf)) return { art: "gesperrt" };
  const andere = PAD_AUFGABEN.find((a) => a !== aufgabe && b[a] === knopf) ?? null;
  if (andere && !padErlaubt(andere, b[aufgabe]))
    return { art: "tauschGesperrt", andere, knopf: b[aufgabe] };
  const neu = { ...b, [aufgabe]: knopf } as Record<string, unknown>;
  if (andere) neu[andere] = b[aufgabe];
  return {
    art: "belegt",
    belegung: Object.freeze(neu) as unknown as Padbelegung,
    getauscht: andere,
  };
}

// --- Prüfen, Speichern, Laden ---------------------------------------------

export interface Belegung {
  readonly tasten: Tastenbelegung;
  readonly gamepad: Padbelegung;
}

export const STANDARD_BELEGUNG: Belegung = Object.freeze({
  tasten: STANDARD_TASTEN,
  gamepad: STANDARD_PAD,
});

export const BELEGUNG_SCHLUESSEL = "oxydmare.belegung.v1";

const istObjekt = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Tastaturbelegung aus Rohdaten, oder null bei jedem Fehler (Entscheidung in E51). */
export function tastenAusRoh(roh: unknown): Tastenbelegung | null {
  if (!istObjekt(roh)) return null;
  const gesehen = new Set<string>();
  const neu = {} as Record<Aktion, Plaetze>;
  for (const a of AKTIONEN) {
    const r = roh[a];
    if (!Array.isArray(r) || r.length !== 2) return null;
    const plaetze: Platz[] = [];
    for (const x of r) {
      if (x === null) {
        plaetze.push(null);
        continue;
      }
      if (!istObjekt(x) || typeof x.code !== "string" || typeof x.name !== "string")
        return null;
      // Ein Code anderer Form fällt unter `gesperrt` (CODE_FORM).
      const code = belegcode(x.code);
      const name = x.name.trim().slice(0, NAME_LAENGE);
      if (gesperrt(code) || name === "" || gesehen.has(code)) return null;
      gesehen.add(code);
      plaetze.push(t(code, name));
    }
    const fertig = p(plaetze[0]!, plaetze[1]!);
    if (leer(fertig)) return null;
    neu[a] = fertig;
  }
  return Object.freeze(neu);
}

/** Gamepad-Belegung aus Rohdaten, oder null bei jedem Fehler. */
export function padAusRoh(roh: unknown): Padbelegung | null {
  if (!istObjekt(roh) || typeof roh.sticksTauschen !== "boolean") return null;
  const knoepfe: number[] = [];
  for (const a of PAD_AUFGABEN) {
    const k = roh[a];
    if (typeof k !== "number" || !padErlaubt(a, k) || knoepfe.includes(k)) return null;
    knoepfe.push(k);
  }
  return Object.freeze({
    auf: knoepfe[0]!,
    ab: knoepfe[1]!,
    hilfe: knoepfe[2]!,
    sticksTauschen: roh.sticksTauschen,
  });
}

/** Lädt die Belegung; ein unlesbarer Teil erhält die Standardbelegung. */
export function ladeBelegung(speicher: Pick<Storage, "getItem"> | null): Belegung {
  let roh: unknown = null;
  try {
    roh = JSON.parse(speicher?.getItem(BELEGUNG_SCHLUESSEL) ?? "null");
  } catch {
    roh = null;
  }
  const r = istObjekt(roh) ? roh : {};
  return Object.freeze({
    tasten: ("tasten" in r ? tastenAusRoh(r.tasten) : null) ?? STANDARD_TASTEN,
    gamepad: ("gamepad" in r ? padAusRoh(r.gamepad) : null) ?? STANDARD_PAD,
  });
}

const gleich = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Speichert nur Teile, die vom Standard abweichen, damit spätere neue
 * Standards greifen (wie bei den Einstellungen); ohne Abweichung wird der
 * Eintrag entfernt. Ein voller oder gesperrter Speicher bleibt ohne Folgen:
 * Die Belegung gilt dann bis zum Neuladen.
 */
export function speichereBelegung(
  speicher: Pick<Storage, "setItem" | "removeItem"> | null,
  b: Belegung,
): void {
  const abweichend: Record<string, unknown> = {};
  if (!gleich(b.tasten, STANDARD_TASTEN)) abweichend.tasten = b.tasten;
  if (!gleich(b.gamepad, STANDARD_PAD)) abweichend.gamepad = b.gamepad;
  try {
    if (Object.keys(abweichend).length === 0) speicher?.removeItem(BELEGUNG_SCHLUESSEL);
    else speicher?.setItem(BELEGUNG_SCHLUESSEL, JSON.stringify(abweichend));
  } catch {
    // Speicher voll oder gesperrt.
  }
}
