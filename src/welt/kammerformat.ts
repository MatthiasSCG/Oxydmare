// Kammerformat (F04-S01/AK4).
//
// Jede Kammer ist eine JSON-Datei im Ordner `kammern/` mit dem Namen
// `kapitel-kammer-name.json`, etwa `1-03-tor.json`. Der Build bindet alle
// Kammerdateien ein; die Reihenfolge der Kammerfolge ergibt sich aus den
// Dateinamen. Die Kapitelnamen stehen in `kammern/kapitel.json` (F04-S04).
// Eine neue Kammer ist eine neue Datei, das Programm bleibt unverändert.
//
// Aufbau einer Kammerdatei (Längen in Einheiten, eine Einheit = Durchmesser
// der Perle):
//   name          Anzeigename
//   beschreibung  kurzer Text für Entwickler (optional)
//   raum          Innenraum als Quader [x0, y0, z0, x1, y1, z1]
//   start         Startpunkt der Perle [x, y, z]
//   hindernisse   Liste von Quadern
//   muscheln      Liste von Plätzen, je einer von:
//                   { "auf": [x, y, z] }    auf einer Fläche der Höhe y
//                   { "unter": [x, y, z] }  unter einer Fläche der Höhe y
//                   { "wand": [x, y, z], "richtung": [nx, 0, nz] }
//                                           an einer Wand, Öffnung in Richtung
//                 bei „auf“ zusätzlich "glocke": true für eine Glasglocke
//                 (F06-S07); sie ragt in kein Hindernis über der Fläche und
//                 steht in keiner Strömung, Röhre und keinem Wirbel
//   stroemungen   Liste von { "bereich": Quader, "richtung": [x, y, z],
//                 "staerke": Beschleunigung in E/s² } (optional, F06-S01)
//   tore          Liste von { "bereich": Quader } (optional, F06-S02);
//                 höchstens vier, damit jedes Paar eine eigene Farbe hat
//   schalter      Liste von Plätzen wie bei den Muscheln, zusätzlich
//                 "tor": Index des Tors, das der Schalter öffnet, oder
//                 "wechselt": Liste der Tore, die er bei jeder Berührung
//                 umschaltet (F06-S06; nicht zusammen mit Röhren oder
//                 unüberwindbaren Strömungen)
//                 (optional; jedes Tor braucht mindestens einen Schalter)
//   roehren       Liste von { "von": [x, y, z], "nach": [x, y, z],
//                 "weite": lichte Weite (optional, Standard 2, ab 1,2) }
//                 (optional, F06-S04): achsparallele Strömungsröhre, das
//                 Wasser fließt von „von“ nach „nach“ und ist bei jeder
//                 Reglerstellung unüberwindbar. Wände und Strömung entstehen
//                 beim Laden; vor beiden Öffnungen bleibt eine Einheit frei.
//   wirbel        Liste von { "mitte": [x, y, z], "achse": [0, 1, 0],
//                 "radius": R, "staerke": E/s², "laenge": L (optional) }
//                 (optional, F06-S05): Wasser kreist um die achsparallele
//                 Achse, Drehsinn nach dem Vorzeichen (rechte Hand). Die
//                 Stärke gilt bei halbem Radius und für die Standardwerte,
//                 höchstens 80 % des Tastaturbezugs (src/physik/wirbel.ts);
//                 ohne „laenge“ reicht der Wirbel durch die ganze Kammer. Ein
//                 Wirbel darf keine unüberwindbare Strömung oder Röhre berühren.
//   licht, spiegel, augen  Leuchtquallen, Spiegelmuscheln und Lichtaugen
//                 (optional, F06-S09), Einzelheiten bei lichtAus; ein Tor
//                 darf statt eines Schalters ein Lichtauge haben
//   steine, sockel  Leuchtsteine und Sockel (optional, F06-S10),
//                 Einzelheiten bei steineAus; ein Tor darf statt eines
//                 Schalters einen Sockel haben
//   dunkelzone    Quader (optional, F06-S08, ab Kapitel 4): trübes Wasser,
//                 in dem man nur nahe der Perle etwas sieht; jede Kante
//                 höchstens 10, der Start liegt nicht darin
// Die Prüfung meldet Fehler mit Dateiname und Feld. Eine fehlerhafte Kammer
// fällt in den Unit-Tests auf, die das Prüftor vor jedem Commit ausführt.

import { ANZAHL_ZEICHEN } from "../darstellung/zeichen";
import { BERUEHRUNG, naechsterPunkt, type Quader } from "../physik/kollision";
import { standardwerte } from "../einstellungen";
import { unueberwindbarAb, type Stroemung } from "../physik/stroemung";
import {
  tastaturbezug,
  WIRBEL_HOECHSTANTEIL,
  wirbelhuelle,
  type Wirbel,
} from "../physik/wirbel";
import { laenge, minus, v3, type V3 } from "../physik/vektor";
import { pruefeZeichen } from "../regeln/muscheln";
import {
  baueRoehre,
  roehrenachse,
  ROEHRE_MINDESTWEITE,
  ROEHRE_STANDARDWEITE,
  type Roehre,
} from "./roehre";
import {
  GLOCKE_RADIUS,
  MUSCHEL_RADIUS,
  PERLE_RADIUS,
  SCHALTER_RADIUS,
  AUGE_RADIUS,
  LICHT_STARTABSTAND,
  SOCKEL_RADIUS,
  SPIEGEL_KOERPER,
  SPIEGEL_RADIUS,
  STEIN_RADIUS,
  toreVon,
  type Kammer,
  type Lichtauge,
  type Lichtquelle,
  type SockelPlatz,
  type SpiegelPlatz,
  type MuschelPlatz,
  type SchalterPlatz,
  type Tor,
} from "./testkammer";

/** Abstand des Muschelmittelpunkts von der Fläche, auf der sie sitzt. */
const EINSATZ = 0.3;

/** Höchstzahl der Tore je Kammer; je Paar aus Schalter und Tor eine Farbe. */
export const HOECHSTE_TORZAHL = 4;

export class Kammerfehler extends Error {}

type Roh = Record<string, unknown>;

function zahlen(wert: unknown, anzahl: number, wo: string): number[] {
  if (
    !Array.isArray(wert) ||
    wert.length !== anzahl ||
    !wert.every((z) => typeof z === "number" && Number.isFinite(z))
  ) {
    throw new Kammerfehler(`${wo} muss ${anzahl} Zahlen enthalten`);
  }
  return wert as number[];
}

function punkt(wert: unknown, wo: string): V3 {
  const [x, y, z] = zahlen(wert, 3, wo);
  return v3(x, y, z);
}

/**
 * Lichtstrahl, Spiegelmuscheln und Lichtaugen (F06-S09/AK5, T134):
 *   licht   Liste von { "quelle": [x, y, z], "richtung": [dx, dy, dz] }
 *   spiegel Liste von { "mitte": [x, y, z], "normale": [nx, ny, nz],
 *           "offen": true | false } (Standard offen); die Vorderseite spiegelt
 *   augen   Liste von { "mitte": [x, y, z], "tor": i }; ein getroffenes Auge
 *           öffnet sein Tor bis zum Neubeginn
 * Alle liegen im Raum; Richtung und Normale dürfen nicht null sein.
 * Umgebungsregeln bei den Spiegelmuscheln, Leuchtquallen und Lichtaugen in
 * leseKammer (T135, T152); Lösbarkeitsprüfung in erreichbarkeit.ts.
 */
function lichtAus(
  r: Roh,
  raum: Quader,
  torzahl: number,
): { lichter: Lichtquelle[]; spiegel: SpiegelPlatz[]; augen: Lichtauge[] } {
  const liste = (k: string) => (Array.isArray(r[k]) ? (r[k] as unknown[]) : []);
  const imRaum = (p: V3, wo: string) => {
    for (const a of ["x", "y", "z"] as const)
      if (p[a] <= raum.min[a] || p[a] >= raum.max[a])
        throw new Kammerfehler(`${wo} liegt nicht im Raum`);
  };
  const richtung = (wert: unknown, wo: string) => {
    const d = punkt(wert, wo);
    const l = laenge(d);
    if (l < 1e-9) throw new Kammerfehler(`${wo} darf nicht null sein`);
    return v3(d.x / l, d.y / l, d.z / l);
  };
  const objekt = (wert: unknown, wo: string) => {
    if (!wert || typeof wert !== "object")
      throw new Kammerfehler(`${wo} muss ein Objekt sein`);
    return wert as Roh;
  };
  const lichter = liste("licht").map((w, i) => {
    const o = objekt(w, `licht[${i}]`);
    const pos = punkt(o.quelle, `licht[${i}].quelle`);
    imRaum(pos, `licht[${i}].quelle`);
    return { pos, richtung: richtung(o.richtung, `licht[${i}].richtung`) };
  });
  const spiegel = liste("spiegel").map((w, i) => {
    const o = objekt(w, `spiegel[${i}]`);
    const pos = punkt(o.mitte, `spiegel[${i}].mitte`);
    imRaum(pos, `spiegel[${i}].mitte`);
    if (o.offen !== undefined && typeof o.offen !== "boolean")
      throw new Kammerfehler(`spiegel[${i}].offen muss true oder false sein`);
    return {
      pos,
      normale: richtung(o.normale, `spiegel[${i}].normale`),
      offen: o.offen !== false,
    };
  });
  const augen = liste("augen").map((w, i) => {
    const o = objekt(w, `augen[${i}]`);
    const pos = punkt(o.mitte, `augen[${i}].mitte`);
    imRaum(pos, `augen[${i}].mitte`);
    const t = o.tor;
    if (typeof t !== "number" || !Number.isInteger(t) || t < 0 || t >= torzahl)
      throw new Kammerfehler(
        `augen[${i}].tor muss ein Torindex von 0 bis ${torzahl - 1} sein`,
      );
    return { pos, tor: t };
  });
  return { lichter, spiegel, augen };
}

/**
 * Leuchtsteine und Sockel (F06-S10/AK5, T136):
 *   steine  Liste von Orten [x, y, z]; ein Stein schwebt dort frei
 *   sockel  Liste von { "mitte": [x, y, z], "tor": i } oder
 *           { "mitte": [x, y, z], "richtung": [dx, dy, dz] }: mit Stein öffnet
 *           er sein Tor oder sendet einen Lichtstrahl
 * Jeder Stein passt in jeden Sockel; mindestens so viele Steine wie Sockel
 * sind nicht verlangt, einen Sockel, der sich nie belegen lässt, meldet die
 * Lösbarkeitsprüfung ([[T137]]). Höchstens HOECHSTE_STEINZAHL Steine und
 * ebenso viele Sockel, damit die Zustandssuche klein bleibt (Risiko R8).
 * Umgebungsregeln in pruefeSteine.
 */
function steineAus(
  r: Roh,
  raum: Quader,
  torzahl: number,
): { steine: V3[]; sockel: SockelPlatz[] } {
  const liste = (k: string) => (Array.isArray(r[k]) ? (r[k] as unknown[]) : []);
  const imRaum = (p: V3, wo: string) => {
    for (const a of ["x", "y", "z"] as const)
      if (p[a] <= raum.min[a] || p[a] >= raum.max[a])
        throw new Kammerfehler(`${wo} liegt nicht im Raum`);
  };
  const steine = liste("steine").map((w, i) => {
    const p = punkt(w, `steine[${i}]`);
    imRaum(p, `steine[${i}]`);
    return p;
  });
  const sockel = liste("sockel").map((w, i): SockelPlatz => {
    const wo = `sockel[${i}]`;
    if (!w || typeof w !== "object") throw new Kammerfehler(`${wo} muss ein Objekt sein`);
    const o = w as Roh;
    const pos = punkt(o.mitte, `${wo}.mitte`);
    imRaum(pos, `${wo}.mitte`);
    if ((o.tor === undefined) === (o.richtung === undefined))
      throw new Kammerfehler(`${wo}: genau eines von „tor“ oder „richtung“`);
    if (o.tor !== undefined) {
      const t = o.tor;
      if (typeof t !== "number" || !Number.isInteger(t) || t < 0 || t >= torzahl)
        throw new Kammerfehler(
          `${wo}.tor muss ein Torindex von 0 bis ${torzahl - 1} sein`,
        );
      return { pos, tor: t };
    }
    const d = punkt(o.richtung, `${wo}.richtung`);
    const l = laenge(d);
    if (l < 1e-9) throw new Kammerfehler(`${wo}.richtung darf nicht null sein`);
    return { pos, richtung: v3(d.x / l, d.y / l, d.z / l) };
  });
  if (sockel.length > 0 && steine.length === 0)
    throw new Kammerfehler("sockel brauchen mindestens einen stein");
  if (steine.length > HOECHSTE_STEINZAHL || sockel.length > HOECHSTE_STEINZAHL)
    throw new Kammerfehler(
      `steine, sockel: höchstens ${HOECHSTE_STEINZAHL} Steine und ${HOECHSTE_STEINZAHL} Sockel je Kammer`,
    );
  return { steine, sockel };
}

/** Höchstzahl der Steine und der Sockel je Kammer (F06-S10, Risiko R8). */
export const HOECHSTE_STEINZAHL = 4;

/**
 * Mindestabstand eines Steins von jedem Sockel, Mittelpunkt zu Mittelpunkt
 * (T137, Annahme STEIN-SOCKEL der Lösbarkeitsprüfung). Die Perle berührt einen
 * Sockel bis 0,5 + 0,5 + 0,06 = 1,06 Abstand und nimmt einen Stein bis
 * 0,5 + 0,3 + 0,06 = 0,86 auf. Nach dem Aufnehmen steht die Perle in der
 * Prüfung bis 0,86 + 0,2 (Rasterweite) vom Stein, muss also außerhalb der
 * Sockelzone bleiben: 1,06 + 1,06 = 2,12. Nach dem Einsetzen steht sie bis
 * 0,5 + 0,5 + 0,03 + 0,3 = 1,33 vom Sockel (Reichweite der letzten Bahn) und
 * muss außerhalb der Steinzone bleiben: 1,33 + 0,86 = 2,19. Aufgerundet mit
 * Rand (Befund N6 der Prüfung Phase 9 berichtigte die frühere Rechnung).
 */
export const STEIN_SOCKELABSTAND = 2.5;

/**
 * Umgebung der Leuchtsteine und Sockel (F06-S10/AK5, Lernlog L013). Ein Stein
 * (Kugel 0,3) steckt in keinem Hindernis, Tor und keiner Röhre und berührt
 * keine Muschel, Glocke, keinen Schalter, keine Spiegelscheibe und keinen
 * anderen Stein; er liegt mindestens STEIN_SOCKELABSTAND von jedem Sockel und
 * außer Reichweite des Aufnehmens vom Start. Ein Sockel (Körper 0,5) berührt
 * keine Tore, Röhren, Muscheln, Glocken, Schalter, Spiegelscheiben, keinen
 * anderen Sockel und nicht den Start; in den Boden darf er einsinken.
 */
/**
 * Auslöseabstand (T152, Annahme LETZTE-BAHN der Lösbarkeitsprüfung): So weit
 * liegt ein Stein bzw. Sockel mindestens von Muscheln, Glocken, Schaltern,
 * Spiegelmuscheln und anderen Sockeln, gemessen von Mittelpunkt zu Mittelpunkt
 * zuzüglich des Körperradius. Die Prüfung rechnet die letzte Bahn zu einem
 * Körper ohne Auslösezonen; sie kreuzt keine, wenn die Zone (0,86 bzw. 1,06)
 * und die Reichweite der letzten Bahn (Perle 0,5, halbe Toleranz 0,03,
 * anderthalb Rasterweiten 0,3) nebeneinander Platz haben.
 */
export const AUSLOESEABSTAND_STEIN = 1.7;
export const AUSLOESEABSTAND_SOCKEL = 1.9;

/**
 * Mindestdicke von Wänden und Toren in Reichweite eines Steins bzw. Sockels
 * (T152, Befund N2 der Prüfung Phase 9). Das Spiel misst beim Aufnehmen und
 * Einsetzen nur den Abstand; durch eine dünnere Wand griffe die Perle
 * hindurch. Stein: 0,86 Reichweite, Stein mindestens 0,3 vor der Wand,
 * Perle 0,5 dahinter; Sockel: 1,06 Reichweite, Mittelpunkt auch in der Wand.
 */
export const WANDDICKE_STEIN = 0.1;
export const WANDDICKE_SOCKEL = 0.6;

function pruefeSteine(
  steine: readonly V3[],
  sockel: readonly SockelPlatz[],
  hindernisse: readonly Quader[],
  sperrbereiche: readonly [string, Quader][],
  kugeln: readonly [string, MuschelPlatz, number][],
  spiegel: readonly SpiegelPlatz[],
  start: V3,
): void {
  const zu = (p: V3, q: Quader) => laenge(minus(p, naechsterPunkt(q, p)));
  const dicke = (q: Quader) =>
    Math.min(q.max.x - q.min.x, q.max.y - q.min.y, q.max.z - q.min.z);
  const waende: [string, Quader][] = [
    ...hindernisse.map((q, j): [string, Quader] => [`hindernisse[${j}]`, q]),
    ...sperrbereiche,
  ];
  // Wände in Reichweite dick genug (Befund N2) und Abstand zu anderen
  // Körpern (Annahme LETZTE-BAHN).
  const umgebung = (
    p: V3,
    reichweite: number,
    mindestdicke: number,
    ausloeseabstand: number,
    wo: string,
  ) => {
    for (const [name, q] of waende)
      if (zu(p, q) < reichweite && dicke(q) < mindestdicke)
        throw new Kammerfehler(
          `${wo}: ${name} in Reichweite nur ${dicke(q).toFixed(2)} dick (mindestens ${mindestdicke}, sonst greift die Perle durch die Wand)`,
        );
    for (const [name, k, r] of kugeln)
      if (laenge(minus(p, k.pos)) < r + ausloeseabstand)
        throw new Kammerfehler(
          `${wo} zu nah an ${name} (Auslöseabstand ${ausloeseabstand} zuzüglich Körper)`,
        );
    spiegel.forEach((s, j) => {
      if (laenge(minus(p, s.pos)) < SPIEGEL_KOERPER + ausloeseabstand)
        throw new Kammerfehler(
          `${wo} zu nah an spiegel[${j}] (Auslöseabstand ${ausloeseabstand} zuzüglich Körper)`,
        );
    });
  };
  const koerper = (p: V3, radius: number, wo: string) => {
    for (const [bereich, q] of sperrbereiche)
      if (zu(p, q) < radius) throw new Kammerfehler(`${wo} berührt ${bereich}`);
    for (const [name, k, r] of kugeln)
      if (laenge(minus(p, k.pos)) < radius + r)
        throw new Kammerfehler(`${wo} berührt ${name}`);
    spiegel.forEach((s, j) => {
      if (laenge(minus(p, s.pos)) < radius + SPIEGEL_RADIUS)
        throw new Kammerfehler(`${wo} berührt spiegel[${j}]`);
    });
  };
  steine.forEach((p, i) => {
    const wo = `steine[${i}]`;
    hindernisse.forEach((q, j) => {
      if (zu(p, q) < STEIN_RADIUS)
        throw new Kammerfehler(`${wo} steckt in hindernisse[${j}]`);
    });
    koerper(p, STEIN_RADIUS, wo);
    steine.forEach((andere, k) => {
      if (k > i && laenge(minus(p, andere)) < 2 * STEIN_RADIUS)
        throw new Kammerfehler(`${wo} berührt steine[${k}]`);
    });
    sockel.forEach((s, j) => {
      if (laenge(minus(p, s.pos)) < STEIN_SOCKELABSTAND)
        throw new Kammerfehler(
          `${wo} zu nah an sockel[${j}] (mindestens ${STEIN_SOCKELABSTAND})`,
        );
    });
    if (laenge(minus(start, p)) <= PERLE_RADIUS + STEIN_RADIUS + BERUEHRUNG)
      throw new Kammerfehler(`start liegt in Reichweite von ${wo}`);
    umgebung(
      p,
      PERLE_RADIUS + STEIN_RADIUS + BERUEHRUNG,
      WANDDICKE_STEIN,
      AUSLOESEABSTAND_STEIN,
      wo,
    );
  });
  sockel.forEach((s, j) => {
    const wo = `sockel[${j}]`;
    koerper(s.pos, SOCKEL_RADIUS, wo);
    sockel.forEach((andere, k) => {
      if (k > j && laenge(minus(s.pos, andere.pos)) < 2 * SOCKEL_RADIUS)
        throw new Kammerfehler(`${wo} berührt sockel[${k}]`);
      if (
        k > j &&
        laenge(minus(s.pos, andere.pos)) < SOCKEL_RADIUS + AUSLOESEABSTAND_SOCKEL
      )
        throw new Kammerfehler(
          `${wo} zu nah an sockel[${k}] (Auslöseabstand ${AUSLOESEABSTAND_SOCKEL} zuzüglich Körper)`,
        );
    });
    umgebung(
      s.pos,
      PERLE_RADIUS + SOCKEL_RADIUS + BERUEHRUNG,
      WANDDICKE_SOCKEL,
      AUSLOESEABSTAND_SOCKEL,
      wo,
    );
    if (laenge(minus(start, s.pos)) <= PERLE_RADIUS + SOCKEL_RADIUS + BERUEHRUNG)
      throw new Kammerfehler(`start liegt in ${wo}`);
  });
}

function quader(wert: unknown, wo: string): Quader {
  const [x0, y0, z0, x1, y1, z1] = zahlen(wert, 6, wo) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (!(x0 < x1 && y0 < y1 && z0 < z1)) {
    throw new Kammerfehler(
      `${wo}: jede Mindestkoordinate muss kleiner als die Höchstkoordinate sein`,
    );
  }
  return { min: v3(x0, y0, z0), max: v3(x1, y1, z1) };
}

/**
 * Mindestabstand eines Wechselschalters zu jedem seiner Tore (Befund H1,
 * Phase 8): Die Perle gilt bis 0,55 Abstand als im Tor (`perleImTor` in
 * spiel.ts) und berührt einen Schalter bis 0,45 + 0,5 + 0,06 = 1,01 Abstand.
 * Ab 1,56 kann sie ihn also nicht aus dem Tor heraus auslösen; aufgerundet.
 */
export const WECHSEL_TORABSTAND = 1.6;

/**
 * Dicke des Trägers hinter einem Platz, gemessen von der Fläche entgegen der
 * Normalen durch aneinanderliegende Hindernisse; unendlich, wenn dahinter
 * die Raumwand liegt, null ohne Träger (frei schwebend).
 */
function traegerdicke(
  p: MuschelPlatz,
  hindernisse: readonly Quader[],
  raum: Quader,
): number {
  const d = v3(-p.normale.x, -p.normale.y, -p.normale.z);
  const achsen = ["x", "y", "z"] as const;
  let x = v3(
    p.pos.x + d.x * (EINSATZ + 0.001),
    p.pos.y + d.y * (EINSATZ + 0.001),
    p.pos.z + d.z * (EINSATZ + 0.001),
  );
  // Die Messung beginnt 0,001 hinter der Fläche; dieser Abstand zählt mit.
  let dicke = 0.001;
  for (let schritt = 0; schritt < 20; schritt++) {
    if (achsen.some((a) => x[a] < raum.min[a] || x[a] > raum.max[a])) return Infinity;
    const q = hindernisse.find((h) =>
      achsen.every((a) => x[a] >= h.min[a] && x[a] <= h.max[a]),
    );
    if (!q) return schritt === 0 ? 0 : dicke;
    // Austritt aus dem Quader entlang d.
    let t = Infinity;
    for (const a of achsen) {
      if (d[a] > 1e-9) t = Math.min(t, (q.max[a] - x[a]) / d[a]);
      if (d[a] < -1e-9) t = Math.min(t, (q.min[a] - x[a]) / d[a]);
    }
    dicke += t + 0.001;
    x = v3(x.x + d.x * (t + 0.001), x.y + d.y * (t + 0.001), x.z + d.z * (t + 0.001));
  }
  return dicke;
}

/**
 * Träger hinter Muscheln und Schaltern (Befunde M1, M2, N12, Phase 8): Ist
 * er zu dünn, erreicht die Perle den Körper von der Rückseite. Eine Muschel
 * berührt sie bis 1,26 vom Mittelpunkt, einen Schalter bis 1,01, eine Glocke
 * bis 1,6; der Mittelpunkt liegt 0,3 vor der Fläche, die Perle hat Radius 0,5.
 * Mindestdicken mit Rand: Schalter und Muschel 0,5, Glocke 0,8, Wandmuschel
 * 1,0 nach der Gestaltungsregel der Kammergestaltung.
 */
function pruefeTraeger(
  kugeln: readonly [string, MuschelPlatz, number][],
  hindernisse: readonly Quader[],
  raum: Quader,
): void {
  for (const [name, k, radius] of kugeln) {
    // Der Körper steckt in keinem Hindernis außer seinem Träger hinter der
    // Fläche (F06-S06/AK5, Befund M2, Phase 8). Glocken prüft pruefeGlocken.
    if (!k.glocke) {
      const flaeche = v3(
        k.pos.x - k.normale.x * EINSATZ,
        k.pos.y - k.normale.y * EINSATZ,
        k.pos.z - k.normale.z * EINSATZ,
      );
      hindernisse.forEach((q, j) => {
        const n = naechsterPunkt(q, k.pos);
        if (laenge(minus(k.pos, n)) >= radius) return;
        const vor = minus(n, flaeche);
        const davor =
          vor.x * k.normale.x + vor.y * k.normale.y + vor.z * k.normale.z > 1e-6;
        if (davor) throw new Kammerfehler(`${name} steckt in hindernisse[${j}]`);
      });
    }
    const dicke = traegerdicke(k, hindernisse, raum);
    if (dicke === 0 || dicke === Infinity) continue;
    const wand = k.normale.y === 0;
    const mindest = k.glocke ? 0.8 : name.startsWith("muscheln") && wand ? 1 : 0.5;
    if (dicke < mindest - 1e-9)
      throw new Kammerfehler(
        `${name}: Träger nur ${dicke.toFixed(2)} dick, mindestens ${mindest} (sonst von der Rückseite berührbar)`,
      );
  }
}

/**
 * Umgebung der Glasglocken (F06-S07/AK5, Lernlog L013). Die Glocke ist eine
 * Kugel vom Radius GLOCKE_RADIUS um den Muschelmittelpunkt; sichtbar ist der
 * Teil über der Fläche. Sie
 * - ragt in kein Hindernis außer denen unter der Fläche, auf der sie steht,
 *   und nicht aus dem Raum (sonst stieße sie anderswo durch eine Wand),
 * - umschließt keine andere Muschel und keinen Schalter,
 * - steht mit Abstand einer ganzen Perle zu jeder Strömung, Röhre und jedem
 *   Wirbel (Befund N1, Phase 8), auch die Perle am Glas liegt im ruhigen
 *   Wasser: Sonst könnte die Perle
 *   sich nicht sanft nähern, und das Wasser würde sie gegen das Glas drücken.
 */
function pruefeGlocken(
  muscheln: readonly MuschelPlatz[],
  kugeln: readonly [string, MuschelPlatz, number][],
  hindernisse: readonly Quader[],
  stroemungen: readonly Stroemung[],
  wirbelListe: readonly Wirbel[],
  raum: Quader,
): void {
  const abstandZu = (p: V3, q: Quader) => laenge(minus(p, naechsterPunkt(q, p)));
  muscheln.forEach((m, i) => {
    if (!m.glocke) return;
    const wo = `muscheln[${i}].glocke`;
    const flaeche = m.pos.y - EINSATZ;
    const g = GLOCKE_RADIUS;
    const p = m.pos;
    if (
      p.x - g < raum.min.x ||
      p.x + g > raum.max.x ||
      p.z - g < raum.min.z ||
      p.z + g > raum.max.z ||
      p.y + g > raum.max.y
    )
      throw new Kammerfehler(`${wo} ragt aus dem Raum`);
    hindernisse.forEach((q, j) => {
      if (q.max.y <= flaeche + 1e-9) return;
      if (abstandZu(p, q) < g) throw new Kammerfehler(`${wo} ragt in hindernisse[${j}]`);
    });
    for (const [name, k, radius] of kugeln)
      if (k !== m && laenge(minus(k.pos, p)) < g + radius)
        throw new Kammerfehler(`${wo} umschließt oder berührt ${name}`);
    stroemungen.forEach((s, j) => {
      if (abstandZu(p, s.bereich) < g + 2 * PERLE_RADIUS)
        throw new Kammerfehler(`${wo} steht in stroemungen[${j}] oder einer Röhre`);
    });
    wirbelListe.forEach((w, j) => {
      if (abstandZu(p, wirbelhuelle(w, raum)) < g + 2 * PERLE_RADIUS)
        throw new Kammerfehler(`${wo} steht in wirbel[${j}]`);
    });
  });
}

/** Größte Kantenlänge einer Dunkelzone (F06-S08/AK3): klein genug zum Absuchen. */
export const DUNKELZONE_HOECHSTMASS = 10;

/** Erstes Kapitel mit Dunkelzonen ([[Elementkatalog]], K7; Risiko R2). */
export const DUNKELZONE_AB_KAPITEL = 4;

/**
 * Dunkelzone (F06-S08/AK3, AK4): ein Quader im Raum, jede Kante höchstens
 * DUNKELZONE_HOECHSTMASS, erst ab Kapitel 4. Der Start liegt nicht darin,
 * damit niemand die Kammer im Dunkeln beginnt. Höchstens eine je Kammer
 * ergibt sich aus dem Format: ein Quader, keine Liste.
 */
function dunkelzoneAus(wert: unknown, raum: Quader, start: V3, kapitel: number): Quader {
  if (kapitel < DUNKELZONE_AB_KAPITEL)
    throw new Kammerfehler(`dunkelzone erst ab Kapitel ${DUNKELZONE_AB_KAPITEL}`);
  if (Array.isArray(wert) && wert.length > 0 && Array.isArray(wert[0]))
    throw new Kammerfehler("dunkelzone: höchstens eine je Kammer, ein Quader");
  const q = quader(wert, "dunkelzone");
  for (const a of ["x", "y", "z"] as const) {
    if (q.min[a] < raum.min[a] || q.max[a] > raum.max[a])
      throw new Kammerfehler("dunkelzone muss im Raum liegen");
    if (q.max[a] - q.min[a] > DUNKELZONE_HOECHSTMASS)
      throw new Kammerfehler(
        `dunkelzone: jede Kante höchstens ${DUNKELZONE_HOECHSTMASS} Einheiten`,
      );
  }
  if (laenge(minus(start, naechsterPunkt(q, start))) < PERLE_RADIUS + 1)
    throw new Kammerfehler("dunkelzone: der Start liegt darin oder zu nah daran");
  return q;
}

function muschel(wert: unknown, wo: string): MuschelPlatz {
  if (!wert || typeof wert !== "object")
    throw new Kammerfehler(`${wo} muss ein Objekt sein`);
  const m = wert as Roh;
  if ("glocke" in m) {
    if (typeof m.glocke !== "boolean")
      throw new Kammerfehler(`${wo}.glocke muss true oder false sein`);
    if (m.glocke && !("auf" in m))
      throw new Kammerfehler(
        `${wo}: eine Glocke steht nur über einer Muschel „auf“ einer Fläche`,
      );
  }
  if ("auf" in m) {
    const p = punkt(m.auf, `${wo}.auf`);
    return {
      pos: v3(p.x, p.y + EINSATZ, p.z),
      normale: v3(0, 1, 0),
      ...(m.glocke === true ? { glocke: true } : {}),
    };
  }
  if ("unter" in m) {
    const p = punkt(m.unter, `${wo}.unter`);
    return { pos: v3(p.x, p.y - EINSATZ, p.z), normale: v3(0, -1, 0) };
  }
  if ("wand" in m) {
    const p = punkt(m.wand, `${wo}.wand`);
    const n = punkt(m.richtung, `${wo}.richtung`);
    if (Math.abs(laenge(n) - 1) > 1e-6 || n.y !== 0) {
      throw new Kammerfehler(`${wo}.richtung muss waagrecht und von Länge 1 sein`);
    }
    return { pos: v3(p.x + n.x * EINSATZ, p.y, p.z + n.z * EINSATZ), normale: n };
  }
  throw new Kammerfehler(`${wo} braucht „auf“, „unter“ oder „wand“`);
}

function stroemung(wert: unknown, wo: string): Stroemung {
  if (!wert || typeof wert !== "object")
    throw new Kammerfehler(`${wo} muss ein Objekt sein`);
  const s = wert as Roh;
  const bereich = quader(s.bereich, `${wo}.bereich`);
  const richtung = punkt(s.richtung, `${wo}.richtung`);
  if (laenge(richtung) === 0)
    throw new Kammerfehler(`${wo}.richtung darf nicht null sein`);
  if (typeof s.staerke !== "number" || !(s.staerke > 0) || !Number.isFinite(s.staerke)) {
    throw new Kammerfehler(`${wo}.staerke muss eine positive Zahl sein`);
  }
  return { bereich, richtung, staerke: s.staerke };
}

/** Freier Raum vor jeder Öffnung einer Röhre, damit die Perle hinein- und herauskommt. */
const VOR_DER_OEFFNUNG = 1;

function roehre(wert: unknown, wo: string, raum: Quader): Roehre {
  if (!wert || typeof wert !== "object")
    throw new Kammerfehler(`${wo} muss ein Objekt sein`);
  const r = wert as Roh;
  const von = punkt(r.von, `${wo}.von`);
  const nach = punkt(r.nach, `${wo}.nach`);
  const achse = roehrenachse(von, nach);
  if (achse === null) {
    throw new Kammerfehler(
      `${wo}: „von“ und „nach“ müssen sich in genau einer Koordinate unterscheiden (achsparallel)`,
    );
  }
  const weite = r.weite === undefined ? ROEHRE_STANDARDWEITE : r.weite;
  if (
    typeof weite !== "number" ||
    !Number.isFinite(weite) ||
    weite < ROEHRE_MINDESTWEITE
  ) {
    throw new Kammerfehler(`${wo}.weite muss eine Zahl ab ${ROEHRE_MINDESTWEITE} sein`);
  }
  const ro = baueRoehre(von, nach, weite);
  const a = ro.aussen;
  for (const k of ["x", "y", "z"] as const) {
    const vor = k === achse ? VOR_DER_OEFFNUNG : 0;
    if (a.min[k] - vor < raum.min[k] || a.max[k] + vor > raum.max[k]) {
      throw new Kammerfehler(
        `${wo} ragt aus dem raum oder lässt vor einer Öffnung keine Einheit frei`,
      );
    }
  }
  return ro;
}

/**
 * Höchste Stärke eines Wirbels in der Kammerdatei (F06-S05/AK3), abhängig
 * von der Achse: bei waagrechter Achse geringer (Befund N1, Phase 7).
 */
export function hoechsteWirbelstaerke(achse: "x" | "y" | "z" = "y"): number {
  return WIRBEL_HOECHSTANTEIL * tastaturbezug(standardwerte(), achse);
}

function wirbel(wert: unknown, wo: string): Wirbel {
  if (!wert || typeof wert !== "object")
    throw new Kammerfehler(`${wo} muss ein Objekt sein`);
  const r = wert as Roh;
  const mitte = punkt(r.mitte, `${wo}.mitte`);
  const a = punkt(r.achse, `${wo}.achse`);
  const gesetzt = (["x", "y", "z"] as const).filter((k) => a[k] !== 0);
  if (gesetzt.length !== 1) {
    throw new Kammerfehler(`${wo}.achse muss achsparallel sein, etwa [0, 1, 0]`);
  }
  const achse = gesetzt[0]!;
  const positiv = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x > 0;
  if (!positiv(r.radius))
    throw new Kammerfehler(`${wo}.radius muss eine positive Zahl sein`);
  const hoechst = hoechsteWirbelstaerke(achse);
  if (!positiv(r.staerke) || (r.staerke as number) > hoechst) {
    throw new Kammerfehler(
      `${wo}.staerke muss eine positive Zahl bis ${hoechst.toFixed(1)} sein (sonst nicht mit jedem Eingabegerät zu durchqueren)`,
    );
  }
  if (r.laenge !== undefined && !positiv(r.laenge)) {
    throw new Kammerfehler(`${wo}.laenge muss eine positive Zahl sein`);
  }
  const staerke = r.staerke as number;
  return {
    mitte,
    achse,
    drehsinn: a[achse] > 0 ? 1 : -1,
    radius: r.radius as number,
    staerke,
    anteil: staerke / tastaturbezug(standardwerte(), achse),
    ...(r.laenge !== undefined ? { laenge: r.laenge as number } : {}),
  };
}

/** Raum von einer Einheit vor beiden Öffnungen einer Röhre, im Querschnitt des Kanals. */
function oeffnungsvorraeume(ro: Roehre): [string, Quader][] {
  const a = ro.achse;
  const vor = (von: number, bis: number): Quader => {
    const min = { ...ro.innen.min };
    const max = { ...ro.innen.max };
    min[a] = von;
    max[a] = bis;
    return { min, max };
  };
  const lo = ro.innen.min[a];
  const hi = ro.innen.max[a];
  const vonUnten = ro.von[a] < ro.nach[a];
  return [
    ["von", vonUnten ? vor(lo - VOR_DER_OEFFNUNG, lo) : vor(hi, hi + VOR_DER_OEFFNUNG)],
    ["nach", vonUnten ? vor(hi, hi + VOR_DER_OEFFNUNG) : vor(lo - VOR_DER_OEFFNUNG, lo)],
  ];
}

/** Berühren sich zwei Quader (mit Fläche, nicht nur an einer Kante)? */
function ueberlappen(a: Quader, b: Quader): boolean {
  return (["x", "y", "z"] as const).every(
    (k) => a.min[k] < b.max[k] && b.min[k] < a.max[k],
  );
}

function tor(wert: unknown, wo: string): Tor {
  if (!wert || typeof wert !== "object")
    throw new Kammerfehler(`${wo} muss ein Objekt sein`);
  return { bereich: quader((wert as Roh).bereich, `${wo}.bereich`) };
}

function schalter(wert: unknown, wo: string, torzahl: number): SchalterPlatz {
  // Glocken gibt es nur über Muscheln (Befund N2, Phase 8).
  if (wert && typeof wert === "object" && "glocke" in wert)
    throw new Kammerfehler(`${wo}: „glocke“ gibt es nur bei Muscheln`);
  const platz = muschel(wert, wo);
  const w = (wert as Roh).wechselt;
  if (w !== undefined) {
    // Wechselschalter (F06-S06/AK5): eine nicht leere Liste verschiedener Tore.
    if ((wert as Roh).tor !== undefined)
      throw new Kammerfehler(`${wo}: entweder „tor“ oder „wechselt“, nicht beides`);
    const gueltig = (t: unknown) =>
      typeof t === "number" && Number.isInteger(t) && t >= 0 && t < torzahl;
    if (
      !Array.isArray(w) ||
      w.length === 0 ||
      !w.every(gueltig) ||
      new Set(w).size !== w.length
    ) {
      throw new Kammerfehler(
        `${wo}.wechselt muss eine Liste verschiedener Torindizes von 0 bis ${torzahl - 1} sein`,
      );
    }
    return { ...platz, tor: w[0] as number, wechselt: w as number[] };
  }
  const t = (wert as Roh).tor;
  if (typeof t !== "number" || !Number.isInteger(t) || t < 0 || t >= torzahl) {
    throw new Kammerfehler(`${wo}.tor muss ein Torindex von 0 bis ${torzahl - 1} sein`);
  }
  return { ...platz, tor: t };
}

/** Kennung aus dem Dateinamen: ohne Ordner, Reihenfolgenummer und Endung. */
export function kennungAus(datei: string): string {
  return (
    datei
      .replace(/^.*\//, "")
      .replace(/\.json$/, "")
      // Höchstens zwei Nummern (Kapitel, Kammer); weitere Ziffern gehören zum
      // Namen, etwa `1-05-2-wege` ergibt `2-wege` (Befund N5, Phase 6).
      .replace(/^(\d+[-_]){0,2}/, "")
  );
}

/**
 * Kapitel aus dem Dateinamen `kapitel-kammer-name.json` (F04-S04). Dateien
 * mit nur einer Nummer (`01-name.json`) gehören zu Kapitel 1.
 */
export function kapitelAus(datei: string): number {
  const m = /^(\d+)[-_]\d+[-_]/.exec(datei.replace(/^.*\//, ""));
  return m ? Number(m[1]) : 1;
}

export interface Kapitel {
  nr: number;
  name: string;
  /**
   * Kapitel im Aufbau (T113): Es hat noch nicht alle sechs Kammern, der
   * Zielkorridor prüft deshalb keine Anstiege darin. Nur für Entwickler.
   */
  aufbau?: boolean;
}

/** Dateiname einer Kammer: `kapitel-kammer-name.json` (F04-S04). */
const KAMMERDATEI = /^(\d+)-(\d+)-[a-z0-9äöüß-]+\.json$/;

/**
 * Prüft die Namen der Kammerdateien und ordnet sie nach Kapitel und
 * Kammernummer als Zahlen (Befund M5, Phase 6): `1-9-…` vor `1-10-…`,
 * Kapitel 2 vor Kapitel 10.
 */
export function ordneKammerdateien(pfade: readonly string[]): string[] {
  const teile = pfade.map((p) => {
    const name = p.replace(/^.*\//, "");
    const m = KAMMERDATEI.exec(name);
    if (!m) {
      throw new Kammerfehler(
        `kammern/${name}: Dateiname muss „kapitel-kammer-name.json“ lauten, etwa „1-03-tor.json“`,
      );
    }
    return { p, kapitel: Number(m[1]), nr: Number(m[2]) };
  });
  return teile.sort((a, b) => a.kapitel - b.kapitel || a.nr - b.nr).map((t) => t.p);
}

/** Prüft die Kapitelliste `kammern/kapitel.json` gegen die Kammern. */
export function leseKapitel(roh: unknown, kammern: readonly Kammer[]): Kapitel[] {
  const wo = "kammern/kapitel.json";
  if (!Array.isArray(roh)) throw new Kammerfehler(`${wo}: muss eine Liste sein`);
  const kapitel = roh.map((e, i) => {
    const k = e as Roh;
    if (typeof k?.nr !== "number" || !Number.isInteger(k.nr) || k.nr < 1)
      throw new Kammerfehler(`${wo}: [${i}].nr muss eine ganze Zahl ab 1 sein`);
    if (typeof k.name !== "string" || k.name.trim() === "")
      throw new Kammerfehler(`${wo}: [${i}].name fehlt`);
    if (k.aufbau !== undefined && typeof k.aufbau !== "boolean")
      throw new Kammerfehler(`${wo}: [${i}].aufbau muss true oder false sein`);
    return { nr: k.nr, name: k.name, ...(k.aufbau ? { aufbau: true } : {}) };
  });
  const nummern = kapitel.map((k) => k.nr);
  if (new Set(nummern).size !== nummern.length)
    throw new Kammerfehler(`${wo}: Kapitelnummer doppelt`);
  for (const k of kammern) {
    if (!nummern.includes(k.kapitel ?? 1))
      throw new Kammerfehler(`${wo}: Kapitel ${k.kapitel} der Kammer „${k.name}“ fehlt`);
  }
  return kapitel.sort((a, b) => a.nr - b.nr);
}

/** Prüft eine Kammerdatei und wandelt sie in eine Kammer um. */
export function leseKammer(roh: unknown, datei: string): Kammer {
  try {
    if (!roh || typeof roh !== "object")
      throw new Kammerfehler("Inhalt muss ein Objekt sein");
    const r = roh as Roh;
    if (typeof r.name !== "string" || r.name.trim() === "") {
      throw new Kammerfehler("name fehlt");
    }
    const raum = quader(r.raum, "raum");
    const start = punkt(r.start, "start");
    const hindernisse = (Array.isArray(r.hindernisse) ? r.hindernisse : []).map((q, i) =>
      quader(q, `hindernisse[${i}]`),
    );
    if (!Array.isArray(r.muscheln)) throw new Kammerfehler("muscheln fehlt");
    const muscheln = r.muscheln.map((m, i) => muschel(m, `muscheln[${i}]`));
    if (muscheln.length % 2 !== 0) {
      throw new Kammerfehler(
        `muscheln: Anzahl ${muscheln.length} ist ungerade, Muscheln bilden Paare`,
      );
    }
    // Jedes Paar braucht ein eigenes Zeichen; sonst sähen zwei Paare gleich
    // aus und ein scheinbar richtiges Paar wäre ein Fehlgriff (Befund N2, Phase 4).
    if (muscheln.length / 2 > ANZAHL_ZEICHEN) {
      throw new Kammerfehler(
        `muscheln: ${muscheln.length / 2} Paare, höchstens ${ANZAHL_ZEICHEN} (Zahl der Zeichen)`,
      );
    }
    if (muscheln.length > 0)
      pruefeZeichen(Array.from({ length: muscheln.length }, (_, i) => Math.floor(i / 2)));
    const innen = (p: V3) =>
      p.x > raum.min.x &&
      p.x < raum.max.x &&
      p.y > raum.min.y &&
      p.y < raum.max.y &&
      p.z > raum.min.z &&
      p.z < raum.max.z;
    if (!innen(start)) throw new Kammerfehler("start liegt nicht im raum");
    // Die Perle muss am Start ganz in den Raum passen (Befund H1, Phase 6).
    const abstandZurWand = Math.min(
      start.x - raum.min.x,
      raum.max.x - start.x,
      start.y - raum.min.y,
      raum.max.y - start.y,
      start.z - raum.min.z,
      raum.max.z - start.z,
    );
    if (abstandZurWand < PERLE_RADIUS)
      throw new Kammerfehler("start liegt zu nah an der Wand (mindestens 0,5)");
    const stroemungen = (Array.isArray(r.stroemungen) ? r.stroemungen : []).map((s, i) =>
      stroemung(s, `stroemungen[${i}]`),
    );
    const roehren = (Array.isArray(r.roehren) ? r.roehren : []).map((x, i) =>
      roehre(x, `roehren[${i}]`, raum),
    );
    const freieStroemungen = [...stroemungen];
    // Wände und Strömungen der Röhren wirken wie alle anderen (F06-S04/AK4).
    for (const ro of roehren) {
      hindernisse.push(...ro.waende);
      stroemungen.push(ro.stroemung);
    }
    const wirbelListe = (Array.isArray(r.wirbel) ? r.wirbel : []).map((x, i) =>
      wirbel(x, `wirbel[${i}]`),
    );
    // Ein Wirbel berührt keine Strömung (T103, Befund N1 der Prüfung Phase 7):
    // Mit einer Röhre oder starken Strömung könnte er einen Einbahnweg
    // schwächen, mit einer schwachen zusammen die Grenze „überall gegen das
    // Wasser voran“ überschreiten. Die Lösbarkeitsprüfung rechnet Wirbel nicht mit.
    wirbelListe.forEach((wb, i) => {
      const huelle = wirbelhuelle(wb, raum);
      stroemungen.forEach((s, j) => {
        if (ueberlappen(huelle, s.bereich)) {
          const was = roehren.some((ro) => ro.stroemung === s)
            ? "eine Röhre"
            : `stroemungen[${j}]`;
          throw new Kammerfehler(`wirbel[${i}] berührt ${was}`);
        }
      });
      wirbelListe.forEach((andere, k) => {
        if (k > i && ueberlappen(huelle, wirbelhuelle(andere, raum)))
          throw new Kammerfehler(`wirbel[${i}] berührt wirbel[${k}]`);
      });
    });
    // Röhren (Befund M1 der Prüfung Phase 7): Eine freie Strömung in der
    // Röhre wirkt mit fester Stärke und könnte sie bei manchen Reglern
    // überwindbar machen; Röhren kreuzen sich nicht.
    roehren.forEach((ro, i) => {
      freieStroemungen.forEach((s, j) => {
        if (ueberlappen(ro.stroemung.bereich, s.bereich))
          throw new Kammerfehler(`roehren[${i}] wird von stroemungen[${j}] überlagert`);
      });
      roehren.forEach((andere, k) => {
        if (k > i && ueberlappen(ro.stroemung.bereich, andere.stroemung.bereich))
          throw new Kammerfehler(`roehren[${i}] berührt roehren[${k}]`);
      });
    });
    const tore = (Array.isArray(r.tore) ? r.tore : []).map((q, i) =>
      tor(q, `tore[${i}]`),
    );
    if (tore.length > HOECHSTE_TORZAHL) {
      throw new Kammerfehler(`tore: höchstens ${HOECHSTE_TORZAHL} Tore je Kammer`);
    }
    // Vor jeder Öffnung einer Röhre bleibt eine Einheit im Querschnitt des
    // Kanals frei, auch von Hindernissen und Toren (Befund M1, Phase 7).
    roehren.forEach((ro, i) => {
      const eigene = new Set(ro.waende);
      const fremde = [
        ...hindernisse.filter((q) => !eigene.has(q)),
        ...tore.map((t) => t.bereich),
      ];
      for (const [name, vorraum] of oeffnungsvorraeume(ro)) {
        if (fremde.some((q) => ueberlappen(q, vorraum)))
          throw new Kammerfehler(
            `roehren[${i}]: vor der Öffnung „${name}“ steht ein Hindernis oder Tor`,
          );
      }
    });
    const schalterListe = (Array.isArray(r.schalter) ? r.schalter : []).map((s, i) =>
      schalter(s, `schalter[${i}]`, tore.length),
    );
    const licht = lichtAus(r, raum, tore.length);
    const steinwerk = steineAus(r, raum, tore.length);
    const lichtSockel = steinwerk.sockel.some((s) => s.richtung);
    if (
      (licht.spiegel.length > 0 || licht.augen.length > 0) &&
      licht.lichter.length === 0 &&
      !lichtSockel
    )
      throw new Kammerfehler(
        "spiegel und augen brauchen mindestens ein licht (oder einen Lichtsockel)",
      );
    tore.forEach((_, i) => {
      if (
        !schalterListe.some((s) => toreVon(s).includes(i)) &&
        !licht.augen.some((a) => a.tor === i) &&
        !steinwerk.sockel.some((s) => s.tor === i)
      )
        throw new Kammerfehler(
          `tore[${i}] hat keinen Schalter und kein Lichtauge oder Sockel`,
        );
    });
    // Wechselschalter nicht zusammen mit Einbahnwegen (T120, F06-S06/AK4): Die
    // Zustandssuche erkennt Aussperren durch Schalterfolgen, aber keine Fallen
    // hinter Röhren oder unüberwindbaren Strömungen. Erst ein Rätsel, das
    // beides braucht, rechtfertigt die aufwendigere gemeinsame Prüfung.
    if (schalterListe.some((s) => s.wechselt)) {
      const grenze = unueberwindbarAb(standardwerte());
      if (roehren.length > 0)
        throw new Kammerfehler(
          "schalter: Wechselschalter und Röhren nicht in einer Kammer",
        );
      const j = freieStroemungen.findIndex((s) => s.staerke >= grenze);
      if (j >= 0)
        throw new Kammerfehler(
          `schalter: Wechselschalter nicht mit unüberwindbarer stroemungen[${j}]`,
        );
    }
    // Lichtstrahl (T135, F06-S09/AK4): dieselbe Zustandssuche, also ebenfalls
    // keine Einbahnwege; und kein Tor mit Lichtauge und Wechselschalter
    // zugleich, damit Augen Tore nur öffnen und die Perle als Unterbrecher nie
    // gebraucht wird.
    if (licht.spiegel.length > 0 || licht.augen.length > 0) {
      const grenze = unueberwindbarAb(standardwerte());
      if (roehren.length > 0 || freieStroemungen.some((s) => s.staerke >= grenze))
        throw new Kammerfehler(
          "spiegel, augen: Spiegelmuscheln oder Lichtaugen nicht mit Röhren oder unüberwindbaren Strömungen",
        );
      licht.augen.forEach((a, i) => {
        if (schalterListe.some((s) => s.wechselt?.includes(a.tor)))
          throw new Kammerfehler(
            `augen[${i}]: Lichtauge und Wechselschalter nicht am selben Tor`,
          );
      });
    }
    // Leuchtsteine (T137, F06-S10/AK4): ebenfalls Zustandssuche, also keine
    // Einbahnwege.
    if (steinwerk.steine.length > 0) {
      const grenze = unueberwindbarAb(standardwerte());
      if (roehren.length > 0 || freieStroemungen.some((s) => s.staerke >= grenze))
        throw new Kammerfehler(
          "steine: Leuchtsteine nicht mit Röhren oder unüberwindbaren Strömungen",
        );
    }
    // Umgebung (F06-S06/AK5, Lernlog L013): Muscheln und Schalter berühren
    // weder Tore noch Röhren. Ein Schalter im Tor würde beim Schließen
    // eingeschlossen, eine Muschel in einer Röhre wäre im Strom unberührbar.
    const sperrbereiche: [string, Quader][] = [
      ...tore.map((t, i): [string, Quader] => [`tore[${i}]`, t.bereich]),
      ...roehren.map((ro, i): [string, Quader] => [`roehren[${i}]`, ro.aussen]),
    ];
    const kugeln: [string, MuschelPlatz, number][] = [
      ...muscheln.map((m, i): [string, MuschelPlatz, number] => [
        `muscheln[${i}]`,
        m,
        m.glocke ? GLOCKE_RADIUS : MUSCHEL_RADIUS,
      ]),
      ...schalterListe.map((s, i): [string, MuschelPlatz, number] => [
        `schalter[${i}]`,
        s,
        SCHALTER_RADIUS,
      ]),
    ];
    for (const [name, k, radius] of kugeln)
      for (const [bereich, q] of sperrbereiche)
        if (laenge(minus(k.pos, naechsterPunkt(q, k.pos))) < radius)
          throw new Kammerfehler(`${name} berührt ${bereich}`);
    pruefeTraeger(kugeln, hindernisse, raum);
    // Ein Wechselschalter steht so weit von seinen Toren entfernt, dass die
    // Perle ihn nicht aus einem Tor heraus berühren kann (Befund H1, Phase 8):
    // Sonst schlösse sich das Tor erst nach dem Verlassen, auch zur anderen
    // Seite, und die Lösbarkeitsprüfung kennte diesen Zustand nicht.
    schalterListe.forEach((s, i) => {
      for (const t of s.wechselt ?? []) {
        const q = tore[t]!.bereich;
        if (laenge(minus(s.pos, naechsterPunkt(q, s.pos))) < WECHSEL_TORABSTAND)
          throw new Kammerfehler(
            `schalter[${i}]: Wechselschalter zu nah an tore[${t}] (mindestens ${WECHSEL_TORABSTAND})`,
          );
      }
    });
    pruefeGlocken(muscheln, kugeln, hindernisse, stroemungen, wirbelListe, raum);
    // Muscheln und Schalter berühren einander nicht, und der Start liegt in
    // keinem von ihnen (Umgebungsmatrix im Elementkatalog, T128).
    kugeln.forEach(([a, ka, ra], i) => {
      kugeln.forEach(([b, kb, rb], j) => {
        if (j > i && laenge(minus(ka.pos, kb.pos)) < ra + rb)
          throw new Kammerfehler(`${a} berührt ${b}`);
      });
      if (laenge(minus(start, ka.pos)) < ra + PERLE_RADIUS)
        throw new Kammerfehler(`start liegt in ${a}`);
    });
    // Spiegelmuscheln (T135): Die Scheibe berührt keine Tore, Röhren, Muscheln
    // und Schalter, keine andere Spiegelmuschel und nicht den Start. Ihr Körper
    // steckt in keinem Hindernis, sonst wäre sie sichtbar, aber nie
    // umzuklappen (T152, Befund N3 der Prüfung Phase 9).
    licht.spiegel.forEach((s, j) => {
      const wo = `spiegel[${j}]`;
      hindernisse.forEach((q, i) => {
        if (laenge(minus(s.pos, naechsterPunkt(q, s.pos))) < SPIEGEL_KOERPER)
          throw new Kammerfehler(`${wo} steckt in hindernisse[${i}]`);
      });
      for (const [bereich, q] of sperrbereiche)
        if (laenge(minus(s.pos, naechsterPunkt(q, s.pos))) < SPIEGEL_RADIUS)
          throw new Kammerfehler(`${wo} berührt ${bereich}`);
      for (const [name, k, radius] of kugeln)
        if (laenge(minus(s.pos, k.pos)) < SPIEGEL_RADIUS + radius)
          throw new Kammerfehler(`${wo} berührt ${name}`);
      licht.spiegel.forEach((t, i) => {
        if (i > j && laenge(minus(s.pos, t.pos)) < 2 * SPIEGEL_RADIUS)
          throw new Kammerfehler(`${wo} berührt spiegel[${i}]`);
      });
      if (laenge(minus(start, s.pos)) < SPIEGEL_RADIUS + PERLE_RADIUS)
        throw new Kammerfehler(`start liegt in ${wo}`);
    });
    // Leuchtqualle und Lichtauge stecken in keinem Hindernis und Tor (T152,
    // Befund N3): Der Strahl beginnt vor der Qualle, das Auge ist sichtbar.
    const feste: [string, Quader][] = [
      ...hindernisse.map((q, i): [string, Quader] => [`hindernisse[${i}]`, q]),
      ...sperrbereiche,
    ];
    licht.lichter.forEach((l, j) => {
      for (const [name, q] of feste)
        if (laenge(minus(l.pos, naechsterPunkt(q, l.pos))) < LICHT_STARTABSTAND)
          throw new Kammerfehler(`licht[${j}] steckt in ${name}`);
    });
    licht.augen.forEach((a, j) => {
      for (const [name, q] of feste)
        if (laenge(minus(a.pos, naechsterPunkt(q, a.pos))) < AUGE_RADIUS)
          throw new Kammerfehler(`augen[${j}] steckt in ${name}`);
    });
    pruefeSteine(
      steinwerk.steine,
      steinwerk.sockel,
      hindernisse,
      sperrbereiche,
      kugeln,
      licht.spiegel,
      start,
    );
    // Leuchtqualle und Lichtauge berühren keine Muschel, Glocke, keinen
    // Schalter, keine Spiegelscheibe, keinen Stein und Sockel, einander nicht
    // und nicht den Start (Befund N11 der Prüfung Phase 13, T235). Die Perle
    // fliegt durch beide hindurch, und Spiel und Prüfung nutzen dieselbe
    // Lichtwelt; es geht um das Bild: Ein Auge in einer Muschel wäre nie zu
    // treffen, eine Qualle am Start säße in der Perle. Mit dem Editor kann
    // jeder sie dorthin setzen.
    // Leuchtqualle, Lichtauge, Spiegelmuschel und Leuchtstein ragen nicht in
    // eine Wand des Raums (Befund N6 der Prüfung Phase 14, T246): Sonst
    // begänne der Strahl einer Qualle außerhalb des Raums. Ein Sockel darf
    // einsinken wie in Hindernisse.
    const schwebende: [string, V3, number][] = [
      ...licht.lichter.map((l, j): [string, V3, number] => [
        `licht[${j}]`,
        l.pos,
        LICHT_STARTABSTAND,
      ]),
      ...licht.augen.map((a, j): [string, V3, number] => [
        `augen[${j}]`,
        a.pos,
        AUGE_RADIUS,
      ]),
      ...licht.spiegel.map((s, j): [string, V3, number] => [
        `spiegel[${j}]`,
        s.pos,
        SPIEGEL_KOERPER,
      ]),
      ...steinwerk.steine.map((s, j): [string, V3, number] => [
        `steine[${j}]`,
        s,
        STEIN_RADIUS,
      ]),
    ];
    for (const [wo, p, r0] of schwebende)
      for (const a of ["x", "y", "z"] as const)
        if (p[a] - raum.min[a] < r0 || raum.max[a] - p[a] < r0)
          throw new Kammerfehler(`${wo} ragt in eine Wand des Raums`);
    const lichtkoerper: [string, V3, number][] = [
      ...licht.lichter.map((l, j): [string, V3, number] => [
        `licht[${j}]`,
        l.pos,
        LICHT_STARTABSTAND,
      ]),
      ...licht.augen.map((a, j): [string, V3, number] => [
        `augen[${j}]`,
        a.pos,
        AUGE_RADIUS,
      ]),
    ];
    lichtkoerper.forEach(([wo, p, r], i) => {
      const nah = (q: V3, rq: number) => laenge(minus(p, q)) < r + rq;
      for (const [name, k, rk] of kugeln)
        if (nah(k.pos, rk)) throw new Kammerfehler(`${wo} berührt ${name}`);
      licht.spiegel.forEach((s, j) => {
        if (nah(s.pos, SPIEGEL_RADIUS))
          throw new Kammerfehler(`${wo} berührt spiegel[${j}]`);
      });
      steinwerk.steine.forEach((s, j) => {
        if (nah(s, STEIN_RADIUS)) throw new Kammerfehler(`${wo} berührt steine[${j}]`);
      });
      steinwerk.sockel.forEach((s, j) => {
        if (nah(s.pos, SOCKEL_RADIUS))
          throw new Kammerfehler(`${wo} berührt sockel[${j}]`);
      });
      lichtkoerper.forEach(([b, q, rq], k) => {
        if (k > i && nah(q, rq)) throw new Kammerfehler(`${wo} berührt ${b}`);
      });
      // „berührt“ statt „liegt in“: Gemeint ist schon die Berührung mit der
      // Perle am Start (Befund N7 der Prüfung Phase 14, T246).
      if (nah(start, PERLE_RADIUS)) throw new Kammerfehler(`${wo} berührt den start`);
    });
    const dunkelzone =
      r.dunkelzone === undefined
        ? undefined
        : dunkelzoneAus(r.dunkelzone, raum, start, kapitelAus(datei));
    return {
      name: r.name,
      kennung: kennungAus(datei),
      kapitel: kapitelAus(datei),
      raum,
      start,
      hindernisse,
      muscheln,
      stroemungen,
      tore,
      schalter: schalterListe,
      ...(roehren.length > 0 ? { roehren } : {}),
      ...(licht.lichter.length > 0 ? { lichter: licht.lichter } : {}),
      ...(licht.spiegel.length > 0 ? { spiegel: licht.spiegel } : {}),
      ...(licht.augen.length > 0 ? { augen: licht.augen } : {}),
      ...(steinwerk.steine.length > 0 ? { steine: steinwerk.steine } : {}),
      ...(steinwerk.sockel.length > 0 ? { sockel: steinwerk.sockel } : {}),
      ...(wirbelListe.length > 0 ? { wirbel: wirbelListe } : {}),
      ...(dunkelzone ? { dunkelzone } : {}),
    };
  } catch (f) {
    if (f instanceof Kammerfehler) throw new Kammerfehler(`${datei}: ${f.message}`);
    throw f;
  }
}
