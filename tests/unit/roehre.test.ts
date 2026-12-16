// Strömungsröhre als Einbahnweg (F06-S04, T102).
import { describe, expect, it } from "vitest";
import { DEFINITIONEN, standardwerte, type Werte } from "../../src/einstellungen";
import { RoehrenDarstellung, fassungen } from "../../src/darstellung/roehre";
import { bewege, naechsterPunkt, type Welt } from "../../src/physik/kollision";
import { beschleunige, neuePerle } from "../../src/physik/perle";
import {
  RANDZONE,
  stroemungAn,
  tiefe,
  unueberwindbarAb,
} from "../../src/physik/stroemung";
import { Takt } from "../../src/physik/takt";
import { abstand, v3, type V3 } from "../../src/physik/vektor";
import { erreichbarkeit, RASTER_FEIN, RASTER_GROB } from "../../src/welt/erreichbarkeit";
import { leseKammer } from "../../src/welt/kammerformat";
import { KAMMERN } from "../../src/welt/kammern";
import { ROEHRE_GRENZFAKTOR, ROEHRE_WAND } from "../../src/welt/roehre";
import { alsWelt, PERLE_RADIUS, type Kammer } from "../../src/welt/testkammer";

type Roh = Record<string, unknown>;

/** Kleinster Abstand von p zu einem Hindernis; 0, wenn p in einem liegt. */
function abstandZuHindernissen(welt: Welt, p: V3): number {
  return Math.min(...welt.hindernisse.map((q) => abstand(p, naechsterPunkt(q, p))));
}

/** Kammer mit einer Röhre entlang x von −6 nach 6 auf Höhe 3. */
function roehrenkammer(roehre: Roh = {}, extra: Roh = {}): Kammer {
  return leseKammer(
    {
      name: "Röhre",
      raum: [-12, 0, -6, 12, 8, 6],
      start: [-9, 3, 0],
      muscheln: [],
      roehren: [{ von: [-6, 3, 0], nach: [6, 3, 0], ...roehre }],
      ...extra,
    },
    "kammern/9-01-roehre.json",
  );
}

/**
 * Fährt im festen Physiktakt. `geraet` bestimmt den Antrieb gegen die
 * Richtung `richtung`: Tastatur als stetiger Schub, Zeiger als Stoß je
 * Schritt der Größe `stoss` (Maus, Trackball; beliebig schnelles Rollen).
 * Liefert die Endlage und die kleinste und größte x-Koordinate.
 */
function fahre(
  k: Kammer,
  start: V3,
  sekunden: number,
  w: Werte = standardwerte(),
  antrieb: { richtung?: V3; geraet?: "tastatur" | "zeiger"; stoss?: number } = {},
  fps = 120,
) {
  const welt = alsWelt(k);
  const z = neuePerle(start);
  const r = antrieb.richtung ?? v3();
  const stoss = antrieb.stoss ?? 0.08;
  const takt = new Takt();
  let xMin = Infinity;
  let xMax = -Infinity;
  for (let i = 0; i < Math.round(sekunden * fps); i++) {
    takt.vorruecken(1 / fps, (h) => {
      const a =
        antrieb.geraet === "zeiger"
          ? { schub: v3(), stoss: v3(r.x * stoss, r.y * stoss, r.z * stoss) }
          : { schub: r, stoss: v3() };
      beschleunige(z, a, w, h, stroemungAn(z.pos, k.stroemungen ?? [], w));
      bewege(z, PERLE_RADIUS, welt, w, h);
      xMin = Math.min(xMin, z.pos.x);
      xMax = Math.max(xMax, z.pos.x);
    });
  }
  return { pos: z.pos, xMin, xMax };
}

/** Randwerte der Bewegungsregler (F01-S07), dazu die Standardwerte. */
function reglerstellungen(): Werte[] {
  const d = DEFINITIONEN;
  const stellungen: Werte[] = [];
  for (const widerstand of [d.widerstand.min, d.widerstand.standard, d.widerstand.max])
    for (const hoechst of [
      d.hoechstgeschwindigkeit.min,
      d.hoechstgeschwindigkeit.standard,
      d.hoechstgeschwindigkeit.max,
    ])
      stellungen.push({
        ...standardwerte(),
        widerstand,
        hoechstgeschwindigkeit: hoechst,
        beschleunigung: d.beschleunigung.max,
        steigBeschleunigung: d.steigBeschleunigung.max,
      });
  return stellungen;
}

describe("Strömungsröhre im Kammerformat (F06-S04/AK4)", () => {
  it("erzeugt vier Wände als Hindernisse und eine Strömung mit Grenzfaktor", () => {
    const k = roehrenkammer();
    const r = k.roehren![0]!;
    expect(r.waende).toHaveLength(4);
    for (const w of r.waende) expect(k.hindernisse).toContain(w);
    expect(k.stroemungen).toContain(r.stroemung);
    expect(r.stroemung.grenzfaktor).toBe(ROEHRE_GRENZFAKTOR);
    expect(r.stroemung.richtung).toEqual(v3(1, 0, 0));
    expect(r.weite).toBe(2);
    // Außenmaß: lichte Weite plus zwei Wände.
    expect(r.aussen.max.z - r.aussen.min.z).toBeCloseTo(2 + 2 * ROEHRE_WAND, 9);
  });

  it("der Kanal ist innen frei und ringsum geschlossen", () => {
    const k = roehrenkammer();
    const welt = alsWelt(k);
    // Mittellinie frei, mit Abstand der halben Weite zu jeder Wand.
    for (let x = -6; x <= 6; x += 0.5)
      expect(abstandZuHindernissen(welt, v3(x, 3, 0))).toBeCloseTo(1, 9);
    // Seitlich, oben und unten führt kein Weg hinaus: Punkte knapp außerhalb
    // der Innenflächen liegen in einer Wand.
    for (const p of [v3(0, 3, 1.1), v3(0, 3, -1.1), v3(0, 4.1, 0), v3(0, 1.9, 0)])
      expect(abstandZuHindernissen(welt, p)).toBe(0);
  });

  it("die Strömung reicht um die Randzone über Innenflächen und Öffnungen hinaus (Gestaltungsregel T097)", () => {
    const s = roehrenkammer().roehren![0]!.stroemung;
    expect(s.bereich.min.x).toBeCloseTo(-6 - RANDZONE, 9);
    expect(s.bereich.max.x).toBeCloseTo(6 + RANDZONE, 9);
    expect(s.bereich.max.z).toBeCloseTo(1 + RANDZONE, 9);
    // Volle Wirkung an jeder Stelle, die die Perle im Kanal einnehmen kann,
    // auch genau in beiden Öffnungen.
    for (const x of [-6, -3, 0, 3, 6])
      for (const [y, z] of [
        [2.5, -0.5],
        [3.5, 0.5],
        [3, 0],
      ] as const)
        expect(tiefe(s.bereich, v3(x, y, z))).toBeCloseTo(1, 9);
  });

  it("Röhren in allen Achsen und Richtungen", () => {
    const senkrecht = leseKammer(
      {
        name: "Steigrohr",
        raum: [-6, 0, -6, 6, 12, 6],
        start: [3, 1, 0],
        muscheln: [],
        roehren: [{ von: [0, 2, 0], nach: [0, 10, 0], weite: 1.6 }],
      },
      "kammern/9-01-steigrohr.json",
    ).roehren![0]!;
    expect(senkrecht.achse).toBe("y");
    expect(senkrecht.stroemung.richtung).toEqual(v3(0, 1, 0));
    const rueckwaerts = roehrenkammer({ von: [6, 3, 0], nach: [-6, 3, 0] }).roehren![0]!;
    expect(rueckwaerts.stroemung.richtung).toEqual(v3(-1, 0, 0));
    expect(rueckwaerts.vorzeichen).toBe(-1);
  });

  it("meldet fehlerhafte Röhren mit Feld", () => {
    const fehler = (roehre: Roh) => () => roehrenkammer(roehre);
    expect(fehler({ nach: [6, 4, 0] })).toThrow(/roehren\[0\].*genau einer Koordinate/);
    expect(fehler({ nach: [-6, 3, 0] })).toThrow(/roehren\[0\].*genau einer Koordinate/);
    expect(fehler({ weite: 1.0 })).toThrow(/roehren\[0\]\.weite muss eine Zahl ab 1.2/);
    expect(fehler({ weite: "2" })).toThrow(/roehren\[0\]\.weite/);
    expect(fehler({ von: [-6, 3] })).toThrow(/roehren\[0\]\.von muss 3 Zahlen/);
    // Zu nah an der Decke (Außenmaß bis 8,4) und Öffnung direkt an der Wand.
    expect(fehler({ von: [-6, 7, 0], nach: [6, 7, 0] })).toThrow(/ragt aus dem raum/);
    expect(fehler({ nach: [11.5, 3, 0] })).toThrow(/keine Einheit frei/);
    // Genau eine Einheit vor der Öffnung ist erlaubt.
    expect(() => roehrenkammer({ nach: [11, 3, 0] })).not.toThrow();
  });

  it("weist Hindernis oder Tor vor einer Öffnung, Kreuzungen und freie Strömung in der Röhre ab (Befund M1, Phase 7)", () => {
    const fehler =
      (extra: Roh, roehre: Roh = {}) =>
      () =>
        roehrenkammer(roehre, extra);
    expect(fehler({ hindernisse: [[6.5, 2, -1, 7, 4, 1]] })).toThrow(
      /roehren\[0\]: vor der Öffnung „nach“ steht ein Hindernis oder Tor/,
    );
    expect(fehler({ hindernisse: [[-7, 2.5, -0.5, -6.5, 3.5, 0.5]] })).toThrow(
      /vor der Öffnung „von“/,
    );
    expect(
      fehler({
        tore: [{ bereich: [6.2, 2, -1, 6.6, 4, 1] }],
        schalter: [{ auf: [-9, 0, 3], tor: 0 }],
      }),
    ).toThrow(/vor der Öffnung „nach“ steht ein Hindernis oder Tor/);
    expect(
      fehler({
        roehren: [
          { von: [-6, 3, 0], nach: [6, 3, 0] },
          { von: [0, 3, -5], nach: [0, 3, 5] },
        ],
      }),
    ).toThrow(/roehren\[0\] berührt roehren\[1\]/);
    expect(
      fehler({
        stroemungen: [
          { bereich: [-2, 2, -1, 2, 4, 1], richtung: [-1, 0, 0], staerke: 5 },
        ],
      }),
    ).toThrow(/roehren\[0\] wird von stroemungen\[0\] überlagert/);
    // Ein Hindernis neben der Öffnung, außerhalb des Kanalquerschnitts, bleibt erlaubt.
    expect(() =>
      roehrenkammer({}, { hindernisse: [[6.5, 0, 2, 7, 4, 3]] }),
    ).not.toThrow();
  });

  it("Kammern ohne Röhren bleiben unverändert", () => {
    const k = leseKammer(
      { name: "Leer", raum: [-5, 0, -5, 5, 5, 5], start: [0, 1, 0], muscheln: [] },
      "kammern/9-01-leer.json",
    );
    expect(k.roehren).toBeUndefined();
    expect(k.hindernisse).toEqual([]);
  });
});

describe("Strömungsröhre trägt in einer Richtung (F06-S04/AK1)", () => {
  it("trägt die Perle ohne Eingabe von vor dem Eingang durch die Röhre hinaus", () => {
    const k = roehrenkammer();
    // Start knapp im Sog vor dem Eingang (Randzone ab x = −6,8).
    const { pos } = fahre(k, v3(-6.6, 3, 0), 3);
    expect(pos.x).toBeGreaterThan(6.5);
  });

  it("auch wer in der Röhre gegensteuert, wird hinausgetragen", () => {
    const k = roehrenkammer();
    for (const geraet of ["tastatur", "zeiger"] as const) {
      const { pos } = fahre(k, v3(0, 3, 0), 3, standardwerte(), {
        richtung: v3(-1, 0, 0),
        geraet,
        stoss: 1000,
      });
      expect(pos.x, geraet).toBeGreaterThan(6);
    }
  });

  it("gegen den Strom kommt die Perle mit keinem Eingabegerät und bei keiner Reglerstellung in die Röhre", () => {
    const k = roehrenkammer();
    for (const w of reglerstellungen()) {
      for (const [geraet, stoss] of [
        ["tastatur", 0],
        ["zeiger", 0.08],
        ["zeiger", 1000],
      ] as const) {
        const { xMin } = fahre(k, v3(7.5, 3, 0), 4, w, {
          richtung: v3(-1, 0, 0),
          geraet,
          stoss,
        });
        const wo = `${geraet} ${stoss}, Widerstand ${w.widerstand}, Höchstgeschw. ${w.hoechstgeschwindigkeit}`;
        // Die Perle bleibt vor der Öffnung, ihr Mittelpunkt erreicht x = 6 nicht.
        expect(xMin, wo).toBeGreaterThan(6);
      }
    }
  });

  it("Gegenprobe: mit fester Stärke statt Grenzfaktor wäre die Röhre bei hoher Höchstgeschwindigkeit überwindbar", () => {
    const k = roehrenkammer();
    const s = k.roehren![0]!.stroemung;
    const fest = { ...k, stroemungen: [{ ...s, grenzfaktor: undefined }] };
    const w = { ...standardwerte(), hoechstgeschwindigkeit: 40 };
    expect(unueberwindbarAb(w)).toBeGreaterThan(s.staerke);
    const { xMin } = fahre(fest, v3(7.5, 3, 0), 4, w, {
      richtung: v3(-1, 0, 0),
      geraet: "zeiger",
      stoss: 1000,
    });
    expect(xMin).toBeLessThan(0);
  });

  it("gleiches Verhalten bei 30, 60 und 144 Bildern pro Sekunde", () => {
    const k = roehrenkammer();
    const x = [30, 60, 144].map(
      (fps) => fahre(k, v3(-6.6, 3, 0), 1, standardwerte(), {}, fps).pos.x,
    );
    // Die Physik rechnet im festen Takt; je nach Bildrate fällt durch
    // Rundung der Zeitsumme höchstens ein Schritt mehr oder weniger an. In der
    // Röhre ist die Perle schnell, ein Schritt ist bis zu u·h weit.
    const w = standardwerte();
    const schritt = (ROEHRE_GRENZFAKTOR * w.hoechstgeschwindigkeit) / 120;
    expect(Math.abs(x[0]! - x[2]!)).toBeLessThanOrEqual(schritt + 1e-6);
    expect(Math.abs(x[1]! - x[2]!)).toBeLessThanOrEqual(schritt + 1e-6);
    // Ohne den Rundungsschritt wäre der Weg gleich: dieselbe Schrittzahl, dieselbe Lage.
    expect(fahre(k, v3(-6.6, 3, 0), 0.5, w, {}, 40).pos.x).toBeCloseTo(
      fahre(k, v3(-6.6, 3, 0), 0.5, w, {}, 120).pos.x,
      9,
    );
  });

  it("eine senkrechte Röhre trägt die Perle nach oben", () => {
    const k = leseKammer(
      {
        name: "Steigrohr",
        raum: [-6, 0, -6, 6, 14, 6],
        start: [0, 1, 0],
        muscheln: [],
        roehren: [{ von: [0, 2, 0], nach: [0, 10, 0] }],
      },
      "kammern/9-01-steigrohr.json",
    );
    const welt = alsWelt(k);
    // Start knapp im Sog unter der unteren Öffnung (Randzone ab y = 1,2).
    const z = neuePerle(v3(0, 1.4, 0));
    const w = standardwerte();
    for (let i = 0; i < 360; i++) {
      beschleunige(
        z,
        { schub: v3(), stoss: v3() },
        w,
        1 / 120,
        stroemungAn(z.pos, k.stroemungen!, w),
      );
      bewege(z, PERLE_RADIUS, welt, w, 1 / 120);
    }
    expect(z.pos.y).toBeGreaterThan(10);
  });
});

/**
 * Zwei Hälften, getrennt durch eine Wand bei x = 0; die einzige Verbindung
 * ist eine Röhre von x = −4 nach 4 (oder umgekehrt). Mit `rueckweg` gibt es
 * zusätzlich eine offene Lücke in der Wand bei z 3,5 bis 5.
 */
function zweiHaelften(richtung: 1 | -1, rueckweg: boolean, start = [-8, 3, 0]): Kammer {
  return leseKammer(
    {
      name: "Zwei Hälften",
      raum: [-10, 0, -6, 10, 8, 6],
      start,
      hindernisse: [
        // Wand mit einer Öffnung genau im Außenmaß der Röhre (y 1,6 bis 4,4; z −1,4 bis 1,4).
        [-0.3, 0, -6, 0.3, 8, -1.4],
        [-0.3, 0, 1.4, 0.3, 8, rueckweg ? 3.5 : 6],
        ...(rueckweg ? [[-0.3, 0, 5, 0.3, 8, 6]] : []),
        [-0.3, 0, -1.4, 0.3, 1.6, 1.4],
        [-0.3, 4.4, -1.4, 0.3, 8, 1.4],
      ],
      roehren: [{ von: [-4 * richtung, 3, 0], nach: [4 * richtung, 3, 0] }],
      muscheln: [{ auf: [-7, 0, -4] }, { auf: [7, 0, -4] }],
    },
    "kammern/9-01-haelften.json",
  );
}

/**
 * Belegkammern des Prüfers (Prüfung Phase 7, H1 und H2): Hauptraum x < 0,
 * Raum P (x 0,4 bis 9,6), aus dem nur eine Röhre in den Raum Q (x > 10) ohne
 * Rückweg führt. `spalt`: Die Wand zwischen Hauptraum und P hat nur einen
 * engen Spalt von 1,3. `wandmuscheln`: Beide Muscheln sitzen an der Wand
 * zwischen P und Q (Dicke `wand`), auf der Seite von P.
 *
 * Abweichung vom Beleg des Prüfers: Dort war die Wand 0,4 dick. Eine
 * Wandmuschel ragt mit ihrem Berührkörper 1,0 aus der Wand (Einsatz 0,3 plus
 * Radius 0,7), reicht also bis an die Rückseite einer 0,4 dicken Wand; die
 * Perle berührt sie dann im Spiel tatsächlich von Q aus. Die Falle besteht
 * erst ab einer dickeren Wand. Seit T131 verlangt das Kammerformat für
 * Wandmuscheln eine Wand ab 1,0 Dicke; die Belegkammer nutzt 1,0.
 */
function falle(spalt: boolean, wandmuscheln: boolean, wand = 1): Kammer {
  const w = 9.6 + wand;
  return leseKammer(
    {
      name: "Falle",
      raum: [-10, 0, -6, 20, 6, 6],
      start: [-6, 2, 0],
      hindernisse: [
        ...(spalt
          ? [
              [0, 0, -6, 0.4, 6, 2.1],
              [0, 0, 3.4, 0.4, 6, 6],
            ]
          : [
              [0, 0, -6, 0.4, 6, -1],
              [0, 0, 1, 0.4, 6, 6],
            ]),
        [9.6, 0, -6, w, 6, -1.4],
        [9.6, 0, 1.4, w, 6, 6],
        [9.6, 0, -1.4, w, 1.6, 1.4],
        [9.6, 4.4, -1.4, w, 6, 1.4],
      ],
      roehren: [{ von: [6, 3, 0], nach: [13, 3, 0] }],
      muscheln: wandmuscheln
        ? [
            { wand: [9.6, 2, -4], richtung: [-1, 0, 0] },
            { wand: [9.6, 2, 4], richtung: [-1, 0, 0] },
          ]
        : [{ auf: [-7, 0, -4] }, { auf: [-7, 0, 4] }],
    },
    "kammern/9-01-falle.json",
  );
}

describe("Aussperrprüfung: Belegfälle der Prüfung Phase 7", () => {
  it("H1: eine Muschel an der Wand zur Falle zählt nicht als von der Falle aus erreichbar", () => {
    for (const s of [RASTER_GROB, RASTER_FEIN])
      expect(erreichbarkeit(falle(false, true), s).aussperrungen, `Raster ${s}`).toBe(2);
    expect(erreichbarkeit(falle(false, true)).aussperrungen).toBe(2);
  });

  it("an einer 0,4 dicken Wand wäre die Muschel von hinten berührbar; das Format weist sie ab", () => {
    // Der Berührkörper reicht bis an die Rückseite (T131, Befunde M2 und N12, Phase 8).
    expect(() => falle(false, true, 0.4)).toThrow(/muscheln\[0\]: Träger nur 0.40 dick/);
  });

  it("H2: hinter einem engen Spalt wird die Falle auch ohne Angabe des Rasters erkannt", () => {
    const e = erreichbarkeit(falle(true, false));
    expect(e.muscheln).toEqual([]);
    expect(e.aussperrungen).toBe(2);
  });
});

describe("Lösbarkeit mit Röhren (F06-S04/AK3)", () => {
  it("die Röhre trägt hinüber; ohne Rückweg meldet die Prüfung das Aussperren", () => {
    const e = erreichbarkeit(zweiHaelften(1, false));
    expect(e.muscheln).toEqual([]);
    expect(e.aussperrungen).toBe(1);
  });

  it("mit Rückweg kein Aussperren", () => {
    const e = erreichbarkeit(zweiHaelften(1, true));
    expect(e.muscheln).toEqual([]);
    expect(e.aussperrungen).toBe(0);
  });

  it("gegen die Röhre ist die andere Hälfte unerreichbar", () => {
    expect(erreichbarkeit(zweiHaelften(-1, false)).muscheln).toEqual([1]);
  });

  it("die Physik bestätigt die Prüfung: ohne Rückweg kommt die Perle nicht zurück", () => {
    const k = zweiHaelften(1, false);
    // Hinüber getragen, dann mit voller Kraft zurück gegen die Röhre.
    const { pos } = fahre(k, v3(-4.6, 3, 0), 3);
    expect(pos.x).toBeGreaterThan(4);
    const zurueck = fahre(k, v3(5, 3, 0), 4, standardwerte(), {
      richtung: v3(-1, 0, 0),
      geraet: "zeiger",
      stoss: 1000,
    });
    expect(zurueck.xMin).toBeGreaterThan(4);
  });
});

describe("Darstellung der Röhre (F06-S04/AK2)", () => {
  it("Fassungen an beiden Öffnungen und in regelmäßigen Abständen", () => {
    expect(fassungen(-6, 6)).toEqual(
      [-6, -3.6, -1.2, 1.2, 3.6, 6].map((x) => expect.closeTo(x, 9)),
    );
    expect(fassungen(0, 1)).toEqual([0, 1]);
  });

  it("Pfeilwinkel auf allen vier Seiten zeigen in Fließrichtung, Striche ziehen nur im Kanal", () => {
    for (const vorzeichen of [1, -1] as const) {
      const r = roehrenkammer({
        von: [-6 * vorzeichen, 3, 0],
        nach: [6 * vorzeichen, 3, 0],
      }).roehren![0]!;
      const d = new RoehrenDarstellung(r);
      expect(d.anzahlFassungen).toBe(6);
      // Je Abschnitt zwischen zwei Fassungen ein Pfeil auf jeder Seite.
      expect(d.anzahlPfeile).toBe(5 * 4);
      // Die Spitze eines Pfeils liegt in Fließrichtung vor seinen Enden.
      const pfeile = d.gruppe.children.at(-2) as import("three").LineSegments;
      const p = pfeile.geometry.getAttribute("position");
      expect(Math.sign(p.getX(1) - p.getX(0))).toBe(vorzeichen);
      // Striche bleiben im Inneren und ziehen mit dem Strom.
      const vorher = (
        d.striche.striche.geometry.getAttribute("position").array as Float32Array
      ).slice();
      d.aktualisiere(0.05);
      const nachher = d.striche.striche.geometry.getAttribute("position")
        .array as Float32Array;
      let mitStrom = 0;
      for (let i = 0; i < nachher.length; i += 6) {
        const y = nachher[i + 1]!;
        const z = nachher[i + 2]!;
        expect(y).toBeGreaterThanOrEqual(r.innen.min.y);
        expect(y).toBeLessThanOrEqual(r.innen.max.y);
        expect(Math.abs(z)).toBeLessThanOrEqual(1);
        if (Math.sign(nachher[i]! - vorher[i]!) === vorzeichen) mitStrom++;
      }
      // Bis auf Striche, die am Ende umklappen, ziehen alle mit dem Strom.
      expect(mitStrom).toBeGreaterThan(0.9 * (nachher.length / 6));
      expect(d.striche.anzahl).toBeGreaterThan(60);
    }
  });
});

describe("Strichtempo folgt den Reglern (Befund N3, Phase 7)", () => {
  /** Weg eines Strichs in 0,05 s, gemessen am ersten Strich, der nicht umklappt. */
  function weg(w?: Werte) {
    const d = new RoehrenDarstellung(roehrenkammer().roehren![0]!);
    const pos = () =>
      (d.striche.striche.geometry.getAttribute("position").array as Float32Array).slice();
    const vorher = pos();
    d.aktualisiere(0.05, w);
    const nachher = pos();
    const wege: number[] = [];
    for (let i = 0; i < nachher.length; i += 6) {
      const s = nachher[i]! - vorher[i]!;
      if (s > 0) wege.push(s);
    }
    return Math.max(...wege);
  }

  it("Röhre: bei Höchstgeschwindigkeit 40 ziehen die Striche schneller als bei Standardwerten", () => {
    const standard = weg(standardwerte());
    expect(weg()).toBeCloseTo(standard, 6);
    // Schneller, aber höchstens bis zur Lesbarkeitsgrenze der Striche von 8 E/s
    // (teilchentempo): Darüber flackerten sie nur noch.
    const schnell = weg({ ...standardwerte(), hoechstgeschwindigkeit: 40 });
    expect(schnell).toBeGreaterThan(1.1 * standard);
    expect(schnell).toBeCloseTo(8 * 0.05, 4);
  });
});

describe("Röhren in den Kammern von Kapitel 2 (T105)", () => {
  /** Lässt die Perle ohne Eingabe treiben, mit Röhren, Strömungen und Wirbeln der Kammer. */
  function treibe(k: Kammer, start: V3, sekunden: number) {
    const welt = alsWelt(k);
    const z = neuePerle(start);
    const w = standardwerte();
    for (let i = 0; i < sekunden * 120; i++) {
      const a = stroemungAn(z.pos, k.stroemungen ?? [], w);
      beschleunige(z, { schub: v3(), stoss: v3() }, w, 1 / 120, a);
      bewege(z, PERLE_RADIUS, welt, w, 1 / 120);
    }
    return z.pos;
  }
  const kammer = (kennung: string) => KAMMERN.find((k) => k.kennung === kennung)!;

  it("Kammer der Röhre: die Röhre trägt durch die Mittelwand nach hinten", () => {
    expect(treibe(kammer("roehre"), v3(-8, 3, 2.6), 4).z).toBeLessThan(-6.5);
  });

  it("Kammer der Kanäle: hinauf aufs Oberdeck und über die zweite Röhre wieder hinunter", () => {
    const oben = treibe(kammer("kanaele"), v3(-10, 1.4, -10), 4);
    expect(oben.y).toBeGreaterThan(7.5);
    const unten = treibe(kammer("kanaele"), v3(10, 10.6, -10), 4);
    expect(unten.y).toBeLessThan(7);
  });

  it("Kammer der Strömungsfelder: waagrechte Röhre nach hinten, steigende aufs Oberdeck", () => {
    expect(treibe(kammer("stroemungsfelder"), v3(4, 3, -1.4), 4).z).toBeLessThan(-6);
    expect(treibe(kammer("stroemungsfelder"), v3(-9, 1.4, -14), 4).y).toBeGreaterThan(
      8.5,
    );
  });
});
