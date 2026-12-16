// Kammerfolge aus den Dateien im Ordner `kammern/` (F04-S01/AK4).
// Vite bindet alle JSON-Dateien beim Bauen ein; die Reihenfolge folgt den
// Dateinamen. Eine fehlerhafte Datei bricht beim Laden des Moduls mit einer
// klaren Meldung ab. Der Build selbst führt diesen Code nicht aus; auffällig
// wird der Fehler in den Unit-Tests und damit im Prüftor vor jedem Commit
// (Befund N3, Phase 4).

import kapitelliste from "../../kammern/kapitel.json";
import {
  Kammerfehler,
  leseKammer,
  leseKapitel,
  ordneKammerdateien,
} from "./kammerformat";
import type { Kammer } from "./testkammer";

// Kammerdateien beginnen mit einer Ziffer; `kapitel.json` ist keine Kammer.
const dateien = import.meta.glob("../../kammern/[0-9]*.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

const PFADE = ordneKammerdateien(Object.keys(dateien));

export const KAMMERN: Kammer[] = PFADE.map((pfad) =>
  leseKammer(dateien[pfad], pfad.replace(/^.*\/kammern\//, "kammern/")),
);

/**
 * Rohdaten der Kammern in derselben Reihenfolge, als Vorlage für eigene
 * Kammern (F07-S07, T237). Nur lesen: Die Vorlage kopiert sie.
 */
export const KAMMERROH: readonly unknown[] = PFADE.map((pfad) => dateien[pfad]);

/** Kennungen der Kammerfolge; sie müssen eindeutig sein (Fortschritt, F04-S02). */
export const KENNUNGEN: string[] = KAMMERN.map((k) => k.kennung!);
const doppelt = KENNUNGEN.find((k, i) => KENNUNGEN.indexOf(k) !== i);
if (doppelt !== undefined)
  throw new Kammerfehler(`kammern/: Kennung „${doppelt}“ kommt mehrfach vor`);

/** Kapitel der Kammerfolge mit Namen (F04-S04), aus `kammern/kapitel.json`. */
export const KAPITEL = leseKapitel(kapitelliste, KAMMERN);

/** Nummern der Kapitel im Aufbau, für den Zielkorridor (T113). */
export const IM_AUFBAU: ReadonlySet<number> = new Set(
  KAPITEL.filter((k) => k.aufbau).map((k) => k.nr),
);
