// Erreichbarkeit der Atemmuscheln (F02-S04/AK3, F02-S03/AK4).
//
// Die Perle schwebt frei in drei Dimensionen. Eine Muschel ist erreichbar,
// wenn es vom Start aus einen zusammenhängenden freien Weg für die Perle zu
// einer Position gibt, an der sie die Muschel berührt. Geprüft wird auf einem
// Raster: Eine Rasterzelle ist frei, wenn die Perle dort weder Wand noch
// Hindernis noch Muschel durchdringt. Vom Start aus werden alle verbundenen
// freien Zellen markiert (Flutung über die sechs Nachbarn).
//
// Schalter und Tore (F06-S02/AK5): Geschlossene Tore sind Hindernisse.
// Jeder erreichbare Schalter öffnet sein Tor, danach wird erneut geflutet,
// bis sich nichts mehr öffnet. Weil ein geöffnetes Tor offen bleibt, hängt
// das Ergebnis nicht von der Reihenfolge ab: Was so erreicht wird, ist mit
// einer möglichen Schalterfolge erreichbar, und nichts darüber hinaus.
//
// Annahmen der Prüfung (Lernlog L015, T143): Jede steht als ANNAHME(Kennung)
// mit der Stelle im Kammerformat, die sie erzwingt; tests/unit/annahmen.test.ts
// prüft, dass die Stelle existiert und ein Gegenbeispiel-Test die Kennung trägt.
//
// ANNAHME(WIRBEL): Wirbel sind überall überwindbar und berühren keine
// Strömung; die Prüfung rechnet sie deshalb nicht mit.
// Erzwungen: "hoechsteWirbelstaerke"
//
// ANNAHME(GLOCKE): Eine Muschel unter einer Glocke ist erreichbar, sobald die
// Glocke es ist, weil man sich ihr immer sanft nähern kann: keine Strömung,
// kein Wirbel in ihrer Nähe, ein dicker Träger.
// Erzwungen: "steht in stroemungen"
//
// ANNAHME(LICHT-PERLE): Die Perle als Unterbrecher wird zum Lösen nie
// gebraucht, weil Lichtaugen Tore nur öffnen: Ein Tor mit Lichtauge hat keinen
// Wechselschalter. Den umgekehrten Fall, dass die Perle den Strahl nie
// freigeben kann, rechnet die Suche selbst (T150, Befund H1 Phase 9): Ein
// Treffer zählt nur, wenn die Perle in ihrem Bereich neben dem Strahl stehen kann.
// Erzwungen: "Lichtauge und Wechselschalter nicht am selben Tor"
//
// ANNAHME(LICHT-EINBAHN): Kammern mit Spiegelmuscheln oder Lichtaugen
// laufen durch die Zustandssuche und haben deshalb keine Einbahnwege
// (wie bei den Wechselschaltern).
// Erzwungen: "Spiegelmuscheln oder Lichtaugen nicht mit Röhren"
//
// ANNAHME(STEIN-EINBAHN): Kammern mit Leuchtsteinen laufen durch die
// Zustandssuche und haben deshalb keine Einbahnwege (wie bei den
// Wechselschaltern).
// Erzwungen: "Leuchtsteine nicht mit Röhren"
//
// ANNAHME(STEIN-SOCKEL): Freie Steine liegen so weit von jedem Sockel, dass
// die Perle beim Einsetzen keinen Stein und beim Aufnehmen keinen Sockel in
// Reichweite hat. Sonst folgte im Spiel sofort ein weiteres Aufnehmen oder
// Einsetzen, und die Suche ließe die Perle am Berührfeld weiterfluten.
// Erzwungen: "STEIN_SOCKELABSTAND"
//
// ANNAHME(LETZTE-BAHN): Die letzte Bahn von einem gefluteten Feld zu einem
// Körper (Muschel, Glocke, Schalter, Spiegelmuschel, Sockel) kreuzt keine
// Auslösezone eines Steins oder Sockels; sonst nähme die Perle im Spiel
// unterwegs einen Stein auf oder setzte ihn ein (T152, Befund N4 Phase 9).
// Erzwungen: "AUSLOESEABSTAND_STEIN"
//
// Ohne Markierung, weil die Prüfung dort strenger ist als das Spiel und kein
// falsches „lösbar“ entstehen kann: Glocken halten den Strahl immer mit dem
// Radius der geschlossenen Glocke auf (im Spiel nach dem Heben kleiner,
// Befund N1); das Aufnehmen gilt in der ganzen Zone als erzwungen (im Spiel nur
// am Ende eines Physikschritts geprüft, eine schnelle Perle kann durchfahren).

import { standardwerte } from "../einstellungen";
import { BERUEHRUNG, naechsterPunkt, type Welt } from "../physik/kollision";
import { stroemungAn, unueberwindbarAb, type Stroemung } from "../physik/stroemung";
import { abstand, minus, laenge, v3, type V3 } from "../physik/vektor";
import { verfolgeStrahl } from "../physik/strahl";
import { lichtquellen, lichtwelt } from "./lichtwelt";
import {
  alsWelt,
  PERLE_RADIUS,
  SOCKEL_RADIUS,
  STEIN_RADIUS,
  type Kammer,
} from "./testkammer";

export interface Erreichbarkeit {
  /** Indizes der Muscheln, die auf keinem Weg erreichbar sind. */
  muscheln: number[];
  /** Indizes der Schalter, die auf keinem Weg erreichbar sind. */
  schalter: number[];
  /** Tore, die sich mit erreichbaren Schaltern öffnen lassen. */
  offeneTore: number[];
  /** Zahl der erreichbaren Zustände (Torstellungen). */
  zustaende: number;
  /**
   * Aussperren: im Fixpunkt die Zahl der erreichbaren Muscheln, die von einem
   * erreichbaren Feld aus nicht mehr erreichbar sind, etwa hinter einem
   * Einbahnweg (T097); in der vollen Zustandssuche die Zahl solcher Zustände.
   */
  aussperrungen: number;
  /** Indizes der Leuchtsteine, die sich auf keinem Weg aufnehmen lassen (F06-S10/AK4). */
  steine: number[];
  /** Indizes der Sockel, die sich auf keinem Weg belegen lassen (F06-S10/AK4). */
  sockel: number[];
}

/** Höchstzahl der Zustände je Kammer ([[Kammergestaltung]], Prüfung 6). */
export const HOECHSTE_ZUSTAENDE = 256;

/**
 * Fester Teil der Meldung beim Abbruch an der Zustandsgrenze. Die Werkstatt
 * erkennt den Abbruch daran statt an einem einzelnen Wort (Befund N2,
 * Prüfung Phase 13).
 */
export const ZUSTANDSGRENZE = "Kammer zu komplex für die Prüfung";

/** Rasterweite der groben und der feinen Prüfung (T086). */
export const RASTER_GROB = 0.5;
export const RASTER_FEIN = 0.2;

/**
 * Lösbarkeit einer Kammer. Ohne Angabe der Rasterweite wird zuerst grob
 * geprüft; scheint dabei etwas unerreichbar, folgt die feine Prüfung. Das
 * grobe Raster übersieht enge Spalte unter 1,5 Einheiten, das feine erkennt
 * Spalte ab 1,2 Einheiten in jeder Lage (Befund M4 der Prüfung Phase 5).
 */
export function erreichbarkeit(kammer: Kammer, schritt?: number): Erreichbarkeit {
  // Wechselschalter schließen Tore wieder: Fixpunkt gilt nicht, Suche über
  // Torstellung und Aufenthaltsbereich (T120, F06-S06/AK4); ebenso über die
  // Stellungen der Spiegelmuscheln, wenn ein Lichtstrahl Tore öffnet (T135,
  // F06-S09/AK4), und über die Lage der Leuchtsteine (T137, F06-S10/AK4).
  // Immer fein, wie
  // bei Einbahnwegen (Befund H2, Phase 7): Übersieht das grobe Raster einen
  // engen Zweitweg zu einem Schalter, fehlt ein Zustand und mit ihm vielleicht
  // eine Aussperrung, obwohl alle Muscheln gefunden werden.
  if (
    (kammer.schalter ?? []).some((s) => s.wechselt) ||
    (kammer.spiegel ?? []).length > 0 ||
    (kammer.augen ?? []).length > 0 ||
    (kammer.steine ?? []).length > 0
  )
    return zustandssuche(kammer, schritt ?? RASTER_FEIN);
  if (schritt !== undefined) return fixpunkt(kammer, schritt);
  // Mit Einbahnwegen immer fein (Befund H2 der Prüfung Phase 7): Das grobe
  // Raster kann alle Muscheln finden und trotzdem eine Falle hinter einem
  // engen Spalt übersehen, die Zahl der Aussperrungen wäre dann falsch.
  const grenze = unueberwindbarAb(standardwerte());
  if ((kammer.stroemungen ?? []).some((s) => s.staerke >= grenze))
    return fixpunkt(kammer, RASTER_FEIN);
  const versuche = (s: number): Erreichbarkeit | null => {
    try {
      return fixpunkt(kammer, s);
    } catch (f) {
      // Kein freier Startpunkt im groben Raster: fein weiterprüfen (Befund M4, Phase 6).
      if (s === RASTER_GROB && f instanceof Error && /Startpunkt/.test(f.message))
        return null;
      throw f;
    }
  };
  const grob = versuche(RASTER_GROB);
  if (grob && grob.muscheln.length === 0 && grob.schalter.length === 0) return grob;
  return fixpunkt(kammer, RASTER_FEIN);
}

/**
 * Fixpunkt (Befund M2 der Prüfung Phase 6): Solange Schalter Tore nur öffnen,
 * genügt es, alle erreichbaren Schalter auf einmal wirken zu lassen und erneut
 * zu fluten, bis sich nichts mehr öffnet. Das Ergebnis ist dasselbe wie das
 * der vollen Zustandssuche, braucht aber höchstens Torzahl + 1 Flutungen statt
 * bis zu 2 hoch Torzahl. Die volle Suche bleibt für Wechselschalter.
 */
function fixpunkt(kammer: Kammer, schritt: number): Erreichbarkeit {
  const anzahlMuscheln = (kammer.muscheln ?? []).length;
  const schalter = kammer.schalter ?? [];
  const offen = new Set<number>();
  let runden = 0;
  for (;;) {
    runden++;
    const welt = alsWelt(kammer, offen);
    const flutung = flute(welt, kammer.start, schritt, kammer.stroemungen ?? []);
    const erreicht = flutung.erreicht;
    let neu = false;
    schalter.forEach((s, i) => {
      if (erreicht.has(anzahlMuscheln + i) && !offen.has(s.tor)) {
        offen.add(s.tor);
        neu = true;
      }
    });
    if (!neu) {
      const fehlend = (n: number, versatz: number) =>
        Array.from({ length: n }, (_, i) => i).filter((i) => !erreicht.has(versatz + i));
      return {
        muscheln: fehlend(anzahlMuscheln, 0),
        schalter: fehlend(schalter.length, anzahlMuscheln),
        offeneTore: [...offen].sort((a, b) => a - b),
        zustaende: runden,
        aussperrungen: aussperrungen(flutung, welt, anzahlMuscheln, schritt),
        // Kammern mit Steinen laufen immer durch die Zustandssuche.
        steine: [],
        sockel: [],
      };
    }
  }
}

/** Hindernisse und Kugeln, die für die letzte Bahn zu einer Kugel in Frage kommen. */
interface NaheWelt {
  hindernisse: readonly Welt["hindernisse"][number][];
  kugeln?: readonly NonNullable<Welt["kugeln"]>[number][];
}

/**
 * Nur Hindernisse und Kugeln, die die letzte Bahn zur Kugel überhaupt
 * berühren können: Die Bahn liegt ganz in der Kugel um die Mitte mit
 * Radius `reichweite`; die Perle reicht `PERLE_RADIUS` darüber hinaus.
 * Spart auf dem feinen Raster den Großteil der Rechenzeit (T115).
 */
function naheWelt(kug: { mitte: V3 }, welt: Welt, reichweite: number): NaheWelt {
  const grenze = reichweite + PERLE_RADIUS;
  return {
    hindernisse: welt.hindernisse.filter(
      (q) => abstand(kug.mitte, naechsterPunkt(q, kug.mitte)) <= grenze,
    ),
    kugeln: (welt.kugeln ?? []).filter(
      (k) => laenge(minus(k.mitte, kug.mitte)) <= grenze + k.radius,
    ),
  };
}

/**
 * Kann die Perle von Rasterpunkt p aus die Kugel berühren? Liegt p nicht schon
 * in Berührabstand, wird das letzte Wegstück bis zur Berührposition in feinen
 * Schritten auf freie Bahn geprüft. Ein pauschaler Zuschlag würde durch dünne
 * Wände hindurch zählen (Befund M1 der Prüfung Phase 2). Gemeinsam für
 * Vorwärts- und Rückwärtssuche (Befund H1 der Prüfung Phase 7: die
 * Rückwärtssuche prüfte die Bahn nicht).
 */
function beruehrbarVon(
  p: V3,
  kug: { mitte: V3; radius: number },
  welt: NaheWelt,
): boolean {
  const r = PERLE_RADIUS;
  const beruehrabstand = r + kug.radius + BERUEHRUNG / 2;
  const d = minus(p, kug.mitte);
  const l = laenge(d);
  if (l <= beruehrabstand) return true;
  const frei = (q: V3): boolean => {
    for (const h of welt.hindernisse)
      if (abstand(q, naechsterPunkt(h, q)) < r) return false;
    for (const k of welt.kugeln ?? [])
      if (laenge(minus(q, k.mitte)) < r + k.radius) return false;
    return true;
  };
  const ziel = v3(
    kug.mitte.x + (d.x / l) * beruehrabstand,
    kug.mitte.y + (d.y / l) * beruehrabstand,
    kug.mitte.z + (d.z / l) * beruehrabstand,
  );
  const stuecke = Math.ceil(abstand(p, ziel) / 0.02);
  for (let s = 1; s <= stuecke; s++) {
    const t = s / stuecke;
    if (
      !frei(
        v3(p.x + (ziel.x - p.x) * t, p.y + (ziel.y - p.y) * t, p.z + (ziel.z - p.z) * t),
      )
    )
      return false;
  }
  return true;
}

/**
 * Zahl der Muscheln, zu denen sich die Perle aussperren kann (T097): Eine
 * erreichbare Muschel gilt als aussperrbar, wenn es ein erreichbares Feld
 * gibt, von dem aus kein erlaubter Weg mehr in ihre Nähe führt, etwa hinter
 * einem Einbahnweg. Rückwärtssuche von den Feldern, von denen aus die Muschel
 * auf freier Bahn berührbar ist (Befund H1, Phase 7), über die umgekehrten
 * erlaubten Schritte. Alle Muscheln in einer Suche: Jedes Feld führt als
 * Bitmuster mit, welche Muscheln von dort erreichbar sind; ein Feld wird
 * erneut betrachtet, sobald es ein neues Bit erhält (Laufzeit, T115).
 * Geprüft wird im Endzustand der Tore; Ablagen von Gegenständen gibt es noch nicht.
 */
function aussperrungen(
  f: Flutung,
  welt: Welt,
  anzahlMuscheln: number,
  schritt: number,
): number {
  // Ohne Einbahnwege sind alle Schritte umkehrbar; Aussperren ist dann
  // unmöglich, und die Rückwärtssuche entfällt.
  if (f.maske.every((v) => v === 0b111111)) return 0;
  // Wer vom Feld aus zurück zum Start kommt, erreicht auch jede Muschel, die
  // vom Start aus erreichbar ist. Aussperren ist nur von gefluteten Feldern
  // aus möglich, die den Start nicht erreichen (Fallen). Gibt es keine, genügt
  // diese eine Rückwärtssuche (Laufzeit, T115).
  const startziel = new Uint8Array(f.geflutet.length);
  startziel[f.start] = 1;
  const zumStart = rueckwaerts(f, startziel);
  const falle = new Uint8Array(f.geflutet.length);
  let fallen = 0;
  for (let x = 0; x < falle.length; x++)
    if (f.geflutet[x] && !zumStart[x]) {
      falle[x] = 1;
      fallen++;
    }
  if (fallen === 0) return 0;
  if (anzahlMuscheln > 32)
    throw new Error("Aussperrprüfung: höchstens 32 Muscheln je Kammer");
  const [nx, ny, nz] = f.n;
  const r = PERLE_RADIUS;
  const { min } = welt.raum;
  const n = nx * ny * nz;
  const schritte = [ny * nz, -ny * nz, nz, -nz, 1, -1];
  const bits = new Uint32Array(n);
  const inSchlange = new Uint8Array(n);
  const schlange: number[] = [];
  const index = (i: number, j: number, k: number) => (i * ny + j) * nz + k;

  // Ziele: Felder in Reichweite jeder erreichbaren Muschel mit freier Bahn.
  (welt.kugeln ?? []).forEach((kug, m) => {
    if (m >= anzahlMuscheln || !f.erreicht.has(m)) return;
    const reichweite = r + kug.radius + BERUEHRUNG / 2 + 1.5 * schritt;
    const nahe = naheWelt(kug, welt, reichweite);
    const von = (w: number, o: number) =>
      Math.max(0, Math.ceil((w - reichweite - o) / schritt));
    const bis = (w: number, o: number, g: number) =>
      Math.min(g - 1, Math.floor((w + reichweite - o) / schritt));
    for (let i = von(kug.mitte.x, min.x + r); i <= bis(kug.mitte.x, min.x + r, nx); i++)
      for (let j = von(kug.mitte.y, min.y + r); j <= bis(kug.mitte.y, min.y + r, ny); j++)
        for (
          let k = von(kug.mitte.z, min.z + r);
          k <= bis(kug.mitte.z, min.z + r, nz);
          k++
        ) {
          const x = index(i, j, k);
          if (f.belegt[x]) continue;
          const p = v3(
            min.x + r + i * schritt,
            min.y + r + j * schritt,
            min.z + r + k * schritt,
          );
          if (laenge(minus(p, kug.mitte)) > reichweite || !beruehrbarVon(p, kug, nahe))
            continue;
          bits[x]! |= 1 << m;
          if (!inSchlange[x]) {
            inSchlange[x] = 1;
            schlange.push(x);
          }
        }
  });

  // Rückwärts: Vorgänger x mit erlaubtem Schritt b von x nach y übernimmt die Bits von y.
  for (let h = 0; h < schlange.length; h++) {
    const y = schlange[h]!;
    inSchlange[y] = 0;
    const b = bits[y]!;
    const i = Math.floor(y / (ny * nz));
    const j = Math.floor((y % (ny * nz)) / nz);
    const k = y % nz;
    for (let s = 0; s < 6; s++) {
      const d = RICHTUNGEN[s]!;
      const vi = i - d.x;
      const vj = j - d.y;
      const vk = k - d.z;
      if (vi < 0 || vj < 0 || vk < 0 || vi >= nx || vj >= ny || vk >= nz) continue;
      const x = y - schritte[s]!;
      if (f.belegt[x] || !(f.maske[x]! & (1 << s))) continue;
      if ((bits[x]! | b) === bits[x]) continue;
      bits[x]! |= b;
      if (!inSchlange[x]) {
        inSchlange[x] = 1;
        schlange.push(x);
      }
    }
  }

  // Aussperrbar ist eine erreichbare Muschel, deren Bit einem Fallenfeld fehlt.
  let fehlend = 0;
  for (let x = 0; x < n; x++) if (falle[x]) fehlend |= ~bits[x]!;
  let anzahl = 0;
  for (let m = 0; m < anzahlMuscheln; m++)
    if (f.erreicht.has(m) && fehlend & (1 << m)) anzahl++;
  return anzahl;
}

/**
 * Suche über Zustände (T086, T120). Ein Zustand ist die Torstellung als
 * Bitmuster zusammen mit dem Bereich, in dem sich die Perle befindet (die
 * Menge der Felder, die sie bei dieser Torstellung erreicht). Begonnen wird am
 * Start mit allen Toren zu. Jeder Schalter im Bereich führt in einen
 * Folgezustand: neue Torstellung, die Perle steht am Schalter. Erreichbar ist,
 * was in irgendeinem erreichbaren Zustand erreichbar ist.
 *
 * Warum der Bereich zum Zustand gehört (F06-S06/AK4): Ein Wechselschalter
 * hinter Tor A kann A schließen und C öffnen. Die Perle steht dann hinter A,
 * der Start ist abgeschnitten; vom Start aus geflutet, wäre alles hinter C
 * fälschlich unerreichbar (Grenze des früheren Modells, Befund M3 der
 * Prüfung Phase 6). Bereiche werden je Torstellung einmal geflutet und
 * wiederverwendet, wenn der Schalter in einem schon bekannten Bereich liegt.
 *
 * ANNAHME(WECHSEL-EINBAHN): keine Einbahnwege (Röhren, unüberwindbare
 * Strömungen) in Kammern mit Wechselschaltern. Sonst hinge ein Bereich vom
 * Feld ab, über das die Perle ihn betritt, und eine Falle hinter einem
 * Einbahnweg bliebe unentdeckt.
 * Erzwungen: "Wechselschalter und Röhren nicht in einer Kammer"
 *
 * ANNAHME(WECHSEL-TOR): Beim Umschalten steht die Perle am Schalter, nicht
 * in einem der umgeschalteten Tore; ein Tor schließt im Spiel erst, wenn die
 * Perle es verlassen hat, und diesen Zustand kennt die Suche nicht.
 * Erzwungen: "WECHSEL_TORABSTAND"
 *
 * Leuchtsteine (T137, F06-S10/AK4): Zum Zustand gehört die Lage der Steine,
 * also welche Steine noch an ihrem Anfangsort liegen, ob die Perle einen
 * trägt und welche Sockel belegt sind. Steine sind untereinander gleichwertig
 * (jeder passt in jeden Sockel), deshalb genügt „trägt einen“. Ohne Stein
 * führt jeder berührbare freie Stein in einen Zustand mit Stein; mit Stein
 * jeder berührbare leere Sockel in einen Zustand mit belegtem Sockel, dessen
 * Tor offen ist oder dessen Strahl in die Lichtfolge eingeht. Aussperren über
 * die Steinlage, etwa ein Stein im falschen Sockel, erkennt die Prüfung
 * „aus jedem Zustand bleiben alle Muscheln erreichbar“ ohne Zusatz.
 *
 * Auslösezonen: Im Spiel nimmt die Perle einen freien Stein ohne Wahl auf,
 * sobald sie ihm nahe kommt, und setzt einen getragenen in jeden leeren
 * Sockel, den sie berührt. Die Flutung sperrt deshalb diese Nähe (ohne Stein
 * um freie Steine, mit Stein um leere Sockel); wer hineinfährt, löst aus.
 * So gibt es keinen Weg an einem Stein oder Sockel vorbei, der im Spiel
 * zwangsläufig auslöst.
 */
export function zustandssuche(kammer: Kammer, schritt: number): Erreichbarkeit {
  const anzahlMuscheln = (kammer.muscheln ?? []).length;
  const schalter = kammer.schalter ?? [];
  const spiegel = kammer.spiegel ?? [];
  const steine = kammer.steine ?? [];
  const sockel = kammer.sockel ?? [];
  // Kugeln in alsWelt: Muscheln, Schalter, Spiegelmuscheln, Sockel.
  const versatzSockel = anzahlMuscheln + schalter.length + spiegel.length;
  // Wechselschalter können Tore schließen und damit den Bereich teilen. Ihr
  // Folgezustand wird deshalb von jedem Feld aus gerechnet, von dem die Perle
  // sie berührt, nicht nur von einem (T152, Befund N4 der Prüfung Phase 9).
  // Ebenso Steine und Sockel (T169, Befund H1 der Zwischenprüfung Phase 10):
  // Nach dem Aufnehmen sperren die Zonen der leeren Sockel, nach dem Einsetzen
  // die der freien Steine; beide können den Bereich teilen, und von welcher
  // Seite die Perle kam, entscheidet über den Folgebereich. Schalter ohne
  // Wechsel öffnen nur, der Bereich wächst; Spiegelmuscheln lassen ihn gleich,
  // ihr Körper ist in beiden Stellungen derselbe. Dort genügt ein Feld.
  // Nach jedem Ereignis, das den Bereich ändern kann, rechnet mitLicht die
  // Lichtfolge neu, auch nach dem Aufnehmen eines Steins (T176, Befund H1 der
  // Nachprüfung Phase 10): Erst ohne die Zone um den Stein kann die Perle
  // neben dem Strahl stehen, und ein Auge öffnet sein Tor, solange sie den
  // Stein noch trägt.
  const alleFelderKugeln = new Set([
    ...schalter.flatMap((s, i) => (s.wechselt ? [anzahlMuscheln + i] : [])),
    ...sockel.map((_, j) => versatzSockel + j),
  ]);
  // Wirkung eines Schalters: öffnet sein Tor oder kehrt seine Tore um.
  const wirkung = (zustand: number, i: number) => {
    const s = schalter[i]!;
    if (!s.wechselt) return zustand | (1 << s.tor);
    let z = zustand;
    for (const t of s.wechselt) z ^= 1 << t;
    return z;
  };
  const offeneTore = (zustand: number) =>
    new Set((kammer.tore ?? []).map((_, t) => t).filter((t) => zustand & (1 << t)));

  // Lichtstrahl (F06-S09/AK4, T135): Strahlen ohne Perle bei gegebener
  // Torstellung, Spiegelstellung und belegten Sockeln; je Treffer eines
  // Lichtauges dessen Tor und der Weg des Strahls. Quellen sind die
  // Leuchtquallen und die belegten Lichtsockel (T137). Ob die Perle den Strahl
  // freigeben kann, entscheidet mitLicht (T150).
  const strahlTreffer = (
    z: number,
    stellung: number,
    belegt: number,
  ): { tor: number; punkte: V3[] }[] => {
    // Quellen und Umgebung wie im Spiel (gemeinsame Funktionen, T156), ohne
    // Perle; Glocken mit dem Radius der geschlossenen Glocke (strenger).
    const quellen = lichtquellen(kammer, (j) => (belegt & (1 << j)) !== 0).filter(
      (l) => l.an,
    );
    if (quellen.length === 0 || (kammer.augen ?? []).length === 0) return [];
    const strahlwelt = lichtwelt(
      kammer,
      alsWelt(kammer, offeneTore(z)),
      (j) => (stellung & (1 << j)) !== 0,
      null,
    );
    const treffer: { tor: number; punkte: V3[] }[] = [];
    for (const l of quellen) {
      const weg = verfolgeStrahl(l.start, l.richtung, strahlwelt);
      if (weg.ende.art === "ziel")
        treffer.push({ tor: kammer.augen![weg.ende.index]!.tor, punkte: weg.punkte });
    }
    return treffer;
  };

  // Kann die Perle im Bereich f neben dem Strahl stehen (T150, Befund H1)? Im
  // Spiel hält sie ihn auf, sobald ihr Mittelpunkt näher als ihr Radius am
  // Strahlweg liegt. Gesucht wird ein geflutetes Feld mit etwas Rand davon.
  const nebenDemStrahl = (f: Flutung, punkte: readonly V3[]): boolean => {
    const [, ny, nz] = f.n;
    const { min } = kammer.raum;
    const r = PERLE_RADIUS;
    const grenze = r + 0.05;
    for (let x = 0; x < f.geflutet.length; x++) {
      if (!f.geflutet[x]) continue;
      const i = Math.floor(x / (ny * nz));
      const j = Math.floor((x % (ny * nz)) / nz);
      const k = x % nz;
      const p = v3(
        min.x + r + i * schritt,
        min.y + r + j * schritt,
        min.z + r + k * schritt,
      );
      if (!perleHaeltStrahlAuf(p, punkte, grenze - r)) return true;
    }
    return false;
  };
  const anfangsStellung = spiegel.reduce((s, sp, j) => (sp.offen ? s | (1 << j) : s), 0);

  // Auslösezonen der Steinlage (T137): ohne Stein um jeden freien Stein, mit
  // Stein um jeden leeren Sockel; Reichweite des Aufnehmens und Einsetzens im
  // Spiel, gemessen vom Mittelpunkt der Perle.
  const zonenVon = (frei: number, traegt: boolean, belegt: number): Zone[] =>
    traegt
      ? sockel.flatMap((s, j) =>
          belegt & (1 << j)
            ? []
            : [{ mitte: s.pos, radius: PERLE_RADIUS + SOCKEL_RADIUS + BERUEHRUNG }],
        )
      : steine.flatMap((p, i) =>
          frei & (1 << i)
            ? [{ mitte: p, radius: PERLE_RADIUS + STEIN_RADIUS + BERUEHRUNG }]
            : [],
        );

  // Bereiche je Welt: Torstellung und Auslösezonen. Der Ort ist der Start oder
  // das Rasterfeld, von dem aus die Perle zuletzt etwas ausgelöst hat; dort
  // steht sie, wenn die Tore umschalten.
  const bereiche = new Map<string, Flutung[]>();
  const weltSchluessel = (z: number, frei: number, traegt: boolean, belegt: number) =>
    steine.length === 0 ? `${z}` : `${z}:${traegt ? `t${belegt}` : `f${frei}`}`;
  interface Zustand {
    z: number;
    stellung: number;
    frei: number;
    traegt: boolean;
    belegt: number;
    flutung: Flutung;
    schluessel: string;
  }
  const zustandVon = (
    z: number,
    stellung: number,
    frei: number,
    traegt: boolean,
    belegt: number,
    ort: V3 | number,
  ): Zustand => {
    const w = weltSchluessel(z, frei, traegt, belegt);
    const liste = bereiche.get(w) ?? [];
    bereiche.set(w, liste);
    let b = typeof ort === "number" ? liste.findIndex((f) => f.geflutet[ort]) : -1;
    if (b < 0) {
      const welt = alsWelt(kammer, offeneTore(z));
      liste.push(
        flute(
          welt,
          ort,
          schritt,
          kammer.stroemungen ?? [],
          zonenVon(frei, traegt, belegt),
          alleFelderKugeln,
        ),
      );
      b = liste.length - 1;
    }
    return {
      z,
      stellung,
      frei,
      traegt,
      belegt,
      flutung: liste[b]!,
      schluessel: `${w}:${stellung}:${frei}:${traegt ? 1 : 0}:${belegt}:${b}`,
    };
  };

  // Zustand nach einem Ereignis mit Lichtfolge (T135, T150): Getroffene
  // Lichtaugen öffnen ihre Tore, sofern die Perle im Bereich neben dem Strahl
  // stehen kann; ein offenes Tor kann den Strahl weiterlassen und den Bereich
  // vergrößern, deshalb bis nichts mehr hinzukommt. Augen öffnen nur, ein
  // einmal geöffnetes Tor bleibt offen (Annahme LICHT-PERLE).
  const mitLicht = (
    zustand: number,
    stellung: number,
    frei: number,
    traegt: boolean,
    belegt: number,
    ort: V3 | number,
  ): Zustand => {
    let z = zustand;
    for (;;) {
      const zu = zustandVon(z, stellung, frei, traegt, belegt, ort);
      let neu = z;
      for (const t of strahlTreffer(z, stellung, belegt))
        if (!(neu & (1 << t.tor)) && nebenDemStrahl(zu.flutung, t.punkte))
          neu |= 1 << t.tor;
      if (neu === z) return zu;
      z = neu;
    }
  };

  const alleSteine = (1 << steine.length) - 1;
  const bekannt = new Map<string, Zustand>();
  const erreichtJe = new Map<string, Set<number>>();
  const folgen = new Map<string, string[]>();
  const offen = [mitLicht(0, anfangsStellung, alleSteine, false, 0, kammer.start)];
  while (offen.length > 0) {
    const zu = offen.shift()!;
    if (erreichtJe.has(zu.schluessel)) continue;
    if (erreichtJe.size >= HOECHSTE_ZUSTAENDE) {
      throw new Error(`Mehr als ${HOECHSTE_ZUSTAENDE} Zustände: ${ZUSTANDSGRENZE}.`);
    }
    const { z, stellung, frei, traegt, belegt, flutung } = zu;
    erreichtJe.set(zu.schluessel, flutung.erreicht);
    bekannt.set(zu.schluessel, zu);
    const nach = new Map<string, Zustand>();
    const neu = (x: Zustand) => nach.set(x.schluessel, x);
    schalter.forEach((s, i) => {
      const kugel = anzahlMuscheln + i;
      const felder = s.wechselt
        ? (flutung.beruehrtAlle.get(kugel) ?? [])
        : [flutung.beruehrtVon.get(kugel)].filter((f) => f !== undefined);
      // Felder in schon bekannten Bereichen ergeben denselben Zustand; die
      // Zustände werden über ihren Schlüssel zusammengefasst.
      for (const feld of felder)
        neu(mitLicht(wirkung(z, i), stellung, frei, traegt, belegt, feld));
    });
    // Spiegelmuscheln klappen bei jeder Berührung um (F06-S09/AK2).
    spiegel.forEach((_, j) => {
      const feld = flutung.beruehrtVon.get(anzahlMuscheln + schalter.length + j);
      if (feld === undefined) return;
      const s1 = stellung ^ (1 << j);
      neu(mitLicht(z, s1, frei, traegt, belegt, feld));
    });
    // Leuchtsteine (F06-S10/AK1, AK2): Die Zonen stehen in derselben
    // Reihenfolge wie in zonenVon, je freiem Stein oder leerem Sockel eine.
    // Ausgewertet wird jedes Feld, von dem aus die Perle auslöst (T169); Felder
    // im selben Folgebereich ergeben denselben Zustand und werden nur einmal
    // weiterverfolgt (die Lichtfolge vergrößert einen Bereich nur). Beide
    // Ereignisse rechnen die Lichtfolge neu (T176).
    const jeFolgebereich = (
      felder: readonly number[],
      z1: number,
      frei1: number,
      traegt1: boolean,
      belegt1: number,
    ) => {
      const gesehen = new Set<string>();
      for (const feld of felder) {
        const ohne = zustandVon(z1, stellung, frei1, traegt1, belegt1, feld);
        if (gesehen.has(ohne.schluessel)) continue;
        gesehen.add(ohne.schluessel);
        neu(mitLicht(z1, stellung, frei1, traegt1, belegt1, feld));
      }
    };
    let zone = 0;
    if (!traegt) {
      steine.forEach((_, i) => {
        if (!(frei & (1 << i))) return;
        const felder = flutung.zoneAlle.get(zone++) ?? [];
        jeFolgebereich(felder, z, frei & ~(1 << i), true, belegt);
      });
    } else {
      sockel.forEach((s, j) => {
        if (belegt & (1 << j)) return;
        // Berührt wird der Sockelkörper; die Zone darum ist nur ein dünner
        // Saum und auf dem Raster nicht immer mit einem Feld besetzt.
        const felder = [
          ...(flutung.beruehrtAlle.get(versatzSockel + j) ?? []),
          ...(flutung.zoneAlle.get(zone++) ?? []),
        ];
        const z1 = s.tor === undefined ? z : z | (1 << s.tor);
        jeFolgebereich(felder, z1, frei, false, belegt | (1 << j));
      });
    }
    nach.delete(zu.schluessel);
    folgen.set(zu.schluessel, [...nach.keys()]);
    for (const n of nach.values()) if (!erreichtJe.has(n.schluessel)) offen.push(n);
  }

  const gesamt = new Set<number>();
  for (const e of erreichtJe.values()) for (const m of e) gesamt.add(m);
  // Aussperren: aus jedem Zustand müssen alle insgesamt erreichbaren Kugeln
  // weiterhin in einem Folgezustand erreichbar sein.
  const vonHier = (z: string): Set<number> => {
    const gesehen = new Set([z]);
    const stapel = [z];
    const kugeln = new Set<number>();
    while (stapel.length > 0) {
      const a = stapel.pop()!;
      for (const m of erreichtJe.get(a)!) kugeln.add(m);
      for (const b of folgen.get(a)!)
        if (!gesehen.has(b)) gesehen.add(b) && stapel.push(b);
    }
    return kugeln;
  };
  let aussperrungen = 0;
  for (const z of erreichtJe.keys()) {
    const k = vonHier(z);
    if ([...gesamt].some((m) => m < anzahlMuscheln && !k.has(m))) aussperrungen++;
  }

  const fehlend = (n: number, versatz: number) =>
    Array.from({ length: n }, (_, i) => i).filter((i) => !gesamt.has(versatz + i));
  let alleOffen = 0;
  let aufgenommen = 0;
  let belegtJe = 0;
  for (const zu of bekannt.values()) {
    alleOffen |= zu.z;
    aufgenommen |= alleSteine & ~zu.frei;
    belegtJe |= zu.belegt;
  }
  const ohne = (n: number, maske: number) =>
    Array.from({ length: n }, (_, i) => i).filter((i) => !(maske & (1 << i)));
  return {
    muscheln: fehlend(anzahlMuscheln, 0),
    schalter: fehlend(schalter.length, anzahlMuscheln),
    offeneTore: [...offeneTore(alleOffen)].sort((a, b) => a - b),
    zustaende: erreichtJe.size,
    aussperrungen,
    steine: ohne(steine.length, aufgenommen),
    sockel: ohne(sockel.length, belegtJe),
  };
}

/**
 * Hält die Perle mit Mittelpunkt p den Strahl mit dem Weg `punkte` auf
 * (T150, T156)? Im Spiel ist die Perle für den Strahl eine Kugel mit ihrem
 * Radius (src/welt/lichtwelt.ts); sie hält ihn auf, sobald der Weg ihr näher
 * kommt. `rand` macht die Antwort strenger: Die Prüfung zählt die Perle schon
 * bis zum Radius plus Rand als im Strahl. Der Abgleichtest
 * (tests/unit/abgleich.test.ts) vergleicht diese Antwort mit dem Strahl des Spiels.
 */
export function perleHaeltStrahlAuf(p: V3, punkte: readonly V3[], rand = 0): boolean {
  for (let s = 0; s + 1 < punkte.length; s++)
    if (abstandZurStrecke(p, punkte[s]!, punkte[s + 1]!) < PERLE_RADIUS + rand)
      return true;
  return false;
}

/** Abstand des Punkts p zur Strecke a–b. */
function abstandZurStrecke(p: V3, a: V3, b: V3): number {
  const ab = minus(b, a);
  const ap = minus(p, a);
  const l2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
  const t =
    l2 === 0
      ? 0
      : Math.max(0, Math.min(1, (ap.x * ab.x + ap.y * ab.y + ap.z * ab.z) / l2));
  return laenge(minus(p, v3(a.x + ab.x * t, a.y + ab.y * t, a.z + ab.z * t)));
}

/** Unerreichbare Muscheln; ohne Rasterweite mit automatischer Verfeinerung (Befund M1, Phase 6). */
export function unerreichbareMuscheln(kammer: Kammer, schritt?: number): number[] {
  return erreichbarkeit(kammer, schritt).muscheln;
}

/**
 * Belegungsraster (T085): Für jeden Rasterpunkt ein Byte, 1 = die Perle
 * durchdringt dort ein Hindernis oder einen Kugelkörper. Statt jeden Punkt
 * gegen jedes Hindernis zu prüfen, betrachtet jedes Hindernis nur die Punkte
 * in seiner Nähe. Die Prüfung je Punkt ist dieselbe wie zuvor (Abstand zum
 * nächsten Punkt des Quaders kleiner als der Perlenradius), daher ist das
 * Ergebnis gleichwertig, nur ohne den Aufwand Punkte mal Hindernisse.
 */
export function belegung(
  welt: Welt,
  r: number,
  schritt: number,
  n: readonly [number, number, number],
): Uint8Array {
  const [nx, ny, nz] = n;
  const { min } = welt.raum;
  const x0 = min.x + r;
  const y0 = min.y + r;
  const z0 = min.z + r;
  const belegt = new Uint8Array(nx * ny * nz);
  const bereich = (von: number, bis: number, o: number, anzahl: number) =>
    [
      Math.max(0, Math.ceil((von - o) / schritt - 1e-9)),
      Math.min(anzahl - 1, Math.floor((bis - o) / schritt + 1e-9)),
    ] as const;
  for (const q of welt.hindernisse) {
    const [i0, i1] = bereich(q.min.x - r, q.max.x + r, x0, nx);
    const [j0, j1] = bereich(q.min.y - r, q.max.y + r, y0, ny);
    const [k0, k1] = bereich(q.min.z - r, q.max.z + r, z0, nz);
    for (let i = i0; i <= i1; i++) {
      const px = x0 + i * schritt;
      const dx = Math.max(q.min.x - px, 0, px - q.max.x);
      for (let j = j0; j <= j1; j++) {
        const py = y0 + j * schritt;
        const dy = Math.max(q.min.y - py, 0, py - q.max.y);
        for (let k = k0; k <= k1; k++) {
          const pz = z0 + k * schritt;
          const dz = Math.max(q.min.z - pz, 0, pz - q.max.z);
          // Math.hypot wie in der Feinprüfung, damit Grenzfälle gleich entschieden werden (Befund N1).
          if (Math.hypot(dx, dy, dz) < r) belegt[(i * ny + j) * nz + k] = 1;
        }
      }
    }
  }
  for (const kug of welt.kugeln ?? []) {
    const g = r + kug.radius;
    const [i0, i1] = bereich(kug.mitte.x - g, kug.mitte.x + g, x0, nx);
    const [j0, j1] = bereich(kug.mitte.y - g, kug.mitte.y + g, y0, ny);
    const [k0, k1] = bereich(kug.mitte.z - g, kug.mitte.z + g, z0, nz);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (let k = k0; k <= k1; k++) {
          const d = minus(
            v3(x0 + i * schritt, y0 + j * schritt, z0 + k * schritt),
            kug.mitte,
          );
          if (laenge(d) < g) belegt[(i * ny + j) * nz + k] = 1;
        }
  }
  return belegt;
}

/**
 * Rasterpunkt, von dem aus geflutet wird (Befunde H1 und M4 der Prüfung
 * Phase 6). Gewählt wird unter den bis zu acht Rasterpunkten um den Start der
 * nächstgelegene, der frei ist und auf gerader, freier Strecke vom Start
 * erreichbar ist. Die Indizes liegen immer im Raster; ein Start nahe der Wand
 * führt so nicht mehr in eine falsche Zelle, und ein Start in einem engen
 * Gang findet den freien Nachbarpunkt.
 */
export function startpunkt(
  welt: Welt,
  start: V3,
  schritt: number,
): [number, number, number] {
  const r = PERLE_RADIUS;
  const { min, max } = welt.raum;
  const n = [max.x - min.x, max.y - min.y, max.z - min.z].map(
    (l) => Math.floor((l - 2 * r) / schritt) + 1,
  );
  const o = [min.x + r, min.y + r, min.z + r];
  const s = [start.x, start.y, start.z];
  const frei = (p: V3): boolean =>
    welt.hindernisse.every((q) => abstand(p, naechsterPunkt(q, p)) >= r) &&
    (welt.kugeln ?? []).every((k) => laenge(minus(p, k.mitte)) >= r + k.radius);
  const achse = (a: number) => {
    const unten = Math.min(n[a]! - 1, Math.max(0, Math.floor((s[a]! - o[a]!) / schritt)));
    return [...new Set([unten, Math.min(n[a]! - 1, unten + 1)])];
  };
  const kandidaten: [number, number, number, V3, number][] = [];
  for (const i of achse(0))
    for (const j of achse(1))
      for (const k of achse(2)) {
        const p = v3(o[0]! + i * schritt, o[1]! + j * schritt, o[2]! + k * schritt);
        kandidaten.push([i, j, k, p, abstand(p, start)]);
      }
  kandidaten.sort((a, b) => a[4] - b[4]);
  for (const [i, j, k, p, d] of kandidaten) {
    if (!frei(p)) continue;
    const stuecke = Math.max(1, Math.ceil(d / 0.02));
    let strecke = true;
    for (let t = 1; t < stuecke && strecke; t++) {
      const f = t / stuecke;
      strecke = frei(
        v3(
          start.x + (p.x - start.x) * f,
          start.y + (p.y - start.y) * f,
          start.z + (p.z - start.z) * f,
        ),
      );
    }
    if (strecke) return [i, j, k];
  }
  throw new Error("Startpunkt liegt nicht frei.");
}

/** Indizes aller Kugelkörper der Welt, die die Perle vom Start aus berühren kann. */
/** Richtungen der Rasternachbarn in fester Reihenfolge: +x, −x, +y, −y, +z, −z. */
const RICHTUNGEN = [
  v3(1, 0, 0),
  v3(-1, 0, 0),
  v3(0, 1, 0),
  v3(0, -1, 0),
  v3(0, 0, 1),
  v3(0, 0, -1),
];

/**
 * Erlaubte Schrittrichtungen je Rasterfeld (T097): In Feldern, in denen die
 * Strömung unüberwindbar ist ([[F06-S01]]/AK4), sind Schritte gegen den Strom
 * verboten; mit dem Strom und quer dazu bleibt erlaubt. Bit k steht für
 * RICHTUNGEN[k]. Ohne unüberwindbare Strömung sind alle Richtungen erlaubt.
 */
export function richtungsmaske(
  stroemungen: readonly Stroemung[],
  welt: Welt,
  schritt: number,
  n: readonly [number, number, number],
): Uint8Array {
  const [nx, ny, nz] = n;
  const maske = new Uint8Array(nx * ny * nz).fill(0b111111);
  const grenze = unueberwindbarAb(standardwerte());
  const r = PERLE_RADIUS;
  const { min } = welt.raum;
  for (const s of stroemungen) {
    if (s.staerke < grenze) continue;
    const q = s.bereich;
    const von = (w: number, o: number) => Math.max(0, Math.ceil((w - o) / schritt));
    const bis = (w: number, o: number, m: number) =>
      Math.min(m - 1, Math.floor((w - o) / schritt));
    for (let i = von(q.min.x, min.x + r); i <= bis(q.max.x, min.x + r, nx); i++)
      for (let j = von(q.min.y, min.y + r); j <= bis(q.max.y, min.y + r, ny); j++)
        for (let k = von(q.min.z, min.z + r); k <= bis(q.max.z, min.z + r, nz); k++) {
          const p = v3(
            min.x + r + i * schritt,
            min.y + r + j * schritt,
            min.z + r + k * schritt,
          );
          const a = stroemungAn(p, stroemungen);
          if (laenge(a) < grenze) continue;
          const x = (i * ny + j) * nz + k;
          RICHTUNGEN.forEach((d, b) => {
            if (d.x * a.x + d.y * a.y + d.z * a.z < 0) maske[x]! &= ~(1 << b);
          });
        }
  }
  return maske;
}

interface Flutung {
  erreicht: Set<number>;
  /** Felder, die die Perle erreicht (geflutet und frei). */
  geflutet: Uint8Array;
  belegt: Uint8Array;
  maske: Uint8Array;
  n: [number, number, number];
  /** Rasterfeld des Startpunkts. */
  start: number;
  /** Je erreichter Kugel das Rasterfeld, von dem aus die Perle sie berührt. */
  beruehrtVon: Map<number, number>;
  /** Für Kugeln aus `alleFelder`: alle Felder, von denen aus die Perle sie berührt (T152). */
  beruehrtAlle: Map<number, number[]>;
  /** Je Auslösezone, in die die Perle hineinfahren kann, das geflutete Feld davor (T137). */
  zoneVon: Map<number, number>;
  /** Je Auslösezone alle gefluteten Felder, aus denen die Perle hineinfährt (T169). */
  zoneAlle: Map<number, number[]>;
}

/**
 * Auslösezone (T137): Kugel um `mitte`, in der der Mittelpunkt der Perle ein
 * Ereignis auslöst. Die Flutung betritt sie nicht; ein freies Feld darin
 * neben einem gefluteten heißt, die Perle kann hineinfahren und löst aus.
 */
interface Zone {
  mitte: V3;
  radius: number;
}

/**
 * Rückwärtssuche über die umgekehrten erlaubten Schritte von den Feldern mit
 * gesetztem `ziel`. Liefert alle Felder, von denen aus ein Zielfeld erreichbar ist.
 */
function rueckwaerts(f: Flutung, ziel: Uint8Array): Uint8Array {
  const [nx, ny, nz] = f.n;
  const schritte = [ny * nz, -ny * nz, nz, -nz, 1, -1];
  const rueck = new Uint8Array(ziel);
  const schlange = new Int32Array(rueck.length);
  let ende = 0;
  for (let x = 0; x < rueck.length; x++) if (rueck[x]) schlange[ende++] = x;
  for (let kopf = 0; kopf < ende; kopf++) {
    const y = schlange[kopf]!;
    const i = Math.floor(y / (ny * nz));
    const j = Math.floor((y % (ny * nz)) / nz);
    const k = y % nz;
    for (let s = 0; s < 6; s++) {
      const d = RICHTUNGEN[s]!;
      const vi = i - d.x;
      const vj = j - d.y;
      const vk = k - d.z;
      if (vi < 0 || vj < 0 || vk < 0 || vi >= nx || vj >= ny || vk >= nz) continue;
      const x = y - schritte[s]!;
      if (rueck[x] || f.belegt[x] || !(f.maske[x]! & (1 << s))) continue;
      rueck[x] = 1;
      schlange[ende++] = x;
    }
  }
  return rueck;
}

/**
 * Flutet das Raster vom Start aus. Der Start ist ein Ort in der Welt oder
 * direkt ein Rasterfeld (Zustandssuche, T120: das Feld, von dem aus ein
 * Schalter berührt wurde). Auslösezonen sperren die Flutung zusätzlich
 * (Leuchtsteine und Sockel, T137).
 */
function flute(
  welt: Welt,
  start: V3 | number,
  schritt: number,
  stroemungen: readonly Stroemung[],
  zonen: readonly Zone[] = [],
  alleFelder: ReadonlySet<number> = new Set(),
): Flutung {
  const r = PERLE_RADIUS;
  const { min, max } = welt.raum;
  const nx = Math.floor((max.x - min.x - 2 * r) / schritt) + 1;
  const ny = Math.floor((max.y - min.y - 2 * r) / schritt) + 1;
  const nz = Math.floor((max.z - min.z - 2 * r) / schritt) + 1;
  const punkt = (i: number, j: number, k: number): V3 =>
    v3(min.x + r + i * schritt, min.y + r + j * schritt, min.z + r + k * schritt);

  const index = (i: number, j: number, k: number) => (i * ny + j) * nz + k;
  const [si, sj, sk] =
    typeof start === "number"
      ? [Math.floor(start / (ny * nz)), Math.floor((start % (ny * nz)) / nz), start % nz]
      : startpunkt(welt, start, schritt);

  // Flutung als Breitensuche über das Belegungsraster.
  const belegt = belegung(welt, r, schritt, [nx, ny, nz]);
  const maske = richtungsmaske(stroemungen, welt, schritt, [nx, ny, nz]);
  // Felder je Zone, die nur die Zone sperrt (frei von Hindernissen und Kugeln).
  const zonenfelder = zonen.map((zo) => {
    const felder: number[] = [];
    const von = (w: number, o: number) =>
      Math.max(0, Math.ceil((w - zo.radius - o) / schritt));
    const bis = (w: number, o: number, m: number) =>
      Math.min(m - 1, Math.floor((w + zo.radius - o) / schritt));
    for (let i = von(zo.mitte.x, min.x + r); i <= bis(zo.mitte.x, min.x + r, nx); i++)
      for (let j = von(zo.mitte.y, min.y + r); j <= bis(zo.mitte.y, min.y + r, ny); j++)
        for (
          let k = von(zo.mitte.z, min.z + r);
          k <= bis(zo.mitte.z, min.z + r, nz);
          k++
        ) {
          const x = index(i, j, k);
          if (!belegt[x] && laenge(minus(punkt(i, j, k), zo.mitte)) < zo.radius)
            felder.push(x);
        }
    return felder;
  });
  const sperre = zonen.length === 0 ? belegt : new Uint8Array(belegt);
  for (const felder of zonenfelder) for (const x of felder) sperre[x] = 1;
  const besucht = new Uint8Array(nx * ny * nz);
  const schlange = new Int32Array(nx * ny * nz);
  let kopf = 0;
  let ende = 0;
  schlange[ende++] = index(si, sj, sk);
  besucht[index(si, sj, sk)] = 1;
  const schrittJ = nz;
  const schrittI = ny * nz;
  // Gerichtete Flutung (T097): Ein Feld wird nur über einen erlaubten Schritt
  // betreten; „besucht“ markiert daher nur Felder, die tatsächlich geflutet
  // werden, nicht mehr belegte oder gegen den Strom liegende Nachbarn.
  while (kopf < ende) {
    const x = schlange[kopf++]!;
    const i = Math.floor(x / schrittI);
    const j = Math.floor((x % schrittI) / nz);
    const k = x % nz;
    const nachbarn: [boolean, number][] = [
      [i + 1 < nx, x + schrittI],
      [i > 0, x - schrittI],
      [j + 1 < ny, x + schrittJ],
      [j > 0, x - schrittJ],
      [k + 1 < nz, x + 1],
      [k > 0, x - 1],
    ];
    nachbarn.forEach(([gueltig, y], b) => {
      if (!gueltig || besucht[y] || sperre[y] || !(maske[x]! & (1 << b))) return;
      besucht[y] = 1;
      schlange[ende++] = y;
    });
  }

  // Muscheln: nur Rasterpunkte in ihrer Reichweite betrachten; von dort muss
  // die Berührposition auf freier Bahn erreichbar sein (beruehrbarVon).
  const erreicht = new Set<number>();
  const beruehrtVon = new Map<number, number>();
  const beruehrtAlle = new Map<number, number[]>();
  (welt.kugeln ?? []).forEach((kug, m) => {
    const reichweite = r + kug.radius + BERUEHRUNG / 2 + 1.5 * schritt;
    const nahe = naheWelt(kug, welt, reichweite);
    const von = (w: number, o: number) =>
      Math.max(0, Math.ceil((w - reichweite - o) / schritt));
    const bis = (w: number, o: number, n: number) =>
      Math.min(n - 1, Math.floor((w + reichweite - o) / schritt));
    for (let i = von(kug.mitte.x, min.x + r); i <= bis(kug.mitte.x, min.x + r, nx); i++)
      for (let j = von(kug.mitte.y, min.y + r); j <= bis(kug.mitte.y, min.y + r, ny); j++)
        for (
          let k = von(kug.mitte.z, min.z + r);
          k <= bis(kug.mitte.z, min.z + r, nz);
          k++
        ) {
          const x = index(i, j, k);
          // Nur geflutete Punkte (besucht und frei) zählen.
          if (!besucht[x] || belegt[x]) continue;
          const p = punkt(i, j, k);
          if (laenge(minus(p, kug.mitte)) > reichweite) continue;
          if (beruehrbarVon(p, kug, nahe)) {
            erreicht.add(m);
            if (!beruehrtVon.has(m)) beruehrtVon.set(m, x);
            if (!alleFelder.has(m)) return;
            const liste = beruehrtAlle.get(m) ?? [];
            liste.push(x);
            beruehrtAlle.set(m, liste);
          }
        }
  });
  // Zonen: Ein Zonenfeld neben einem gefluteten Feld, in das ein erlaubter
  // Schritt führt, heißt, die Perle fährt hinein. Gemerkt wird das geflutete
  // Feld davor; dort steht sie nach dem Auslösen.
  const zoneVon = new Map<number, number>();
  const zoneAlle = new Map<number, number[]>();
  const schritte = [schrittI, -schrittI, schrittJ, -schrittJ, 1, -1];
  zonenfelder.forEach((felder, z) => {
    const davor = new Set<number>();
    for (const x of felder) {
      const i = Math.floor(x / schrittI);
      const j = Math.floor((x % schrittI) / nz);
      const k = x % nz;
      for (let b = 0; b < 6; b++) {
        const d = RICHTUNGEN[b]!;
        const a = i + d.x;
        const c = j + d.y;
        const e = k + d.z;
        if (a < 0 || c < 0 || e < 0 || a >= nx || c >= ny || e >= nz) continue;
        const y = x + schritte[b]!;
        // Schritt von y nach x ist die Gegenrichtung von b (Bit b ^ 1).
        if (besucht[y] && !sperre[y] && maske[y]! & (1 << (b ^ 1))) {
          if (!zoneVon.has(z)) zoneVon.set(z, y);
          davor.add(y);
        }
      }
    }
    if (davor.size > 0) zoneAlle.set(z, [...davor]);
  });
  return {
    erreicht,
    geflutet: besucht,
    belegt: sperre,
    maske,
    n: [nx, ny, nz],
    start: index(si, sj, sk),
    beruehrtVon,
    beruehrtAlle,
    zoneVon,
    zoneAlle,
  };
}
