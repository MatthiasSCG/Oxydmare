// Goldene Zeichen der Atemmuscheln (F02-S02/AK4). Die Zeichen unterscheiden
// sich allein durch ihre Form, damit sie auch bei Farbsehschwäche sicher
// erkennbar sind. Sie sind selbst entworfen und werden im Programm
// gezeichnet: einfache geometrische Grundformen mit klarer Silhouette.

export const ZEICHEN_NAMEN = [
  "Kreis",
  "Dreieck",
  "Quadrat",
  "Zwei Punkte",
  "Stern",
  "Kreuz",
  "Welle",
  "Mond",
  "Sechseck",
  "Spirale",
  "Pfeil",
  "Ring mit Punkt",
] as const;

export const ANZAHL_ZEICHEN = ZEICHEN_NAMEN.length;

type Pinsel = CanvasRenderingContext2D;

function vieleck(k: Pinsel, ecken: number, r: number, drehung = -Math.PI / 2): void {
  k.beginPath();
  for (let i = 0; i < ecken; i++) {
    const w = drehung + (i * 2 * Math.PI) / ecken;
    const x = Math.cos(w) * r;
    const y = Math.sin(w) * r;
    if (i === 0) k.moveTo(x, y);
    else k.lineTo(x, y);
  }
  k.closePath();
}

/** Zeichnet Zeichen `nr` zentriert um (0, 0) mit Radius etwa `r`. */
export function zeichne(k: Pinsel, nr: number, r: number): void {
  k.beginPath();
  switch (nr % ANZAHL_ZEICHEN) {
    case 0: // Kreis
      k.arc(0, 0, r * 0.8, 0, 2 * Math.PI);
      k.stroke();
      break;
    case 1: // Dreieck
      vieleck(k, 3, r * 0.9);
      k.stroke();
      break;
    case 2: // Quadrat
      vieleck(k, 4, r * 0.95, Math.PI / 4);
      k.stroke();
      break;
    case 3: // Zwei Punkte (ersetzt die Raute, die dem gedrehten Quadrat zu ähnlich war)
      k.arc(-r * 0.45, 0, r * 0.3, 0, 2 * Math.PI);
      k.fill();
      k.beginPath();
      k.arc(r * 0.45, 0, r * 0.3, 0, 2 * Math.PI);
      k.fill();
      break;
    case 4: {
      // Stern
      k.beginPath();
      for (let i = 0; i < 10; i++) {
        const w = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? r * 0.95 : r * 0.4;
        if (i === 0) k.moveTo(Math.cos(w) * rr, Math.sin(w) * rr);
        else k.lineTo(Math.cos(w) * rr, Math.sin(w) * rr);
      }
      k.closePath();
      k.fill();
      break;
    }
    case 5: // Kreuz
      k.moveTo(-r * 0.8, 0);
      k.lineTo(r * 0.8, 0);
      k.moveTo(0, -r * 0.8);
      k.lineTo(0, r * 0.8);
      k.stroke();
      break;
    case 6: // Welle
      k.moveTo(-r * 0.9, 0);
      for (let i = 0; i <= 40; i++) {
        const x = -r * 0.9 + (i / 40) * 1.8 * r;
        k.lineTo(x, Math.sin((i / 40) * 2 * Math.PI) * r * 0.45);
      }
      k.stroke();
      break;
    case 7: // Mond
      k.arc(0, 0, r * 0.8, Math.PI * 0.3, Math.PI * 1.7);
      k.arc(r * 0.35, 0, r * 0.62, Math.PI * 1.62, Math.PI * 0.38, true);
      k.closePath();
      k.fill();
      break;
    case 8: // Sechseck
      vieleck(k, 6, r * 0.85, 0);
      k.stroke();
      break;
    case 9: // Spirale
      for (let i = 0; i <= 80; i++) {
        const w = (i / 80) * 4 * Math.PI;
        const rr = (i / 80) * r * 0.9;
        if (i === 0) k.moveTo(0, 0);
        else k.lineTo(Math.cos(w) * rr, Math.sin(w) * rr);
      }
      k.stroke();
      break;
    case 10: // Pfeil nach oben
      k.moveTo(0, r * 0.85);
      k.lineTo(0, -r * 0.85);
      k.moveTo(-r * 0.55, -r * 0.3);
      k.lineTo(0, -r * 0.85);
      k.lineTo(r * 0.55, -r * 0.3);
      k.stroke();
      break;
    default: // Ring mit Punkt
      k.arc(0, 0, r * 0.8, 0, 2 * Math.PI);
      k.stroke();
      k.beginPath();
      k.arc(0, 0, r * 0.22, 0, 2 * Math.PI);
      k.fill();
  }
}
