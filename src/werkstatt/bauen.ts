// Bauen mit der Maus (F07-S04, Spike S2 in T229; Editorkonzept, Stufe 2).
//
// Reine Funktionen ohne Browser und ohne three.js: Sie rechnen einen Strahl
// unter dem Zeiger in eine Fläche der Kammer, einen Platz für ein neues
// Element oder ein gewähltes Element um und ändern den rohen Kammertext.
// Der Kammertext bleibt die einzige Quelle (Entscheidung in E45): Jede
// Handlung erzeugt einen neuen Text, den die Werkstatt liest wie getippten
// Text, mit denselben Regeln und derselben Prüfung.

import { laenge, type V3 } from "../physik/vektor";
import { ROEHRE_STANDARDWEITE, ROEHRE_WAND } from "../welt/roehre";
import { ortVon, type Elementbezug, type Ort } from "./meldungen";

/** Strahl von der Kamera durch den Zeiger; `richtung` hat Länge 1. */
export interface Strahl {
  ursprung: V3;
  richtung: V3;
}

/** Getroffene Fläche: Punkt und Normale, die zur Kamera zeigt. */
export interface Flaechentreffer {
  punkt: V3;
  normale: V3;
  abstand: number;
}

/**
 * Werkzeuge der Leiste in ihrer Reihenfolge; die ersten neun sind auch über
 * die Ziffern 1 bis 9 wählbar. Die Reihenfolge der ersten drei steht seit dem
 * Spike S2 fest (T229, Anleitung für den Sponsor).
 */
export const WERKZEUGE = [
  "waehlen",
  "muschel",
  "block",
  "glocke",
  "stroemung",
  "tor",
  "schalter",
  "wechselschalter",
  "roehre",
  "wirbel",
  "licht",
  "spiegel",
  "auge",
  "stein",
  "sockel",
  "dunkelzone",
] as const;
export type Werkzeug = (typeof WERKZEUGE)[number];

/** Rasterweite beim Setzen und Verschieben, in Einheiten. */
export const RASTER = 0.5;
/** Kantenlänge eines neuen Blocks. */
export const BLOCKKANTE = 2;
/** Grundwerte neuer Elemente (T230); feiner einstellbar im Eigenschaftsfeld (T234). */
export const STROEMUNG_KANTE = 2;
export const STROEMUNG_STAERKE = 3;
export const TOR_BREITE = 2;
export const TOR_HOEHE = 3;
export const TOR_TIEFE = 0.5;
/** Grundwerte der Elemente aus T231. */
export const ROEHRE_LAENGE = 6;
/** Höhe der Röhrenachse über dem Boden: halbe Weite, Wand und Rand. */
export const ROEHRE_HOEHE = 1.5;
export const WIRBEL_RADIUS = 2;
export const WIRBEL_STAERKE = 3;
export const WIRBEL_LAENGE = 4;
/** Abstand frei schwebender Elemente (Qualle, Spiegel, Auge, Stein) von ihrer Fläche. */
export const SCHWEBEHOEHE = 1.5;
/** Mitte eines Sockels über dem Boden; er darf leicht einsinken. */
export const SOCKEL_HOEHE = 0.5;
export const DUNKELZONE_KANTE = 4;

type Roh = Record<string, unknown>;
type Achse = "x" | "y" | "z";
const ACHSEN: readonly Achse[] = ["x", "y", "z"];

/** Rundung auf drei Nachkommastellen, ohne „-0“. */
const glatt = (v: number) => Math.round(v * 1000) / 1000 + 0;

/** Wert auf das Raster setzen; ohne Raster auf eine Nachkommastelle. */
export function rasten(v: number, raster: number = RASTER): number {
  return glatt(raster > 0 ? Math.round(v / raster) * raster : Math.round(v * 10) / 10);
}

/**
 * Schnitt eines Strahls mit einem achsparallelen Quader (Platten-Verfahren).
 * Liefert Eintritt und Austritt entlang des Strahls samt Achse der jeweils
 * geschnittenen Seite, oder null, wenn der Strahl den Quader verfehlt.
 */
export function schnitt(
  s: Strahl,
  q: Ort,
): { ein: number; aus: number; achseEin: Achse; achseAus: Achse } | null {
  let ein = -Infinity;
  let aus = Infinity;
  let achseEin: Achse = "x";
  let achseAus: Achse = "x";
  for (const a of ACHSEN) {
    const o = s.ursprung[a];
    const d = s.richtung[a];
    if (Math.abs(d) < 1e-12) {
      if (o < q.min[a] || o > q.max[a]) return null;
      continue;
    }
    let t1 = (q.min[a] - o) / d;
    let t2 = (q.max[a] - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > ein) {
      ein = t1;
      achseEin = a;
    }
    if (t2 < aus) {
      aus = t2;
      achseAus = a;
    }
    if (ein > aus) return null;
  }
  return { ein, aus, achseEin, achseAus };
}

/** Normale entlang einer Achse, gegen die Strahlrichtung gewandt. */
function gegenStrahl(a: Achse, s: Strahl): V3 {
  const n = { x: 0, y: 0, z: 0 };
  n[a] = s.richtung[a] > 0 ? -1 : 1;
  return n;
}

const imPunkt = (s: Strahl, t: number): V3 => ({
  x: glatt(s.ursprung.x + s.richtung.x * t),
  y: glatt(s.ursprung.y + s.richtung.y * t),
  z: glatt(s.ursprung.z + s.richtung.z * t),
});

/**
 * Nächste Fläche der Kammer unter dem Strahl: eine Innenfläche des Raums
 * oder eine Außenfläche eines Hindernisses. Die Innenflächen des Raums sind
 * auch von außen nur von innen sichtbar (die Darstellung zeichnet nur ihre
 * Vorderseite); deshalb zählt beim Raum stets der Austritt des Strahls.
 */
export function flaecheUnter(
  k: { raum: Ort; hindernisse: readonly Ort[] },
  s: Strahl,
): Flaechentreffer | null {
  let best: Flaechentreffer | null = null;
  const nimm = (t: number, a: Achse) => {
    if (t <= 1e-6 || (best && t >= best.abstand)) return;
    best = { punkt: imPunkt(s, t), normale: gegenStrahl(a, s), abstand: t };
  };
  const r = schnitt(s, k.raum);
  if (r) nimm(r.aus, r.achseAus);
  for (const h of k.hindernisse) {
    const t = schnitt(s, h);
    if (t && t.ein > 0) nimm(t.ein, t.achseEin);
  }
  return best;
}

/** Achse, entlang der eine achsparallele Normale zeigt. */
function normalenachse(n: V3): Achse {
  return ACHSEN.reduce((a, b) => (Math.abs(n[b]) > Math.abs(n[a]) ? b : a));
}

/** Punkt auf der Fläche: senkrecht zur Fläche genau, in der Fläche auf dem Raster. */
function aufFlaeche(t: Flaechentreffer, raster: number): [number, number, number] {
  const a = normalenachse(t.normale);
  return ACHSEN.map((b) =>
    b === a ? glatt(t.punkt[b]) : rasten(t.punkt[b], raster),
  ) as [number, number, number];
}

/**
 * Platz einer Muschel (oder eines Schalters) auf einer Fläche im Kammerformat:
 * Boden „auf“, Decke „unter“, Wand „wand“ mit waagrechter Richtung in den Raum.
 */
export function platzAuf(t: Flaechentreffer, raster: number = RASTER): Roh {
  const p = aufFlaeche(t, raster);
  const a = normalenachse(t.normale);
  if (a === "y") return t.normale.y > 0 ? { auf: p } : { unter: p };
  const richtung = [0, 0, 0];
  richtung[a === "x" ? 0 : 2] = Math.sign(t.normale[a]);
  return { wand: p, richtung };
}

/**
 * Neuer Block mit der Kante BLOCKKANTE, der mit einer Seite auf der
 * getroffenen Fläche aufliegt. Er wird in den Raum geschoben, soweit er
 * hineinpasst; ragt er dennoch hinaus, meldet es das Kammerformat.
 */
export function blockAuf(
  t: Flaechentreffer,
  raum: Ort,
  raster: number = RASTER,
): number[] {
  return quaderAuf(t, raum, { x: BLOCKKANTE, y: BLOCKKANTE, z: BLOCKKANTE }, raster);
}

/**
 * Quader der Größe `groesse`, der mit einer Seite auf der getroffenen Fläche
 * aufliegt und quer dazu mittig unter dem Zeiger steht; in den Raum
 * geschoben, soweit er hineinpasst.
 */
export function quaderAuf(
  t: Flaechentreffer,
  raum: Ort,
  groesse: Record<Achse, number>,
  raster: number = RASTER,
): number[] {
  const p = aufFlaeche(t, raster);
  const a = normalenachse(t.normale);
  const min: number[] = [];
  const max: number[] = [];
  ACHSEN.forEach((b, i) => {
    let lo: number;
    let hi: number;
    const g = groesse[b];
    if (b === a) {
      const nach = t.normale[a] > 0;
      lo = nach ? p[i]! : p[i]! - g;
      hi = nach ? p[i]! + g : p[i]!;
    } else {
      lo = p[i]! - g / 2;
      hi = p[i]! + g / 2;
    }
    // In den Raum schieben, ohne die Kante zu ändern.
    if (lo < raum.min[b]) [lo, hi] = [raum.min[b], raum.min[b] + (hi - lo)];
    if (hi > raum.max[b]) [lo, hi] = [raum.max[b] - (hi - lo), raum.max[b]];
    min.push(glatt(lo));
    max.push(glatt(hi));
  });
  return [...min, ...max];
}

/** Waagrechte Weltachse, die dem Blick am nächsten liegt, als Einheitsrichtung. */
function blickachse(gier: number): [number, number, number] {
  const v = pfeilschritt("vor", gier, 1);
  return [v.x, 0, v.z];
}

/**
 * Element, das ein Werkzeug auf der getroffenen Fläche setzen würde, mit der
 * Liste des Kammerformats (F07-S04/AK1, T230). null, wenn das Werkzeug hier
 * nichts setzt: „Wählen“, eine Glocke nicht auf einem Boden, ein Tor nicht auf
 * einem Boden, oder ein Text ohne gültigen Raum.
 *
 * Grundwerte: Strömung als Würfel der Kante 2 mit Stärke 3 in Blickrichtung;
 * Tor als Platte 2 breit, 3 hoch, 0,5 tief quer zum Blick; ein Schalter öffnet
 * das zuletzt gesetzte Tor, ein Wechselschalter schaltet es um. Fehlt das
 * Tor, meldet die Werkstatt das wie beim Tippen.
 */
export function neuesElement(
  w: Werkzeug,
  t: Flaechentreffer,
  roh: Roh,
  gier: number,
  raster: number = RASTER,
): { art: string; wert: unknown } | null {
  const raum = Array.isArray(roh.raum) && roh.raum.length === 6 ? ortVon(roh.raum) : null;
  if (!raum) return null;
  const boden = t.normale.y > 0.5;
  const tore = Array.isArray(roh.tore) ? roh.tore.length : 0;
  const letztesTor = tore > 0 ? { tor: tore - 1 } : {};
  switch (w) {
    case "waehlen":
      return null;
    case "muschel":
      return { art: "muscheln", wert: platzAuf(t, raster) };
    case "glocke":
      return boden
        ? { art: "muscheln", wert: { ...platzAuf(t, raster), glocke: true } }
        : null;
    case "block":
      return { art: "hindernisse", wert: blockAuf(t, raum, raster) };
    case "stroemung": {
      const k = STROEMUNG_KANTE;
      return {
        art: "stroemungen",
        wert: {
          bereich: quaderAuf(t, raum, { x: k, y: k, z: k }, raster),
          richtung: blickachse(gier),
          staerke: STROEMUNG_STAERKE,
        },
      };
    }
    case "tor": {
      if (!boden) return null;
      const quer = blickachse(gier)[0] !== 0 ? "z" : "x";
      const groesse = { x: TOR_TIEFE, y: TOR_HOEHE, z: TOR_TIEFE };
      groesse[quer] = TOR_BREITE;
      return { art: "tore", wert: { bereich: quaderAuf(t, raum, groesse, raster) } };
    }
    case "schalter":
      return { art: "schalter", wert: { ...platzAuf(t, raster), ...letztesTor } };
    case "wechselschalter":
      return {
        art: "schalter",
        wert: { ...platzAuf(t, raster), wechselt: tore > 0 ? [tore - 1] : [] },
      };
    case "roehre": {
      // Achsparallel in Blickrichtung, die Strömung fließt vom Betrachter weg;
      // die Achse liegt so hoch, dass die Wand den Boden nicht berührt, und
      // vor beiden Öffnungen bleibt eine Einheit frei (Kammerformat).
      if (!boden) return null;
      const vor = blickachse(gier);
      const a: Achse = vor[0] !== 0 ? "x" : "z";
      const halb = ROEHRE_LAENGE / 2;
      const p = aufFlaeche(t, raster);
      const mitte = { x: p[0], y: p[1] + ROEHRE_HOEHE, z: p[2] };
      const rand = ROEHRE_STANDARDWEITE / 2 + ROEHRE_WAND;
      for (const b of ["x", "z"] as const) {
        const frei = b === a ? halb + 1 : rand;
        // Grenzen zur Raummitte hin auf das Raster gerundet, damit die Röhre
        // auch am Rand im Raster liegt.
        const r = raster > 0 ? raster : 0.1;
        const lo = Math.ceil((raum.min[b] + frei) / r - 1e-9) * r;
        const hi = Math.floor((raum.max[b] - frei) / r + 1e-9) * r;
        mitte[b] = Math.min(Math.max(mitte[b], lo), hi);
      }
      const s = a === "x" ? vor[0] : vor[2];
      const ende = (k: number) => {
        const q = { ...mitte };
        q[a] += k * s * halb;
        return [glatt(q.x), glatt(q.y), glatt(q.z)];
      };
      return { art: "roehren", wert: { von: ende(-1), nach: ende(1) } };
    }
    case "wirbel":
      return {
        art: "wirbel",
        wert: {
          mitte: vorDerFlaeche(t, WIRBEL_RADIUS, raster),
          achse: [0, 1, 0],
          radius: WIRBEL_RADIUS,
          staerke: WIRBEL_STAERKE,
          laenge: WIRBEL_LAENGE,
        },
      };
    case "licht": {
      // Eine Leuchtqualle an einer Wand leuchtet in den Raum, sonst in Blickrichtung.
      const wandRichtung = Math.abs(t.normale.y) < 0.5;
      return {
        art: "licht",
        wert: {
          quelle: vorDerFlaeche(t, SCHWEBEHOEHE, raster),
          richtung: wandRichtung
            ? [t.normale.x + 0, 0, t.normale.z + 0]
            : blickachse(gier),
        },
      };
    }
    case "spiegel": {
      // Die spiegelnde Vorderseite zeigt zum Betrachter.
      const v = blickachse(gier);
      return {
        art: "spiegel",
        wert: {
          mitte: vorDerFlaeche(t, SCHWEBEHOEHE, raster),
          normale: [-v[0] + 0, 0, -v[2] + 0],
        },
      };
    }
    case "auge":
      return {
        art: "augen",
        wert: { mitte: vorDerFlaeche(t, SCHWEBEHOEHE, raster), ...letztesTor },
      };
    case "stein":
      return { art: "steine", wert: vorDerFlaeche(t, SCHWEBEHOEHE, raster) };
    case "sockel":
      // Ein Sockel öffnet das zuletzt gesetzte Tor, ohne Tor sendet er Licht in Blickrichtung.
      return {
        art: "sockel",
        wert: {
          mitte: vorDerFlaeche(t, SOCKEL_HOEHE, raster),
          ...(tore > 0 ? letztesTor : { richtung: blickachse(gier) }),
        },
      };
    case "dunkelzone": {
      const k = DUNKELZONE_KANTE;
      return {
        art: "dunkelzone",
        wert: quaderAuf(t, raum, { x: k, y: k, z: k }, raster),
      };
    }
  }
}

/** Punkt im Abstand `abstand` vor der getroffenen Fläche, quer dazu im Raster. */
function vorDerFlaeche(
  t: Flaechentreffer,
  abstand: number,
  raster: number,
): [number, number, number] {
  const p = aufFlaeche(t, raster);
  const a = normalenachse(t.normale);
  return ACHSEN.map((b, i) =>
    glatt(b === a ? p[i]! + Math.sign(t.normale[a]) * abstand : p[i]!),
  ) as [number, number, number];
}

/** Listen des Kammerformats, deren Einträge der Editor wählen kann. */
export const LISTEN = [
  "hindernisse",
  "muscheln",
  "stroemungen",
  "tore",
  "schalter",
  "roehren",
  "wirbel",
  "licht",
  "spiegel",
  "augen",
  "steine",
  "sockel",
] as const;

/** Elemente, die Wasser beschreiben statt eines Körpers; sie stehen beim Wählen hinten an. */
const BEREICHE = new Set(["stroemungen", "dunkelzone"]);

/** Alle Elemente des Kammertexts mit ihrem Ort im Raum. */
export function elementOrte(roh: Roh): { bezug: Elementbezug; ort: Ort }[] {
  const liste: { bezug: Elementbezug; ort: Ort }[] = [];
  for (const art of ["start", "dunkelzone"]) {
    const ort = ortVon(roh[art]);
    if (ort) liste.push({ bezug: { art, index: null }, ort });
  }
  for (const art of LISTEN) {
    const werte = roh[art];
    if (!Array.isArray(werte)) continue;
    werte.forEach((w, index) => {
      const ort = ortVon(w);
      if (ort) liste.push({ bezug: { art, index }, ort });
    });
  }
  return liste;
}

/**
 * Element unter dem Strahl, vor der ersten Fläche: zuerst Körper (Muschel,
 * Block, Tor …), nur ohne solche ein Wasserbereich (Strömung, Dunkelzone);
 * sonst überdeckte eine große Strömung alles, was in ihr liegt.
 */
export function elementUnter(roh: Roh, s: Strahl, bis = Infinity): Elementbezug | null {
  let koerper: { t: number; bezug: Elementbezug } | null = null;
  let bereich: { t: number; bezug: Elementbezug } | null = null;
  for (const { bezug, ort } of elementOrte(roh)) {
    const t = schnitt(s, ort);
    if (!t || t.aus < 0) continue;
    const ein = Math.max(t.ein, 0);
    if (ein > bis + 1e-3) continue;
    if (BEREICHE.has(bezug.art)) {
      if (!bereich || ein < bereich.t) bereich = { t: ein, bezug };
    } else if (!koerper || ein < koerper.t) koerper = { t: ein, bezug };
  }
  return (koerper ?? bereich)?.bezug ?? null;
}

const kopie = (roh: Roh): Roh => structuredClone(roh);

/** Wert eines Elements im rohen Kammertext, oder undefined. */
export function elementWert(roh: Roh, e: Elementbezug): unknown {
  const w = roh[e.art];
  if (e.index === null) return w;
  return Array.isArray(w) ? w[e.index] : undefined;
}

/** Felder, die einen Ort beschreiben; Richtungen und Normalen bleiben beim Verschieben. */
const ORTE = ["bereich", "mitte", "quelle", "auf", "unter", "wand", "von", "nach", "pos"];

const istZahlen = (w: unknown): w is number[] =>
  Array.isArray(w) &&
  (w.length === 3 || w.length === 6) &&
  w.every((z) => typeof z === "number" && Number.isFinite(z));

function verschoben(w: number[], d: V3): number[] {
  const v = [d.x, d.y, d.z];
  return w.map((z, i) => glatt(z + v[i % 3]!));
}

/** Verschiebt ein Element um `d`; ein Element ohne lesbaren Ort bleibt, wie es ist. */
export function verschiebe(roh: Roh, e: Elementbezug, d: V3): Roh {
  const neu = kopie(roh);
  const w = elementWert(neu, e);
  let ersatz: unknown;
  if (istZahlen(w)) ersatz = verschoben(w, d);
  else if (w && typeof w === "object" && !Array.isArray(w)) {
    const o = { ...(w as Roh) };
    for (const f of ORTE) if (istZahlen(o[f])) o[f] = verschoben(o[f], d);
    ersatz = o;
  } else return neu; // fehlt oder ohne Ort: nichts anlegen, nichts ändern
  if (e.index === null) neu[e.art] = ersatz;
  else (neu[e.art] as unknown[])[e.index] = ersatz;
  return neu;
}

/**
 * Bezugspunkt eines Elements für das Raster (T249, Befund N5): bei einem
 * Quader die untere Ecke, sonst der erste Ort in der Reihenfolge von ORTE.
 * Null, wenn das Element keinen lesbaren Ort hat.
 */
export function bezugspunkt(roh: Roh, e: Elementbezug): V3 | null {
  const w = elementWert(roh, e);
  let z: number[] | null = null;
  if (istZahlen(w)) z = w;
  else if (w && typeof w === "object" && !Array.isArray(w)) {
    const o = w as Roh;
    const f = ORTE.find((f) => istZahlen(o[f]));
    if (f) z = o[f] as number[];
  }
  return z ? { x: z[0]!, y: z[1]!, z: z[2]! } : null;
}

/** Liegt `v` auf dem Raster `r`? */
const aufRaster = (v: number, r: number) => Math.abs(v / r - Math.round(v / r)) < 1e-6;

/**
 * Schritt einer Pfeiltaste, der die Lage auf das Raster bringt (T249, Befund
 * N5): Liegt der Wert `v` neben dem Raster, führt der erste Schritt auf die
 * nächste Rasterlinie in Schrittrichtung, danach geht es in ganzen Schritten.
 * Ohne Raster gilt das Feinraster von 0,1.
 */
export function rasterschritt(v: number, schritt: number, raster: number): number {
  if (schritt === 0) return 0;
  const r = raster > 0 ? raster : 0.1;
  if (aufRaster(v, r)) return schritt;
  const ziel = schritt > 0 ? Math.ceil(v / r) * r : Math.floor(v / r) * r;
  return glatt(ziel - v);
}

/**
 * Pfeilschritt `d` (eine Achse) für ein Element, gerastert an seinem
 * Bezugspunkt; beim Formen an der wandernden Seite des Quaders.
 */
export function gerasterterSchritt(
  roh: Roh,
  e: Elementbezug,
  d: V3,
  raster: number,
  seiten?: Seiten,
): V3 {
  const q = seiten ? quaderVon(roh, e) : null;
  const p = bezugspunkt(roh, e);
  const neu = { ...d };
  ACHSEN.forEach((a, i) => {
    if (d[a] === 0) return;
    const s = seiten?.[a];
    const v = q && s ? q[s === "min" ? i : i + 3]! : p?.[a];
    if (v !== undefined) neu[a] = rasterschritt(v, d[a], raster);
  });
  return neu;
}

/**
 * Versatz beim Ziehen um `diff`, so dass der Bezugswert `v` (Bezugspunkt oder
 * wandernde Seite zu Beginn des Zugs) auf dem Raster landet (T249, Befund N5).
 * Vorher rastete nur der Versatz: Ein Element bei 0,3 blieb neben dem Raster.
 */
export function gerasterterVersatz(v: number, diff: number, raster: number): number {
  return glatt(rasten(v + diff, raster) - v);
}

/**
 * Setzt eine Muschel oder einen Schalter auf eine andere Fläche: Der Platz
 * („auf“, „unter“, „wand“ mit Richtung) wird ersetzt, alle übrigen Angaben
 * (Glocke, Tor) bleiben.
 */
export function versetzeAuf(
  roh: Roh,
  e: Elementbezug,
  t: Flaechentreffer,
  raster = RASTER,
): Roh {
  const neu = kopie(roh);
  const w = elementWert(neu, e);
  if (!w || typeof w !== "object" || Array.isArray(w) || e.index === null) return neu;
  const o = { ...(w as Roh) };
  for (const f of ["auf", "unter", "wand", "richtung"]) delete o[f];
  (neu[e.art] as unknown[])[e.index] = { ...platzAuf(t, raster), ...o };
  return neu;
}

/** Elemente, die auf einer Fläche sitzen und beim Ziehen die Fläche wechseln. */
export const AUF_FLAECHEN = new Set(["muscheln", "schalter"]);

/** Verweise auf Tore: Feld „tor“ bei Schaltern, Lichtaugen und Sockeln, „wechselt“ bei Wechselschaltern. */
const TORVERWEISE = ["schalter", "augen", "sockel"];

/**
 * Löscht ein Element. Der Startpunkt bleibt (ohne ihn gibt es keine Kammer).
 * Beim Löschen eines Tors rücken die Verweise auf spätere Tore nach; Verweise
 * auf das gelöschte Tor entfallen, und das Kammerformat meldet danach das
 * Element ohne Tor, statt dass es stillschweigend ein anderes Tor öffnet.
 */
export function loesche(roh: Roh, e: Elementbezug): Roh {
  const neu = kopie(roh);
  if (e.art === "start") return neu;
  if (e.index === null) {
    delete neu[e.art];
    return neu;
  }
  const liste = neu[e.art];
  if (!Array.isArray(liste) || e.index >= liste.length) return neu;
  liste.splice(e.index, 1);
  if (e.art !== "tore") return neu;
  const i = e.index;
  const rueck = (t: number) => (t > i ? t - 1 : t);
  for (const art of TORVERWEISE) {
    const l = neu[art];
    if (!Array.isArray(l)) continue;
    neu[art] = l.map((w: unknown) => {
      if (!w || typeof w !== "object" || Array.isArray(w)) return w;
      const o = { ...(w as Roh) };
      if (typeof o.tor === "number") {
        if (o.tor === i) delete o.tor;
        else o.tor = rueck(o.tor);
      }
      if (Array.isArray(o.wechselt))
        o.wechselt = (o.wechselt as unknown[])
          .filter((t) => t !== i)
          .map((t) => (typeof t === "number" ? rueck(t) : t));
      return o;
    });
  }
  return neu;
}

/**
 * Fügt einen Eintrag am Ende einer Liste an; liefert Text und Bezug des neuen
 * Elements. Die Dunkelzone ist keine Liste, es gibt höchstens eine: Eine neue
 * ersetzt die alte (T231).
 */
export function fuegeAn(
  roh: Roh,
  art: string,
  wert: unknown,
): { roh: Roh; bezug: Elementbezug } {
  const neu = kopie(roh);
  if (art === "dunkelzone") {
    neu[art] = wert;
    return { roh: neu, bezug: { art, index: null } };
  }
  const liste = Array.isArray(neu[art]) ? (neu[art] as unknown[]) : [];
  liste.push(wert);
  neu[art] = liste;
  return { roh: neu, bezug: { art, index: liste.length - 1 } };
}

/**
 * Schritt der Pfeiltasten bezogen auf die Blickrichtung der Bau-Kamera:
 * „vor“ ist die Weltachse, die dem Blick am nächsten liegt, damit ein
 * Element immer entlang einer Rasterlinie wandert.
 */
export function pfeilschritt(
  taste: "vor" | "zurueck" | "links" | "rechts" | "hoch" | "runter",
  gier: number,
  schritt: number = RASTER,
): V3 {
  if (taste === "hoch") return { x: 0, y: schritt, z: 0 };
  if (taste === "runter") return { x: 0, y: -schritt, z: 0 };
  // Gier 0 blickt nach −z (src/eingabe.ts, richtungen).
  const vorne = { x: -Math.sin(gier), z: -Math.cos(gier) };
  const achse: "x" | "z" = Math.abs(vorne.x) > Math.abs(vorne.z) ? "x" : "z";
  const vor = { x: 0, y: 0, z: 0 };
  vor[achse] = Math.sign(vorne[achse]) * schritt;
  // Rechts ist Vorne um 90° im Uhrzeigersinn, von oben gesehen.
  const rechts = { x: -vor.z, y: 0, z: vor.x };
  const m = {
    vor: vor,
    zurueck: { x: -vor.x, y: 0, z: -vor.z },
    rechts,
    links: { x: -rechts.x, y: 0, z: -rechts.z },
  };
  const d = m[taste];
  return { x: d.x + 0, y: 0, z: d.z + 0 };
}

/** Schnitt eines Strahls mit der waagrechten Ebene der Höhe `y`; null, wenn er sie nicht trifft. */
export function aufEbene(s: Strahl, y: number): V3 | null {
  if (Math.abs(s.richtung.y) < 1e-9) return null;
  const t = (y - s.ursprung.y) / s.richtung.y;
  if (t <= 0 || laenge(s.richtung) === 0) return null;
  return imPunkt(s, t);
}

/** Kleinste Kante eines geformten Quaders. */
export const MINDESTKANTE = 0.2;

/** Seiten eines Quaders, die beim Formen wandern: je Achse die untere oder obere. */
export type Seiten = Partial<Record<Achse, "min" | "max">>;

const istQuader = (w: unknown): w is number[] =>
  Array.isArray(w) &&
  w.length === 6 &&
  w.every((z) => typeof z === "number" && Number.isFinite(z));

/**
 * Quader eines Elements, das sich formen lässt (F07-S04/AK2, T232): Block,
 * Tor, Strömung und Dunkelzone. Andere Elemente haben keinen Quader; ihre
 * Größe regelt das Eigenschaftsfeld (Radius, Weite).
 */
export function quaderVon(roh: Roh, e: Elementbezug): number[] | null {
  const w = elementWert(roh, e);
  if (e.art === "hindernisse" || e.art === "dunkelzone") return istQuader(w) ? w : null;
  if (
    (e.art === "tore" || e.art === "stroemungen") &&
    w &&
    typeof w === "object" &&
    !Array.isArray(w)
  ) {
    const b = (w as Roh).bereich;
    return istQuader(b) ? b : null;
  }
  return null;
}

/**
 * Formt einen Quader: Die genannten Seiten wandern um `d`, die übrigen
 * bleiben. Keine Kante wird kleiner als MINDESTKANTE; eine Seite hält dort an,
 * statt über die gegenüberliegende zu springen.
 */
export function forme(roh: Roh, e: Elementbezug, seiten: Seiten, d: V3): Roh {
  const neu = kopie(roh);
  const q = quaderVon(neu, e);
  if (!q) return neu;
  const r = [...q];
  ACHSEN.forEach((a, i) => {
    const s = seiten[a];
    if (s === "min") r[i] = glatt(Math.min(q[i]! + d[a], q[i + 3]! - MINDESTKANTE));
    if (s === "max") r[i + 3] = glatt(Math.max(q[i + 3]! + d[a], q[i]! + MINDESTKANTE));
  });
  if (e.art === "hindernisse" || e.art === "dunkelzone") {
    if (e.index === null) neu[e.art] = r;
    else (neu[e.art] as unknown[])[e.index] = r;
  } else {
    const l = neu[e.art] as Roh[];
    l[e.index!] = { ...l[e.index!]!, bereich: r };
  }
  return neu;
}

/**
 * Seite, die eine Pfeiltaste mit Umschalt formt, bezogen auf den Blick:
 * links und rechts die rechte Seite, vor und zurück die hintere, Bild auf und
 * ab die obere. Der Schritt selbst ist der Pfeilschritt.
 */
export function seiteFuer(
  taste: "vor" | "zurueck" | "links" | "rechts" | "hoch" | "runter",
  gier: number,
): Seiten {
  if (taste === "hoch" || taste === "runter") return { y: "max" };
  const richtung = pfeilschritt(
    taste === "links" || taste === "rechts" ? "rechts" : "vor",
    gier,
    1,
  );
  const a: Achse = richtung.x !== 0 ? "x" : "z";
  return { [a]: richtung[a] > 0 ? "max" : "min" };
}

/** Ecke, die ein Griff beim Formen mit der Maus zieht: die dem Griffpunkt nächsten Seiten in x und z. */
export function eckeAm(q: number[], griff: V3): Seiten {
  return {
    x: griff.x >= (q[0]! + q[3]!) / 2 ? "max" : "min",
    z: griff.z >= (q[2]! + q[5]!) / 2 ? "max" : "min",
  };
}
