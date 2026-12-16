// Einordnung des Schwierigkeitsmaßes einer eigenen Kammer (F07-S03/AK5, T203).
//
// Das Maß aller 30 Kammern des Spiels zur Laufzeit zu rechnen, dauerte
// mehrere Sekunden (T193). Die Werte stehen deshalb hier als Tabelle; die
// Messung `npm run kammermass` (tests/leistung/kammermass.messung.ts) prüft
// bei jedem Lauf, dass sie mit den gerechneten Werten übereinstimmen. Grenze:
// Das Prüftor rechnet sie nicht nach; wer Kammern oder das Maß ändert, führt
// die Messung ohnehin aus (Kammergestaltung).

/** Schwierigkeitsmaß der Kammern je Kapitel, gerundet auf eine Stelle (Stand 2026-11-26). */
export const MASS_JE_KAPITEL: Record<number, readonly number[]> = {
  1: [10.7, 10.8, 13.6, 13.1, 16.5, 19.1],
  2: [13.3, 14.3, 17.3, 15.7, 18.6, 24.0],
  3: [15.2, 17.2, 18.0, 16.0, 19.9, 27.4],
  4: [10.8, 13.3, 15.0, 13.2, 16.3, 23.7],
  5: [15.1, 17.1, 19.5, 17.3, 22.4, 29.0],
};

const median = (w: readonly number[]): number => {
  const s = [...w].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Kapitel, dessen mittlere Kammer dem Wert am nächsten liegt. */
export function aehnlichesKapitel(wert: number): number {
  let bestes = 1;
  let abstand = Infinity;
  for (const [nr, werte] of Object.entries(MASS_JE_KAPITEL)) {
    const d = Math.abs(median(werte) - wert);
    if (d < abstand) {
      abstand = d;
      bestes = Number(nr);
    }
  }
  return bestes;
}
