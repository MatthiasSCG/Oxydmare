// Berührungsbeginne an Muscheln (F02-S01/AK2).
//
// Eine Berührung beginnt, wenn die Perle eine Muschel berührt, die nicht
// schon als berührt gilt. Als berührt gilt sie, bis die Perle sich deutlich
// entfernt hat (Abstandspuffer). So zählt Dauerkontakt nur einmal, auch wenn
// die Perle dabei leicht abprallt und wieder anliegt. Reine Logik ohne
// Darstellung, damit sie ohne Browser testbar ist.

/** Zusätzlicher Abstand, ab dem eine Berührung als beendet gilt. */
export const LOESEABSTAND = 0.4;

export class Beruehrungswaechter {
  private aktiv = new Set<number>();

  /**
   * @param beruehrt Muscheln, die im letzten Physikschritt berührt wurden
   * @param nah Muscheln, die noch innerhalb des Löseabstands liegen
   * @returns neu begonnene Berührungen in aufsteigender Reihenfolge
   */
  schritt(beruehrt: ReadonlySet<number>, nah: ReadonlySet<number>): number[] {
    const neu = [...beruehrt].filter((i) => !this.aktiv.has(i)).sort((a, b) => a - b);
    const weiter = new Set<number>(beruehrt);
    for (const i of this.aktiv) if (nah.has(i)) weiter.add(i);
    this.aktiv = weiter;
    return neu;
  }

  zuruecksetzen(): void {
    this.aktiv.clear();
  }
}
