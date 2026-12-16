// Gamepad (F01-S09). Das Spiel fragt das Gamepad einmal je Bild ab; der
// Browser meldet Gamepads nicht über Ereignisse, sondern nur auf Abfrage
// (`navigator.getGamepads()`). Unterstützt wird die Standardbelegung des
// Browsers, die Edge und Chrome für Gamepads in Xbox-Anordnung liefern:
//
//   Achsen   0 linker Stick waagrecht, 1 linker Stick senkrecht (unten
//            positiv), 2 rechter Stick waagrecht, 3 rechter Stick senkrecht
//   Tasten   0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT (Abzüge mit Wert
//            0 bis 1), 8 Ansicht, 9 Menü, 10 und 11 Sticks gedrückt,
//            12 bis 15 Steuerkreuz hoch, runter, links, rechts
//
// Geräte ohne Standardbelegung werden nicht genutzt: Ihre Achsen können
// beliebig liegen, und eine falsch gedeutete Achse ließe die Perle wandern.
//
// Umrechnung und Tastenflanken sind reine Funktionen, damit sie ohne Browser
// testbar sind; die Klasse `Gamepad` verbindet sie mit dem Browser.
//
// Seit F01-S10 sind auftauchen, abtauchen und Hilfe belegbar und die Sticks
// tauschbar (`Padbelegung` in src/belegung.ts); Menü-Taste, A, B und
// Steuerkreuz bleiben fest.

import { STANDARD_PAD, type Padbelegung } from "./belegung";

/** Tasten der Standardbelegung, die das Spiel verwendet. */
export const KNOEPFE = {
  a: 0,
  b: 1,
  lt: 6,
  rt: 7,
  ansicht: 8,
  menue: 9,
  hoch: 12,
  runter: 13,
  links: 14,
  rechts: 15,
} as const;

/**
 * Gemeldete Tasten; die Richtungen kommen vom Steuerkreuz oder vom linken
 * Stick. „ansicht“ ist die Taste der Hilfe, im Standard die Ansicht-Taste.
 */
export type Taste =
  "a" | "b" | "ansicht" | "menue" | "hoch" | "runter" | "links" | "rechts";

const RICHTUNGEN: readonly Taste[] = ["hoch", "runter", "links", "rechts"];

/** Stand des Gamepads für die Steuerung der Perle, nach Totzone und Kennlinie. */
export interface Lage {
  /** Linker Stick: −1 links bis 1 rechts. */
  seite: number;
  /** Linker Stick: −1 zurück bis 1 vor. */
  vor: number;
  /** RT: 0 bis 1. */
  auf: number;
  /** LT: 0 bis 1. */
  ab: number;
  /** Rechter Stick waagrecht: −1 links bis 1 rechts. */
  drehen: number;
  /** Rechter Stick senkrecht: −1 zurück bis 1 vor (F01-S09/AK2, T253). */
  heben: number;
}

export const RUHE: Lage = Object.freeze({
  seite: 0,
  vor: 0,
  auf: 0,
  ab: 0,
  drehen: 0,
  heben: 0,
});

export interface Kennwerte {
  /** Auslenkung (0 bis 1), unter der nichts geschieht. */
  totzone: number;
  /** Exponent der Kennlinie: 1 gleichmäßig, größer feiner um die Mitte. */
  kennlinie: number;
}

/** Abzüge ruhen bei 0; eine kleine feste Schwelle fängt Rauschen ab. */
export const ABZUG_SCHWELLE = 0.05;

/** Auslenkung des linken Sticks, ab der er im Menü als Richtung zählt. */
export const RICHTUNG_SCHWELLE = 0.6;

/**
 * Neuskalierung eines Betrags hinter der Totzone und Kennlinie: 0 bis zur
 * Totzone, danach stetig von 0 auf 1. Ohne Neuskalierung spränge der Schub an
 * der Grenze der Totzone von 0 auf deren Wert.
 */
export function betrag(b: number, totzone: number, kennlinie: number): number {
  const t = Math.min(Math.max(totzone, 0), 0.95);
  if (!Number.isFinite(b) || b <= t) return 0;
  const r = Math.min((b - t) / (1 - t), 1);
  return Math.pow(r, Math.max(kennlinie, 1));
}

/**
 * Stick mit kreisförmiger Totzone: Die Richtung bleibt, der Betrag läuft
 * durch `betrag`. Kreisförmig statt je Achse, damit schräge Auslenkungen
 * nicht in Achsrichtung einrasten (F01-S09/AK1, AK3).
 */
export function stick(x: number, y: number, w: Kennwerte): { x: number; y: number } {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0, y: 0 };
  const l = Math.hypot(x, y);
  const b = betrag(l, w.totzone, w.kennlinie);
  if (b === 0) return { x: 0, y: 0 };
  return { x: (x / l) * b, y: (y / l) * b };
}

/** Eine Achse mit Totzone und Kennlinie, Vorzeichen bleibt. */
export function achse(v: number, w: Kennwerte): number {
  if (!Number.isFinite(v)) return 0;
  return Math.sign(v) * betrag(Math.abs(v), w.totzone, w.kennlinie);
}

/** Das Nötige eines Gamepads aus Sicht des Spiels (Teilmenge der Browser-Schnittstelle). */
export interface PadDaten {
  readonly connected: boolean;
  readonly mapping: string;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  /** Vibration, falls das Gerät sie anbietet (Chromium: „dual-rumble“). */
  readonly vibrationActuator?: {
    playEffect?: (art: "dual-rumble", werte: Ruetteln) => Promise<unknown>;
  } | null;
}

/** Werte eines Rüttelns: Dauer in ms, Stärke der Motoren 0 bis 1. */
export interface Ruetteln {
  duration: number;
  strongMagnitude: number;
  weakMagnitude: number;
}

/**
 * Rückmeldung je Ereignis der Muscheln (F01-S09/AK9): leicht beim Öffnen,
 * deutlicher beim Paar, am stärksten bei der Lösung. Ein Fehlgriff rüttelt
 * nicht; das Spiel ist ruhig und bestraft nicht (Vision).
 */
export function ruettelnFuer(art: string): Ruetteln | null {
  if (art === "geoeffnet")
    return { duration: 60, strongMagnitude: 0, weakMagnitude: 0.3 };
  if (art === "paar") return { duration: 140, strongMagnitude: 0.25, weakMagnitude: 0.5 };
  if (art === "geloest")
    return { duration: 350, strongMagnitude: 0.5, weakMagnitude: 0.6 };
  return null;
}

const knopfWert = (p: PadDaten, i: number): number => {
  const v = p.buttons[i]?.value ?? 0;
  return Number.isFinite(v) ? Math.min(Math.max(v, 0), 1) : 0;
};
const gedrueckt = (p: PadDaten, i: number): boolean => p.buttons[i]?.pressed === true;
const achsWert = (p: PadDaten, i: number): number => {
  const v = p.axes[i] ?? 0;
  return Number.isFinite(v) ? Math.min(Math.max(v, -1), 1) : 0;
};

/** −0 als 0, damit eine Lage in Ruhe gleich `RUHE` ist. */
const nichtNull = (v: number): number => (v === 0 ? 0 : v);

/**
 * Steuerung der Perle aus einem Gamepad mit Standardbelegung. Auf- und
 * Abtauchen kommen von den belegten Tasten: ein Abzug stufenlos, ein Knopf
 * mit vollem Schub (F01-S10/AK5).
 */
export function lageAus(p: PadDaten, w: Kennwerte, b: Padbelegung = STANDARD_PAD): Lage {
  const [bx, by, sx, sy] = b.sticksTauschen ? [2, 3, 0, 1] : [0, 1, 2, 3];
  const l = stick(achsWert(p, bx), achsWert(p, by), w);
  const abzug = (i: number) => betrag(knopfWert(p, i), ABZUG_SCHWELLE, w.kennlinie);
  return {
    seite: l.x,
    // Standardbelegung: Stick nach vorn ergibt negative Werte.
    vor: l.y === 0 ? 0 : -l.y,
    auf: abzug(b.auf),
    ab: abzug(b.ab),
    // Je Achse eine eigene Totzone statt einer kreisförmigen: Wer nur dreht
    // und den Stick dabei leicht schräg hält, soll den Blick nicht heben.
    drehen: achse(achsWert(p, sx), w),
    heben: nichtNull(-achse(achsWert(p, sy), w)),
  };
}

/**
 * Gedrückte Tasten; Richtungen vom Steuerkreuz oder vom deutlich
 * ausgelenkten linken Stick. Der linke Stick wählt im Menü auch bei
 * getauschten Sticks, wie das Steuerkreuz daneben.
 */
export function tastenAus(p: PadDaten, b: Padbelegung = STANDARD_PAD): Set<Taste> {
  const t = new Set<Taste>();
  if (gedrueckt(p, KNOEPFE.a)) t.add("a");
  if (gedrueckt(p, KNOEPFE.b)) t.add("b");
  if (gedrueckt(p, b.hilfe)) t.add("ansicht");
  if (gedrueckt(p, KNOEPFE.menue)) t.add("menue");
  const x = achsWert(p, 0);
  const y = achsWert(p, 1);
  // Nur die stärkere Achse des Sticks zählt, damit eine schräge Auslenkung
  // nicht zwei Richtungen zugleich meldet.
  const waagrecht = Math.abs(x) >= Math.abs(y);
  if (gedrueckt(p, KNOEPFE.hoch) || (!waagrecht && y <= -RICHTUNG_SCHWELLE))
    t.add("hoch");
  if (gedrueckt(p, KNOEPFE.runter) || (!waagrecht && y >= RICHTUNG_SCHWELLE))
    t.add("runter");
  if (gedrueckt(p, KNOEPFE.links) || (waagrecht && x <= -RICHTUNG_SCHWELLE))
    t.add("links");
  if (gedrueckt(p, KNOEPFE.rechts) || (waagrecht && x >= RICHTUNG_SCHWELLE))
    t.add("rechts");
  return t;
}

/**
 * Lage ohne Auf- und Abtauchen von Tasten, die bis zum Loslassen gesperrt
 * sind (Befund N6 der Prüfung Phase 15).
 */
export function ohneGesperrte(
  l: Lage,
  b: Padbelegung,
  gesperrt: ReadonlySet<number>,
): Lage {
  if (!gesperrt.has(b.auf) && !gesperrt.has(b.ab)) return l;
  return {
    ...l,
    auf: gesperrt.has(b.auf) ? 0 : l.auf,
    ab: gesperrt.has(b.ab) ? 0 : l.ab,
  };
}

/** Nummern aller gedrückten Tasten. */
export function gedrueckteKnoepfe(p: PadDaten): Set<number> {
  const s = new Set<number>();
  p.buttons.forEach((k, i) => {
    if (k?.pressed === true) s.add(i);
  });
  return s;
}

/** Tasten, die seit dem vorigen Stand neu gedrückt sind, aufsteigend. */
export function neueKnoepfe(
  vorher: ReadonlySet<number>,
  jetzt: ReadonlySet<number>,
): number[] {
  return [...jetzt].filter((k) => !vorher.has(k)).sort((a, b) => a - b);
}

/** Pause vor der ersten Wiederholung einer gehaltenen Richtung und Abstand danach, ms. */
export const WIEDERHOLUNG = { erste: 400, danach: 130 } as const;

/**
 * Tastenflanken: meldet jede Taste beim Drücken einmal, gehaltene
 * Richtungen danach wiederholt (Menüs, F01-S09/AK4). Eine Taste, die beim
 * ersten Stand schon gedrückt ist, zählt erst nach dem Loslassen: Sonst
 * löste das Drücken, mit dem sich ein Gamepad beim Browser anmeldet, gleich
 * eine Wirkung aus.
 */
export class Flanken {
  private vorher: Set<Taste> | null = null;
  private readonly faellig = new Map<Taste, number>();

  /** Neuer Stand zur Zeit `t` (ms); liefert die zu meldenden Tasten. */
  stand(jetzt: ReadonlySet<Taste>, t: number): Taste[] {
    const vorher = this.vorher;
    this.vorher = new Set(jetzt);
    if (vorher === null) {
      for (const k of jetzt) this.faellig.set(k, Infinity);
      return [];
    }
    const melden: Taste[] = [];
    for (const k of [...this.faellig.keys()]) if (!jetzt.has(k)) this.faellig.delete(k);
    for (const k of jetzt) {
      if (!vorher.has(k)) {
        melden.push(k);
        this.faellig.set(k, RICHTUNGEN.includes(k) ? t + WIEDERHOLUNG.erste : Infinity);
      } else if (t >= (this.faellig.get(k) ?? Infinity)) {
        melden.push(k);
        this.faellig.set(k, t + WIEDERHOLUNG.danach);
      }
    }
    return melden;
  }

  /** Vergisst alle Stände, etwa nach dem Trennen des Gamepads. */
  zuruecksetzen(): void {
    this.vorher = null;
    this.faellig.clear();
  }
}

/** Erstes verbundenes Gamepad mit Standardbelegung; daneben, ob ein fremdes da ist. */
export function waehle(pads: readonly (PadDaten | null)[]): {
  pad: PadDaten | null;
  fremd: boolean;
} {
  let fremd = false;
  for (const p of pads) {
    if (!p || !p.connected) continue;
    if (p.mapping === "standard") return { pad: p, fremd: false };
    fremd = true;
  }
  return { pad: null, fremd };
}

/**
 * Fragt das Gamepad je Bild ab und meldet Stand, Tasten und Verbindung. Ohne
 * Gamepad-Schnittstelle oder bei gesperrtem Zugriff bleibt alles in Ruhe.
 */
export class Gamepad {
  lage: Lage = RUHE;
  /** Ein Gamepad mit Standardbelegung ist verbunden. */
  verbunden = false;
  /** Ein Gamepad ohne Standardbelegung ist verbunden und wird nicht genutzt. */
  fremd = false;
  /** Meldet eine Taste; true zurück, wenn sie Menü oder Tafel galt. */
  beiTaste: (t: Taste) => boolean | void = () => {};
  beiVerbindung: (verbunden: boolean) => void = () => {};
  /** Eigene Belegung (F01-S10/AK5). */
  belegung: Padbelegung = STANDARD_PAD;
  private readonly flanken = new Flanken();
  private pad: PadDaten | null = null;
  /** Tasten des vorigen Stands, für das Abfangen beim Belegen. */
  private vorherKnoepfe: ReadonlySet<number> = new Set();
  /** Wartet auf die nächste neu gedrückte Taste (Belegen, F01-S10/AK5). */
  private fang: ((knopf: number) => void) | null = null;
  /**
   * Tasten, die gerade als A oder B in Menü oder Tafel gewirkt haben. Sind
   * sie zum Auf- oder Abtauchen belegt, wirken sie dafür erst nach dem
   * Loslassen: Ein Start mit A lässt die Perle nicht steigen (Befund N6 der
   * Prüfung Phase 15).
   */
  private bisLos = new Set<number>();

  /**
   * Fängt die nächste neu gedrückte Taste ab und meldet sie statt einer
   * Wirkung; null beendet das Abfangen. Eine danach noch gehaltene Taste
   * wirkt erst nach dem Loslassen, wie beim Anmelden des Gamepads.
   */
  fange(wenn: ((knopf: number) => void) | null): void {
    this.fang = wenn;
    this.flanken.zuruecksetzen();
  }

  constructor(private readonly kennwerte: () => Kennwerte) {}

  /**
   * Lässt das Gamepad rütteln, wenn es das kann; true, wenn ein Rütteln
   * angefordert wurde. Fehler des Browsers bleiben ohne Folgen.
   */
  ruetteln(r: Ruetteln): boolean {
    const wirkt = this.pad?.vibrationActuator?.playEffect;
    if (!wirkt) return false;
    try {
      Promise.resolve(wirkt.call(this.pad!.vibrationActuator, "dual-rumble", r)).catch(
        () => {},
      );
      return true;
    } catch {
      return false;
    }
  }

  /** Liest den aktuellen Stand; `t` in Millisekunden (performance.now). */
  abfragen(t: number): void {
    let pads: readonly (PadDaten | null)[] = [];
    try {
      pads = (navigator.getGamepads?.() ?? []) as readonly (PadDaten | null)[];
    } catch {
      // Gesperrt, etwa durch eine Berechtigungsregel: wie ohne Gamepad.
    }
    const { pad, fremd } = waehle(pads);
    this.pad = pad;
    this.fremd = fremd;
    const verbunden = pad !== null;
    if (verbunden !== this.verbunden) {
      this.verbunden = verbunden;
      this.flanken.zuruecksetzen();
      this.vorherKnoepfe = new Set();
      this.bisLos.clear();
      if (!verbunden) this.lage = RUHE;
      this.beiVerbindung(verbunden);
    }
    if (!pad) return;
    const knoepfe = gedrueckteKnoepfe(pad);
    for (const k of this.bisLos) if (!knoepfe.has(k)) this.bisLos.delete(k);
    this.lage = ohneGesperrte(
      lageAus(pad, this.kennwerte(), this.belegung),
      this.belegung,
      this.bisLos,
    );
    const neu = neueKnoepfe(this.vorherKnoepfe, knoepfe);
    this.vorherKnoepfe = knoepfe;
    if (this.fang) {
      const wenn = this.fang;
      if (neu.length > 0) {
        this.fange(null);
        wenn(neu[0]!);
      }
      return;
    }
    for (const k of this.flanken.stand(tastenAus(pad, this.belegung), t)) {
      const imMenue = this.beiTaste(k) === true;
      if (imMenue && k === "a") this.bisLos.add(KNOEPFE.a);
      if (imMenue && k === "b") this.bisLos.add(KNOEPFE.b);
    }
    // Schon im Bild des Drucks: Ein Start mit A ließe die Perle sonst ein
    // Bild lang steigen.
    this.lage = ohneGesperrte(this.lage, this.belegung, this.bisLos);
  }

  /**
   * Startet die Abfrage je Bild; `nachAbfrage` läuft danach im selben Bild.
   * Vor der Bildschleife des Spiels anmelden.
   */
  starte(nachAbfrage: () => void = () => {}): void {
    const schritt = (t: number) => {
      this.abfragen(t);
      nachAbfrage();
      requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
  }
}
