// Kammerprüfung im Hintergrund (F07-S03/AK3, Spike S1 in T198, Risiko RE1).
//
// Startet die Lösbarkeitsprüfung in einem Web Worker, damit die Werkstatt
// beim Prüfen nicht stockt. Eine neue Prüfung oder `abbrechen()` beendet die
// laufende sofort: Der Worker wird beendet und beim nächsten Auftrag neu
// angelegt; eine Prüfung im Hauptthread ließe sich nicht abbrechen.
import PruefArbeiter from "./pruefarbeiter?worker&inline";
import type { Erreichbarkeit } from "../welt/erreichbarkeit";

export interface PruefAuftrag {
  nr: number;
  roh: unknown;
  /** Gedachter Dateiname für das Kammerformat (Kennung und Kapitel). */
  datei: string;
  /** Auch das Schwierigkeitsmaß rechnen (F07-S03/AK5). */
  mass?: boolean;
}

export type PruefAntwort =
  | { nr: number; art: "ergebnis"; ergebnis: Erreichbarkeit; wert?: number; ms: number }
  | { nr: number; art: "fehler"; meldung: string; ms: number };

export type PruefErgebnis = PruefAntwort | { nr: number; art: "abgebrochen" };

export class Hintergrundpruefung {
  private arbeiter: Worker | null = null;
  private nr = 0;
  private offen: ((e: PruefErgebnis) => void) | null = null;

  /** Prüft eine Kammer; eine laufende Prüfung wird vorher abgebrochen. */
  pruefe(roh: unknown, datei: string, mass = false): Promise<PruefErgebnis> {
    this.abbrechen();
    const nr = ++this.nr;
    const arbeiter = (this.arbeiter ??= new PruefArbeiter());
    return new Promise((fertig) => {
      this.offen = fertig;
      arbeiter.onmessage = (e: MessageEvent<PruefAntwort>) => {
        if (e.data.nr !== nr) return;
        this.offen = null;
        fertig(e.data);
      };
      arbeiter.onerror = (e) => {
        e.preventDefault();
        this.offen = null;
        fertig({ nr, art: "fehler", meldung: e.message, ms: 0 });
      };
      arbeiter.postMessage({ nr, roh, datei, mass } satisfies PruefAuftrag);
    });
  }

  /** Beendet eine laufende Prüfung; ihr Versprechen meldet „abgebrochen“. */
  abbrechen(): void {
    if (!this.offen) return;
    this.arbeiter?.terminate();
    this.arbeiter = null;
    const offen = this.offen;
    this.offen = null;
    offen({ nr: this.nr, art: "abgebrochen" });
  }
}
