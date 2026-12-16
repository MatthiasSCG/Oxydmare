import { T } from "./texte";

// Einstellbare Werte für Bewegung, Steuerung und Kamera (F01-S07, F01-S08,
// F05-S03). Die Standardwerte sind Ausgangspunkt für die Abstimmung durch
// den Sponsor.

export type Gruppe = "Bewegung" | "Steuerung" | "Kamera" | "Komfort" | "Klang";

interface ZahlDef {
  art: "zahl";
  gruppe: Gruppe;
  standard: number;
  min: number;
  max: number;
  schritt: number;
}

interface SchalterDef {
  art: "schalter";
  gruppe: Gruppe;
  standard: boolean;
}

export type Definition = ZahlDef | SchalterDef;

export const DEFINITIONEN = {
  empfindlichkeit: {
    art: "zahl",
    gruppe: "Steuerung",
    standard: 0.03,
    min: 0.005,
    max: 0.15,
    schritt: 0.001,
  },
  achseUmkehren: {
    art: "schalter",
    gruppe: "Steuerung",
    standard: false,
  },
  // Gamepad (F01-S09/AK3, AK10): Auslenkung, unter der die Sticks nichts
  // bewirken, und Exponent der Kennlinie. 0,15 deckt das Spiel üblicher
  // Sticks in Ruhestellung ab; 1,5 gibt um die Mitte feinere Kontrolle für
  // enge Durchgänge, voll ausgelenkt bleibt der volle Schub.
  gamepadTotzone: {
    art: "zahl",
    gruppe: "Steuerung",
    standard: 0.15,
    min: 0,
    max: 0.5,
    schritt: 0.01,
  },
  gamepadKennlinie: {
    art: "zahl",
    gruppe: "Steuerung",
    standard: 1.5,
    min: 1,
    max: 3,
    schritt: 0.1,
  },
  beschleunigung: {
    art: "zahl",
    gruppe: "Bewegung",
    standard: 9,
    min: 1,
    max: 30,
    schritt: 0.5,
  },
  steigBeschleunigung: {
    art: "zahl",
    gruppe: "Bewegung",
    standard: 7,
    min: 1,
    max: 30,
    schritt: 0.5,
  },
  widerstand: {
    art: "zahl",
    gruppe: "Bewegung",
    standard: 1.2,
    min: 0.1,
    max: 5,
    schritt: 0.05,
  },
  hoechstgeschwindigkeit: {
    art: "zahl",
    gruppe: "Bewegung",
    standard: 12,
    min: 2,
    max: 40,
    schritt: 0.5,
  },
  abprall: {
    art: "zahl",
    gruppe: "Bewegung",
    standard: 0.45,
    min: 0,
    max: 1,
    schritt: 0.05,
  },
  wandreibung: {
    art: "zahl",
    gruppe: "Bewegung",
    standard: 0.15,
    min: 0,
    max: 1,
    schritt: 0.05,
  },
  kameraAbstand: {
    art: "zahl",
    gruppe: "Kamera",
    standard: 7,
    min: 3,
    max: 15,
    schritt: 0.25,
  },
  kameraNeigung: {
    art: "zahl",
    gruppe: "Kamera",
    standard: 22,
    min: 0,
    max: 70,
    schritt: 1,
  },
  kameraNachlauf: {
    art: "zahl",
    gruppe: "Kamera",
    standard: 5,
    min: 1,
    max: 20,
    schritt: 0.5,
  },
  kameraDrehtempo: {
    art: "zahl",
    gruppe: "Kamera",
    standard: 100,
    min: 20,
    max: 300,
    schritt: 5,
  },
  kameraRadSchritt: {
    art: "zahl",
    gruppe: "Kamera",
    standard: 15,
    min: 2,
    max: 45,
    schritt: 1,
  },
  kameraFolgt: {
    art: "schalter",
    gruppe: "Kamera",
    standard: false,
  },
  sichtfeld: {
    art: "zahl",
    gruppe: "Komfort",
    standard: 60,
    min: 40,
    max: 100,
    schritt: 1,
  },
  ruhigeKamera: {
    art: "schalter",
    gruppe: "Komfort",
    standard: false,
  },
  grafik: {
    art: "zahl",
    gruppe: "Komfort",
    standard: 3,
    min: 1,
    max: 3,
    schritt: 1,
  },
  lautstaerke: {
    art: "zahl",
    gruppe: "Klang",
    standard: 0.8,
    min: 0,
    max: 1,
    schritt: 0.05,
  },
  musik: {
    art: "zahl",
    gruppe: "Klang",
    standard: 0.5,
    min: 0,
    max: 1,
    schritt: 0.05,
  },
  klangAus: {
    art: "schalter",
    gruppe: "Klang",
    standard: false,
  },
  // Leichte Vibration des Gamepads bei Muschel, Paar und Lösung (F01-S09/AK9).
  vibration: {
    art: "schalter",
    gruppe: "Steuerung",
    standard: true,
  },
  // Rechter Stick nach vorn senkt den Blick statt ihn zu heben, wie in
  // Flugspielen (F01-S09/AK11, T253).
  gamepadBlickUmkehren: {
    art: "schalter",
    gruppe: "Steuerung",
    standard: false,
  },
} satisfies Record<string, Definition>;

/** Darstellungswerte je Grafikqualität (F05-S02/AK3). */
export interface Qualitaet {
  /** Höchstwert für das Verhältnis von Bildschirm- zu Bildpunkten. */
  pixelfaktor: number;
  teilchen: number;
  /** Goldener Randschimmer und Perlmutteffekt der Perle. */
  schimmer: boolean;
}

export function qualitaet(stufe: number): Qualitaet {
  if (stufe <= 1) return { pixelfaktor: 0.75, teilchen: 200, schimmer: false };
  if (stufe === 2) return { pixelfaktor: 1, teilchen: 500, schimmer: true };
  return { pixelfaktor: 2, teilchen: 900, schimmer: true };
}

export type Schluessel = keyof typeof DEFINITIONEN;

export type Werte = {
  [K in Schluessel]: (typeof DEFINITIONEN)[K]["standard"] extends boolean
    ? boolean
    : number;
};

/**
 * Wünscht das Betriebssystem reduzierte Bewegung (F05-S05/AK1, T159)? Wird
 * beim Start einmal gesetzt. Dann ist „Ruhige Kamera“ der Standard. Eine
 * eigene Wahl des Spielers hält `speichern` auch dann fest, wenn sie später
 * dem Standard entspricht (SYSTEMABHAENGIG, T171).
 */
let bewegungsarm = false;

export function setzeBewegungsarm(ja: boolean): void {
  bewegungsarm = ja;
}

export function standardwerte(): Werte {
  const w: Record<string, number | boolean> = {};
  for (const [k, d] of Object.entries(DEFINITIONEN)) w[k] = d.standard;
  if (bewegungsarm) w.ruhigeKamera = true;
  return w as Werte;
}

// --- Prüfen, Speichern, Laden und Textausgabe (F01-S07/AK3, AK4, F01-S08/AK3) ---

export const SPEICHERSCHLUESSEL = "oxydmare.einstellungen.v1";

const definition = (k: string): Definition | undefined =>
  (DEFINITIONEN as Record<string, Definition>)[k];

/** Rundet auf das Raster des Reglers, um Gleitkommareste zu vermeiden. */
function aufRaster(wert: number, d: ZahlDef): number {
  const stellen = Math.max(0, -Math.floor(Math.log10(d.schritt)));
  return Number(Math.min(d.max, Math.max(d.min, wert)).toFixed(stellen));
}

/** Übernimmt gültige Einträge aus `roh` in eine Kopie von `basis`. */
export function uebernimm(basis: Werte, roh: Record<string, unknown>): Werte {
  const w: Record<string, number | boolean> = { ...basis };
  for (const [k, v] of Object.entries(roh)) {
    const d = definition(k);
    if (!d) continue;
    if (d.art === "zahl" && typeof v === "number" && Number.isFinite(v)) {
      w[k] = aufRaster(v, d);
    } else if (d.art === "schalter" && typeof v === "boolean") {
      w[k] = v;
    }
  }
  return w as Werte;
}

/** Lädt gespeicherte Werte; fehlende oder ungültige Einträge erhalten den Standard. */
export function laden(speicher: Pick<Storage, "getItem"> | null): Werte {
  try {
    const text = speicher?.getItem(SPEICHERSCHLUESSEL);
    if (!text) return standardwerte();
    const roh = JSON.parse(text) as unknown;
    if (!roh || typeof roh !== "object") return standardwerte();
    return uebernimm(standardwerte(), roh as Record<string, unknown>);
  } catch {
    return standardwerte();
  }
}

/**
 * Einstellungen, deren Standard vom Betriebssystem abhängt (T159). Eine
 * eigene Wahl bleibt gespeichert, auch wenn sie dem Standard entspricht
 * (T171, T176): Ist der Wert einmal gespeichert, bleibt er es, mit dem
 * jeweils aktuellen Wert; erst das Zurücksetzen gibt die Einstellung wieder
 * an das System. Wer bei reduzierter Bewegung die ruhige Kamera ausschaltet,
 * behält sie aus; wer sie ohne reduzierte Bewegung ein- und wieder
 * ausschaltet, ebenso, auch wenn das System später reduzierte Bewegung
 * wünscht (F05-S05/AK1: die eigene Einstellung hat Vorrang).
 */
const SYSTEMABHAENGIG: readonly string[] = ["ruhigeKamera"];

/** Gespeicherte Werte als Rohdaten; leer bei fehlendem oder kaputtem Speicher. */
function gespeichert(
  speicher: Partial<Pick<Storage, "getItem">> | null,
): Record<string, unknown> {
  try {
    const roh = JSON.parse(speicher?.getItem?.(SPEICHERSCHLUESSEL) ?? "{}") as unknown;
    return roh && typeof roh === "object" ? (roh as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Speichert nur Abweichungen vom Standard, damit spätere neue Standards
 * greifen; dazu bei SYSTEMABHAENGIG jeden schon gespeicherten Wert. Beim
 * Zurücksetzen (`zuruecksetzen`) gilt wieder der Standard des Systems.
 */
export function speichern(
  speicher: (Pick<Storage, "setItem"> & Partial<Pick<Storage, "getItem">>) | null,
  w: Werte,
  zuruecksetzen = false,
): void {
  const s = standardwerte() as Record<string, number | boolean>;
  const abweichend: Record<string, number | boolean> = {};
  for (const [k, v] of Object.entries(w)) if (s[k] !== v) abweichend[k] = v;
  if (!zuruecksetzen) {
    const vorher = gespeichert(speicher);
    const werte = w as Record<string, number | boolean>;
    for (const k of SYSTEMABHAENGIG)
      if (typeof vorher[k] === typeof werte[k]) abweichend[k] = werte[k]!;
  }
  try {
    speicher?.setItem(SPEICHERSCHLUESSEL, JSON.stringify(abweichend));
  } catch {
    // Speicher voll oder gesperrt: Werte gelten bis zum Neuladen.
  }
}

/**
 * Werte als Text für eine Rückmeldung. Eine Zeile je Wert in der
 * Form „schluessel = wert“, geänderte Werte sind markiert.
 */
export function alsText(w: Werte, version: string, datum: string): string {
  const s = standardwerte() as Record<string, number | boolean>;
  const zeilen = [`Oxydmare-Einstellungen, Version ${version}, ${datum}`];
  for (const [k, d] of Object.entries(DEFINITIONEN) as [string, Definition][]) {
    const v = (w as Record<string, number | boolean>)[k]!;
    const anzeige = d.art === "schalter" ? (v ? "ja" : "nein") : String(v);
    const e = T.einstellungen[k as Schluessel].einheit;
    const einheit = e ? ` ${e}` : "";
    const markierung = v !== s[k] ? "  (geändert)" : "";
    const name = T.einstellungen[k as Schluessel].name;
    zeilen.push(`${k} = ${anzeige}    # ${name}${einheit}${markierung}`);
  }
  return zeilen.join("\n");
}

/** Liest Werte aus einem Text im Format von `alsText` (z. B. aus einer Rückmeldung). */
export function ausText(text: string, basis: Werte = standardwerte()): Werte {
  const roh: Record<string, unknown> = {};
  for (const zeile of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z]+)\s*=\s*([^#]+?)\s*(?:#.*)?$/.exec(zeile);
    if (!m) continue;
    const [, k, wert] = m as unknown as [string, string, string];
    const d = definition(k);
    if (!d) continue;
    if (d.art === "schalter") roh[k] = /^(ja|true|1)$/i.test(wert);
    else roh[k] = Number(wert.replace(",", "."));
  }
  return uebernimm(basis, roh);
}
