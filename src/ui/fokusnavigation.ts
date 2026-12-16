// Bedienen von Menü und Abschlussbild mit dem Gamepad (F01-S09/AK4, T215).
//
// Steuerkreuz und linker Stick wählen das nächste Bedienelement in der
// gedrückten Richtung nach seiner Lage auf dem Bildschirm, nicht nach der
// Reihenfolge im Dokument (Entscheidung in E44). So gelten für Spalten,
// Zeilen nebeneinander und die Kammerauswahl dieselben Regeln. Links und
// rechts verstellen einen gewählten Regler. A wählt, wie ein Klick.
//
// Die Wahl der Richtung ist eine reine Funktion über Rechtecken, damit sie
// ohne Browser testbar ist.

import type { Taste } from "../gamepad";

export type Richtung = "hoch" | "runter" | "links" | "rechts";

export interface Rechteck {
  x: number;
  y: number;
  b: number;
  h: number;
}

const mitte = (r: Rechteck) => ({ x: r.x + r.b / 2, y: r.y + r.h / 2 });

/** Mitten, die in Richtung höchstens so weit (Bildpunkte) auseinanderliegen, bilden eine Reihe. */
const REIHE = 8;

/**
 * Index des nächsten Rechtecks in Richtung `r` von `von` aus, oder −1.
 * Zuerst zählt die nächste Reihe in der Richtung, darin das Element, das quer
 * zur Richtung am nächsten liegt. So wählt „runter“ in einer Liste immer die
 * nächste Zeile, auch wenn ein Schalter darin seitlich versetzt steht; eine
 * Gewichtung von Abstand und Versatz hätte ihn übersprungen (T215). Links und
 * rechts bleiben in der eigenen Zeile (Überlappung in der Höhe) und laufen
 * nicht um; hoch und runter laufen am Ende zur entferntesten Reihe um, wie in
 * Menülisten üblich.
 */
export function naechstes(
  von: Rechteck,
  kandidaten: readonly Rechteck[],
  r: Richtung,
): number {
  const v = mitte(von);
  const senkrecht = r === "hoch" || r === "runter";
  const vorzeichen = r === "runter" || r === "rechts" ? 1 : -1;
  const lage = kandidaten.map((k) => {
    const m = mitte(k);
    return {
      entlang: (senkrecht ? m.y - v.y : m.x - v.x) * vorzeichen,
      quer: Math.abs(senkrecht ? m.x - v.x : m.y - v.y),
      inZeile: k.y < von.y + von.h && k.y + k.h > von.y,
    };
  });
  /** Unter den passenden die nächste Reihe (kleinstes `entlang`), darin quer am nächsten. */
  const waehle = (passt: (l: (typeof lage)[number]) => boolean): number => {
    const ids = lage.flatMap((l, i) => (passt(l) ? [i] : []));
    if (ids.length === 0) return -1;
    const reihe = Math.min(...ids.map((i) => lage[i]!.entlang)) + REIHE;
    return ids
      .filter((i) => lage[i]!.entlang <= reihe)
      .reduce((a, b) => (lage[b]!.quer < lage[a]!.quer ? b : a));
  };
  const vorwaerts = waehle((l) => l.entlang > 1 && (senkrecht || l.inZeile));
  if (vorwaerts >= 0 || !senkrecht) return vorwaerts;
  // Umlauf: Das kleinste (negativste) `entlang` ist die entfernteste Reihe.
  return waehle((l) => l.entlang < -1);
}

/** Bedienelemente, die mit dem Gamepad erreichbar sind: sichtbar und nicht gesperrt. */
export function bedienelemente(behaelter: HTMLElement): HTMLElement[] {
  return [
    ...behaelter.querySelectorAll<HTMLElement>(
      "button, input[type=range], input[type=checkbox]",
    ),
  ].filter(
    (e) =>
      !(e as HTMLButtonElement | HTMLInputElement).disabled &&
      e.getClientRects().length > 0,
  );
}

const rechteck = (e: HTMLElement): Rechteck => {
  const r = e.getBoundingClientRect();
  return { x: r.left, y: r.top, b: r.width, h: r.height };
};

/**
 * Kennzeichnet, dass gerade das Gamepad bedient, damit der Fokus sichtbar
 * umrandet ist: Der Browser zeigt den Rahmen für Fokus aus einem Skript nach
 * einem Mausklick sonst nicht an. Maus oder Tastatur heben es wieder auf
 * (angeschlossen in main.ts).
 */
export function gamepadBedienung(an: boolean): void {
  document.body.toggleAttribute("data-gamepad-bedienung", an);
}

/**
 * A und Richtungen in einem offenen Behälter (Menü, Abschlussbild); true,
 * wenn die Taste dort verarbeitet wurde. Steht der Fokus außerhalb, wählt die
 * erste Richtung das erste Element, A wirkt dann nicht.
 */
export function bedienen(behaelter: HTMLElement, t: Taste): boolean {
  if (t !== "a" && t !== "hoch" && t !== "runter" && t !== "links" && t !== "rechts")
    return false;
  gamepadBedienung(true);
  const elemente = bedienelemente(behaelter);
  const aktiv = document.activeElement;
  const jetzt = elemente.find((e) => e === aktiv);
  if (t === "a") {
    // Regler werden mit links und rechts verstellt, A ändert dort nichts.
    if (jetzt && !(jetzt instanceof HTMLInputElement && jetzt.type === "range"))
      jetzt.click();
    return true;
  }
  if (!jetzt) {
    elemente[0]?.focus();
    return true;
  }
  if (
    jetzt instanceof HTMLInputElement &&
    jetzt.type === "range" &&
    (t === "links" || t === "rechts")
  ) {
    const vorher = jetzt.value;
    if (t === "links") jetzt.stepDown();
    else jetzt.stepUp();
    // Wie beim Ziehen mit der Maus: Das Menü übernimmt und speichert den Wert.
    if (jetzt.value !== vorher)
      jetzt.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  const andere = elemente.filter((e) => e !== jetzt);
  const i = naechstes(rechteck(jetzt), andere.map(rechteck), t);
  if (i >= 0) andere[i]!.focus();
  return true;
}
