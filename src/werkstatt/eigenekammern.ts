// Speicher für eigene Kammern (F07-S01/AK3, AK4; Editorkonzept, Abschnitt
// „Speicher“; T199).
//
// Anders als der Fortschritt des Spiels (src/fortschritt.ts), der beschädigte
// Daten stillschweigend verwirft, gilt hier (Befund M4 der Prüfung Phase 12):
// - Jede eigene Kammer wird einzeln geprüft; eine fehlerhafte wird unter
//   einem Ersatzschlüssel beiseitegelegt, die übrigen bleiben erhalten.
// - Ein unlesbarer Gesamtstand wird nie überschrieben, sondern zuerst unter
//   einem Ersatzschlüssel aufbewahrt. Gelingt das nicht, bleibt der Speicher
//   für diese Sitzung schreibgeschützt.
// - Jeder Schreibfehler, auch ein voller Speicher, wird gemeldet.
// - Zwei geöffnete Tabs überschreiben sich nicht: Jeder Stand trägt eine
//   Zählnummer; wer mit einer veralteten speichert, erhält „Konflikt“.
// Der Speicher teilen sich alle lokal geöffneten Dateien (F05-S01); der
// Schlüssel trägt deshalb das Präfix `oxydmare.`.

import { T } from "../texte";
import { GRENZEN } from "./kammertext";

export const EIGENE_SCHLUESSEL = "oxydmare.eigene.v1";
/** Präfix der Ersatzschlüssel für Beiseitegelegtes; Endung ist die Zeit. */
export const ERSATZ_PRAEFIX = "oxydmare.eigene.v1.beiseite.";

export interface EigeneKammer {
  /** Kennung, Kleinbuchstaben, Ziffern und Bindestriche (gedachter Dateiname). */
  id: string;
  name: string;
  /** Text im Kammerformat, wie in der Werkstatt bearbeitet. */
  text: string;
  /** Freigegeben: Regeln erfüllt, lösbar, ohne Falle (F07-S03/AK4). */
  freigegeben: boolean;
  geloest: boolean;
  /** Letzte Änderung, UTC, `JJJJ-MM-TTTHH:MM:SSZ` (Projektstandard). */
  geaendert: string;
}

export interface Bestand {
  kammern: EigeneKammer[];
  /** Zählnummer des gelesenen Stands; schützt vor Überschreiben aus einem anderen Tab. */
  stand: number;
  /** Lesen ist nicht vollständig gelungen; nicht speichern, bis geklärt. */
  schreibgeschuetzt: boolean;
  meldungen: string[];
}

export type Speicherergebnis =
  | { art: "gespeichert"; stand: number }
  | { art: "konflikt"; meldung: string }
  | { art: "fehler"; meldung: string };

type Speicher = Pick<Storage, "getItem" | "setItem">;

const ID = /^[a-z0-9-]{1,40}$/;
const ZEIT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

/** Jetzt in UTC auf die Sekunde. */
export const jetzt = (): string => new Date().toISOString().slice(0, 19) + "Z";

/** Prüft einen Eintrag; nur bekannte Felder werden übernommen (F07-S06/AK4). */
export function alsEigeneKammer(roh: unknown): EigeneKammer | null {
  if (typeof roh !== "object" || roh === null) return null;
  const r = roh as Record<string, unknown>;
  if (typeof r.id !== "string" || !ID.test(r.id)) return null;
  if (typeof r.name !== "string" || [...r.name].length > GRENZEN.nameZeichen) return null;
  if (
    typeof r.text !== "string" ||
    new TextEncoder().encode(r.text).length > GRENZEN.textBytes
  )
    return null;
  if (typeof r.freigegeben !== "boolean" || typeof r.geloest !== "boolean") return null;
  if (typeof r.geaendert !== "string" || !ZEIT.test(r.geaendert)) return null;
  return {
    id: r.id,
    name: r.name,
    text: r.text,
    freigegeben: r.freigegeben,
    geloest: r.geloest,
    geaendert: r.geaendert,
  };
}

/** Legt Text unter einem neuen Ersatzschlüssel ab; true, wenn es gelang. */
function beiseite(speicher: Speicher, text: string): boolean {
  try {
    let schluessel = ERSATZ_PRAEFIX + jetzt();
    for (let i = 2; speicher.getItem(schluessel) !== null; i++)
      schluessel = `${ERSATZ_PRAEFIX}${jetzt()}-${i}`;
    speicher.setItem(schluessel, text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Zählstand eines gespeicherten Gesamtstands, oder null, wenn er unlesbar ist:
 * kein JSON, kein Objekt, keine Liste `kammern` oder kein ganzzahliger Stand.
 * Laden und Speichern nutzen dieselbe Regel; vorher wertete das Laden
 * `{"stand": 3}` als unlesbar (Stand −1), das Speichern aber als Stand 3, und
 * jede Sicherung endete als Konflikt (Befund M4, Prüfung Phase 13).
 */
export function lesbarerStand(text: string): number | null {
  try {
    const r = JSON.parse(text) as { stand?: unknown; kammern?: unknown } | null;
    if (typeof r !== "object" || r === null || !Array.isArray(r.kammern)) return null;
    return typeof r.stand === "number" && Number.isInteger(r.stand) ? r.stand : null;
  } catch {
    return null;
  }
}

/** Liest alle eigenen Kammern; Fehlerhaftes wird beiseitegelegt und gemeldet. */
export function ladeEigene(speicher: Speicher | null): Bestand {
  const S = T.werkstatt.speicher;
  const leer = (meldungen: string[], schreibgeschuetzt = false, stand = 0): Bestand => ({
    kammern: [],
    stand,
    schreibgeschuetzt,
    meldungen,
  });
  if (!speicher) return leer([S.gesperrt], true);
  let text: string | null;
  try {
    text = speicher.getItem(EIGENE_SCHLUESSEL);
  } catch {
    return leer([S.gesperrt], true);
  }
  if (text === null) return leer([]);
  // `lesbarerStand` entscheidet hier wie beim Speichern, ob der Gesamtstand
  // lesbar ist; zwei getrennte Regeln führten zu Befund M4 (Prüfung Phase 13).
  const stand = lesbarerStand(text);
  if (stand === null) {
    // Unlesbarer Gesamtstand: aufbewahren, nie überschreiben. Erst wenn er
    // beiseitegelegt ist, darf der Schlüssel neu beschrieben werden; Stand
    // -1 steht für „unlesbar“, wie in speichereEigene.
    return beiseite(speicher, text)
      ? leer([S.gesamtBeiseite], false, -1)
      : leer([S.gesamtUnlesbar], true);
  }
  const r = JSON.parse(text) as { kammern: unknown[] };
  const kammern: EigeneKammer[] = [];
  const fehlerhaft: unknown[] = [];
  const ids = new Set<string>();
  for (const e of r.kammern) {
    const k = alsEigeneKammer(e);
    if (k && !ids.has(k.id)) {
      ids.add(k.id);
      kammern.push(k);
    } else fehlerhaft.push(e);
  }
  const meldungen: string[] = [];
  let schreibgeschuetzt = false;
  if (fehlerhaft.length > 0) {
    if (beiseite(speicher, JSON.stringify(fehlerhaft))) {
      meldungen.push(S.einzelneBeiseite(fehlerhaft.length));
      // Bereinigten Stand gleich zurückschreiben, damit dieselben Einträge
      // nicht bei jedem Öffnen erneut beiseitegelegt werden. Misslingt das,
      // bleibt der alte Stand vollständig erhalten.
      const bereinigt = speichereEigene(speicher, {
        kammern,
        stand,
        schreibgeschuetzt: false,
        meldungen: [],
      });
      if (bereinigt.art === "gespeichert")
        return { kammern, stand: bereinigt.stand, schreibgeschuetzt, meldungen };
    } else {
      meldungen.push(S.gesamtUnlesbar);
      schreibgeschuetzt = true;
    }
  }
  return { kammern, stand, schreibgeschuetzt, meldungen };
}

/**
 * Speichert den Bestand, sofern der Speicher seit dem Lesen nicht von einem
 * anderen Tab geändert wurde. Gibt die neue Zählnummer zurück.
 */
export function speichereEigene(
  speicher: Speicher | null,
  bestand: Bestand,
): Speicherergebnis {
  const S = T.werkstatt.speicher;
  if (!speicher || bestand.schreibgeschuetzt)
    return { art: "fehler", meldung: S.gesperrt };
  try {
    const jetzig = speicher.getItem(EIGENE_SCHLUESSEL);
    const stand = jetzig === null ? 0 : (lesbarerStand(jetzig) ?? -1);
    if (stand !== bestand.stand) return { art: "konflikt", meldung: S.konflikt };
    const neu = bestand.stand + 1;
    speicher.setItem(
      EIGENE_SCHLUESSEL,
      JSON.stringify({ stand: neu, kammern: bestand.kammern }),
    );
    return { art: "gespeichert", stand: neu };
  } catch {
    return { art: "fehler", meldung: S.voll };
  }
}

/** Neue, eindeutige Kennung aus dem Namen (ohne Umlaute, Leerzeichen, Zeichen). */
export function neueId(name: string, vorhanden: readonly string[]): string {
  const grund =
    name
      .toLowerCase()
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 30) || "kammer";
  let id = grund;
  for (let i = 2; vorhanden.includes(id); i++) id = `${grund}-${i}`;
  return id;
}
