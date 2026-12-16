// Meldungen der Kammerprüfung in Alltagssprache (F07-S03/AK1, T204).
//
// Das Kammerformat meldet einen Fehler technisch, für Entwickler: Feldname
// mit Index ab 0, etwa „schalter[0] berührt tore[1]“. Die Werkstatt zeigt
// stattdessen „Fehler: Schalter Nr. 1 berührt Tor Nr. 2.“ und lässt die
// Stelle im Raum aufleuchten. Übersetzt wird hier zentral, nicht an jeder
// der 100 Fehlerstellen im Kammerformat: Die Prüfungen des Spiels bleiben
// unverändert, und ein Test (tests/unit/meldungen.test.ts) übersetzt jede
// Fehlerstelle und weist Meldungen mit technischen Bezeichnern ab. Namen und
// Wendungen stehen im Textkatalog (T.kammermeldung).

import type { V3 } from "../physik/vektor";
import { T } from "../texte";

/** Betroffenes Element: Feld des Kammerformats und Index (null ohne Liste, etwa beim Start). */
export interface Elementbezug {
  art: string;
  index: number | null;
}

export interface Meldung {
  text: string;
  element: Elementbezug | null;
}

/** Ort zum Hervorheben im Raum: ein Quader; ein Punkt ist ein kleiner Quader. */
export interface Ort {
  min: V3;
  max: V3;
}

const BUCHSTABE = "A-Za-zÄÖÜäöüß";
/** Verweis mit Index, wahlweise mit Unterfeld: „stroemungen[1].richtung“. */
const VERWEIS = /\b([a-z]+)\[(\d+)\](?:\.([a-z]+))?/g;

const gross = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Feldname ohne Index als eigenes Wort, nicht Teil eines anderen Worts. */
function wort(name: string): RegExp {
  return new RegExp(`(?<![${BUCHSTABE}\\[])${name}(?![${BUCHSTABE}\\[])`, "g");
}

/** Übersetzt eine Meldung des Kammerformats oder der Lösbarkeitsprüfung. */
export function inAlltagssprache(technisch: string): Meldung {
  const K = T.kammermeldung;
  // Der gedachte Dateiname der eigenen Kammer steht vorn; er sagt dem Spieler nichts.
  let t = technisch.replace(/^[^:\s]*\.json: /, "").replace(/\.$/, "");
  if (/^Startpunkt liegt nicht frei$/.test(t))
    return { text: K.startZugebaut, element: { art: "start", index: null } };

  let element: Elementbezug | null = null;
  t = t.replace(VERWEIS, (ganz, art: string, nr: string, feld: string | undefined) => {
    const name = K.element[art];
    if (!name) return ganz;
    element ??= { art, index: Number(nr) };
    const benannt =
      art === "tore" ? K.tor(Number(nr) + 1) : K.nummer(name, Number(nr) + 1);
    return feld ? K.vonElement(K.feld[feld] ?? `„${feld}“`, benannt) : benannt;
  });
  // Felder ohne Index: einzelne Elemente (start, raum, …) und ganze Listen.
  for (const art of ["start", "raum", "dunkelzone", "name"]) {
    const muster = wort(art);
    if (muster.test(t)) {
      element ??= art === "name" ? null : { art, index: null };
      t = t.replace(wort(art), K.element[art]!);
    }
  }
  for (const [art, name] of Object.entries(K.liste)) t = t.replace(wort(art), name);
  for (const [muster, ersatz] of K.wendungen) t = t.replace(muster, ersatz);
  // Dezimalkomma wie im übrigen Spiel; Zahlen aus dem Kammerformat kommen
  // mit Punkt („1.60“), Texte mit Komma („0,5“) (Befund N10).
  t = t.replace(/(\d)\.(\d)/g, "$1,$2");
  return { text: K.fehler(gross(t)), element };
}

const istZahlen = (w: unknown, n: number): w is number[] =>
  Array.isArray(w) &&
  w.length === n &&
  w.every((z) => typeof z === "number" && Number.isFinite(z));

const RAND = 0.6;
const umPunkt = (p: number[]): Ort => ({
  min: { x: p[0]! - RAND, y: p[1]! - RAND, z: p[2]! - RAND },
  max: { x: p[0]! + RAND, y: p[1]! + RAND, z: p[2]! + RAND },
});
const quader = (q: number[]): Ort => ({
  min: {
    x: Math.min(q[0]!, q[3]!),
    y: Math.min(q[1]!, q[4]!),
    z: Math.min(q[2]!, q[5]!),
  },
  max: {
    x: Math.max(q[0]!, q[3]!),
    y: Math.max(q[1]!, q[4]!),
    z: Math.max(q[2]!, q[5]!),
  },
});

/** Felder, die bei einem Element als Ort dienen, in dieser Reihenfolge. */
const ORTSFELDER = ["bereich", "mitte", "quelle", "pos", "auf", "unter", "wand"];

/**
 * Ort eines Werts: sechs Zahlen sind ein Quader, drei ein Punkt. Auch der
 * Editor wählt Elemente über diesen Ort aus (src/werkstatt/bauen.ts, T229).
 */
export function ortVon(w: unknown): Ort | null {
  if (istZahlen(w, 6)) return quader(w);
  if (istZahlen(w, 3)) return umPunkt(w);
  if (!w || typeof w !== "object" || Array.isArray(w)) return null;
  const o = w as Record<string, unknown>;
  // Strömungsröhre: Quader zwischen „von“ und „nach“ samt Weite.
  if (istZahlen(o.von, 3) && istZahlen(o.nach, 3)) {
    const r =
      typeof o.weite === "number" && Number.isFinite(o.weite) ? o.weite / 2 : RAND;
    const a = o.von;
    const b = o.nach;
    return {
      min: {
        x: Math.min(a[0]!, b[0]!) - r,
        y: Math.min(a[1]!, b[1]!) - r,
        z: Math.min(a[2]!, b[2]!) - r,
      },
      max: {
        x: Math.max(a[0]!, b[0]!) + r,
        y: Math.max(a[1]!, b[1]!) + r,
        z: Math.max(a[2]!, b[2]!) + r,
      },
    };
  }
  for (const f of ORTSFELDER) {
    const ort = istZahlen(o[f], 6)
      ? quader(o[f])
      : istZahlen(o[f], 3)
        ? umPunkt(o[f])
        : null;
    if (ort) return ort;
  }
  return null;
}

/**
 * Ort des betroffenen Elements im Kammertext, um ihn im Raum hervorzuheben.
 * Gelesen wird aus dem Text, nicht aus der Kammer: Bei einem Fehler gibt es
 * keine gültige Kammer, und der Raum zeigt noch den letzten gültigen Stand.
 * Unvollständige oder ungültige Angaben ergeben keinen Ort.
 */
export function ortAus(roh: unknown, e: Elementbezug | null): Ort | null {
  if (!e || !roh || typeof roh !== "object" || Array.isArray(roh)) return null;
  const wert = (roh as Record<string, unknown>)[e.art];
  if (e.index === null) return ortVon(wert);
  return Array.isArray(wert) ? ortVon(wert[e.index]) : null;
}

/** Namen der unerreichbaren Muscheln, gezählt ab 1 (F07-S03/AK2). */
export function unerreichbar(indizes: readonly number[]): string {
  const K = T.kammermeldung;
  return K.unerreichbar(indizes.map((i) => K.nummer(K.element.muscheln!, i + 1)));
}
