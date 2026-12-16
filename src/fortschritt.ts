// Gespeicherter Fortschritt und Kammerauswahl (F04-S01/AK2, AK3, F04-S02).
//
// Gespeichert werden die gelösten Kammern und die Kammer, in der es
// weitergeht, jeweils über die Kennung der Kammer (Dateiname ohne
// Reihenfolgenummer). So bleibt der Fortschritt gültig, wenn Kammern
// umnummeriert oder neue eingefügt werden. Unbekannte Kennungen, etwa von
// entfernten Kammern, werden beim Laden verworfen.
//
// Wählbar sind alle gelösten Kammern, die Kammer, in der es weitergeht, und
// die erste ungelöste. Spätere Kammern bleiben verschlossen, damit die Folge
// mit steigender Schwierigkeit erhalten bleibt.

export const FORTSCHRITTSCHLUESSEL = "oxydmare.fortschritt.v1";

export interface Fortschritt {
  /** Kennungen der gelösten Kammern. */
  geloest: string[];
  /** Kennung der Kammer, in der es weitergeht; null = von vorn. */
  aktuell: string | null;
}

export const leererFortschritt = (): Fortschritt => ({ geloest: [], aktuell: null });

/** Lädt den Fortschritt; Fehlerhaftes und Unbekanntes wird verworfen. */
export function ladeFortschritt(
  speicher: Pick<Storage, "getItem"> | null,
  kennungen: readonly string[],
): Fortschritt {
  try {
    const text = speicher?.getItem(FORTSCHRITTSCHLUESSEL);
    if (!text) return leererFortschritt();
    const roh = JSON.parse(text) as { geloest?: unknown; aktuell?: unknown };
    const bekannt = (k: unknown): k is string =>
      typeof k === "string" && kennungen.includes(k);
    const geloest = Array.isArray(roh.geloest)
      ? [...new Set(roh.geloest.filter(bekannt))]
      : [];
    return { geloest, aktuell: bekannt(roh.aktuell) ? roh.aktuell : null };
  } catch {
    return leererFortschritt();
  }
}

export function speichereFortschritt(
  speicher: Pick<Storage, "setItem"> | null,
  f: Fortschritt,
): void {
  try {
    speicher?.setItem(FORTSCHRITTSCHLUESSEL, JSON.stringify(f));
  } catch {
    // Speicher voll oder gesperrt: Der Fortschritt gilt bis zum Schließen.
  }
}

/** Fortschritt nach dem Lösen einer Kammer: gelöst, weiter geht es mit `naechste`. */
export function nachLoesung(
  f: Fortschritt,
  kennung: string,
  naechste: string,
): Fortschritt {
  const geloest = f.geloest.includes(kennung) ? f.geloest : [...f.geloest, kennung];
  return { geloest, aktuell: naechste };
}

/** Index der Kammer, mit der das Spiel beginnt. */
export function startindex(f: Fortschritt, kennungen: readonly string[]): number {
  const i = f.aktuell === null ? -1 : kennungen.indexOf(f.aktuell);
  return i >= 0 ? i : 0;
}

/** Je Kammer: darf sie in der Kammerauswahl gewählt werden? */
export function waehlbar(f: Fortschritt, kennungen: readonly string[]): boolean[] {
  const ersteOffene = kennungen.findIndex((k) => !f.geloest.includes(k));
  return kennungen.map(
    (k, i) => f.geloest.includes(k) || k === f.aktuell || i === ersteOffene,
  );
}
