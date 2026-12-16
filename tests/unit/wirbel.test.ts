// Wirbel (F06-S05, T103).
import { describe, expect, it } from "vitest";
import { DEFINITIONEN, standardwerte, type Werte } from "../../src/einstellungen";
import { WirbelDarstellung } from "../../src/darstellung/wirbel";
import { bewege } from "../../src/physik/kollision";
import { beschleunige, neuePerle } from "../../src/physik/perle";
import { Takt } from "../../src/physik/takt";
import { laenge, punkt, v3, type V3 } from "../../src/physik/vektor";
import {
  tastaturbezug,
  WIRBEL_HOECHSTANTEIL,
  wirbelAn,
  wirbelprofil,
  type Wirbel,
} from "../../src/physik/wirbel";
import { hoechsteWirbelstaerke, leseKammer } from "../../src/welt/kammerformat";
import { schwierigkeit } from "../../src/welt/schwierigkeit";
import { alsWelt, PERLE_RADIUS, type Kammer } from "../../src/welt/testkammer";

type Roh = Record<string, unknown>;
const R = 4;
const HOECHST = WIRBEL_HOECHSTANTEIL * tastaturbezug(standardwerte());

/** Kammer mit einem senkrechten Wirbel um (0, 3, 0). */
function wirbelkammer(wirbel: Roh = {}, extra: Roh = {}): Kammer {
  return leseKammer(
    {
      name: "Wirbel",
      raum: [-12, 0, -12, 12, 8, 12],
      start: [-9, 3, 0],
      muscheln: [],
      wirbel: [
        { mitte: [0, 3, 0], achse: [0, 1, 0], radius: R, staerke: HOECHST, ...wirbel },
      ],
      ...extra,
    },
    "kammern/9-01-wirbel.json",
  );
}

const wb = (k: Kammer): Wirbel => k.wirbel![0]!;

/** Fährt im festen Takt mit Antrieb in Richtung `richtung`; liefert die Lage nach jedem Schritt. */
function fahre(
  k: Kammer,
  start: V3,
  sekunden: number,
  w: Werte = standardwerte(),
  antrieb: { richtung?: V3; geraet?: "tastatur" | "zeiger"; stoss?: number } = {},
  fps = 120,
  bis?: (p: V3) => boolean,
) {
  const welt = alsWelt(k);
  const z = neuePerle(start);
  const r = antrieb.richtung ?? v3();
  const stoss = antrieb.stoss ?? 0.08;
  const takt = new Takt();
  let zeit = 0;
  for (let i = 0; i < Math.round(sekunden * fps); i++) {
    takt.vorruecken(1 / fps, (h) => {
      const a =
        antrieb.geraet === "zeiger"
          ? { schub: v3(), stoss: v3(r.x * stoss, r.y * stoss, r.z * stoss) }
          : { schub: r, stoss: v3() };
      beschleunige(z, a, w, h, wirbelAn(z.pos, k.wirbel ?? [], w));
      bewege(z, PERLE_RADIUS, welt, w, h);
    });
    zeit += 1 / fps;
    if (bis?.(z.pos)) break;
  }
  return { pos: z.pos, zeit };
}

/** Randwerte der Bewegungsregler: Beschleunigung, Widerstand, Höchstgeschwindigkeit. */
function reglerstellungen(): Werte[] {
  const d = DEFINITIONEN;
  const werte = (x: { min: number; standard: number; max: number }) => [
    x.min,
    x.standard,
    x.max,
  ];
  const s: Werte[] = [];
  for (const beschleunigung of werte(d.beschleunigung))
    for (const widerstand of werte(d.widerstand))
      for (const hoechstgeschwindigkeit of werte(d.hoechstgeschwindigkeit))
        s.push({
          ...standardwerte(),
          beschleunigung,
          widerstand,
          hoechstgeschwindigkeit,
        });
  return s;
}

describe("Wirkung des Wirbels (F06-S05/AK1)", () => {
  it("Profil: null in der Mitte und am Rand, voll bei halbem Radius, ohne Sprung", () => {
    expect(wirbelprofil(0, R)).toBe(0);
    expect(wirbelprofil(R, R)).toBe(0);
    expect(wirbelprofil(R / 2, R)).toBeCloseTo(1, 12);
    // Weich: kleine Schritte ändern den Wert nur wenig, auch an den Enden.
    for (let r = 0; r < R; r += 0.01)
      expect(Math.abs(wirbelprofil(r + 0.01, R) - wirbelprofil(r, R))).toBeLessThan(0.01);
    expect(wirbelprofil(0.05, R)).toBeLessThan(0.002);
    expect(wirbelprofil(R - 0.05, R)).toBeLessThan(0.002);
  });

  it("wirkt tangential um die Achse, gegen den Uhrzeigersinn von der Achsspitze aus", () => {
    const k = wirbelkammer();
    for (const [x, z] of [
      [2, 0],
      [0, 2],
      [-1.5, 1],
      [1, -2.5],
    ] as const) {
      const p = v3(x, 3, z);
      const a = wirbelAn(p, k.wirbel!);
      const radial = v3(x, 0, z);
      expect(Math.abs(punkt(a, radial)) / (laenge(a) * laenge(radial))).toBeLessThan(
        1e-12,
      );
      // Von oben (+y) gesehen gegen den Uhrzeigersinn: (Achse × radial) · a > 0.
      expect(z * a.x - x * a.z).toBeGreaterThan(0);
    }
    // Bei halbem Radius die volle Stärke; außerhalb und in der Mitte nichts.
    expect(laenge(wirbelAn(v3(R / 2, 3, 0), k.wirbel!))).toBeCloseTo(HOECHST, 9);
    expect(laenge(wirbelAn(v3(R + 0.1, 3, 0), k.wirbel!))).toBe(0);
    expect(laenge(wirbelAn(v3(0, 5, 0), k.wirbel!))).toBe(0);
  });

  it("negative Achse dreht andersherum, waagrechte Achsen kreisen in ihrer Ebene", () => {
    const links = wirbelkammer({ achse: [0, -2, 0] });
    expect(wb(links).drehsinn).toBe(-1);
    const a = wirbelAn(v3(2, 3, 0), links.wirbel!);
    const b = wirbelAn(v3(2, 3, 0), wirbelkammer().wirbel!);
    expect(a.z).toBeCloseTo(-b.z, 12);
    const quer = wirbelkammer({ achse: [1, 0, 0], staerke: 5 });
    const c = wirbelAn(v3(0, 5, 0), quer.wirbel!);
    expect(c.x).toBe(0);
    expect(Math.abs(c.z)).toBeGreaterThan(0);
  });

  it("waagrechte Achse: Bezug mit Steigbeschleunigung, überall gegen das Wasser voran (Befund N1, Phase 7)", () => {
    // Das Wasser strömt auch senkrecht; dagegen hilft nur das Auf- und Abtauchen.
    const hoechstQuer = hoechsteWirbelstaerke("x");
    expect(hoechstQuer).toBeCloseTo(
      WIRBEL_HOECHSTANTEIL * standardwerte().steigBeschleunigung,
      12,
    );
    expect(() => wirbelkammer({ achse: [1, 0, 0], staerke: hoechstQuer + 0.01 })).toThrow(
      /wirbel\[0\]\.staerke/,
    );
    const k = wirbelkammer({ achse: [1, 0, 0], staerke: hoechstQuer });
    for (const w of reglerstellungen()) {
      for (const steigBeschleunigung of [
        DEFINITIONEN.steigBeschleunigung.min,
        DEFINITIONEN.steigBeschleunigung.standard,
        DEFINITIONEN.steigBeschleunigung.max,
      ]) {
        const werte = { ...w, steigBeschleunigung };
        // Stärkste Stelle mit senkrechter Strömung: bei halbem Radius auf der z-Achse.
        const a = wirbelAn(v3(0, 3, R / 2), k.wirbel!, werte);
        const wasser = Math.abs(a.y) / werte.widerstand;
        const tauchen = Math.min(
          werte.steigBeschleunigung / werte.widerstand,
          werte.hoechstgeschwindigkeit,
        );
        expect(wasser / tauchen).toBeLessThanOrEqual(WIRBEL_HOECHSTANTEIL + 1e-9);
      }
    }
  });

  it("mit Länge setzt die Wirkung entlang der Achse weich ein", () => {
    const k = wirbelkammer({ laenge: 4 });
    const an = (y: number) => laenge(wirbelAn(v3(2, y, 0), k.wirbel!));
    expect(an(3)).toBeCloseTo(HOECHST, 9);
    expect(an(5.1)).toBe(0);
    expect(an(4.6)).toBeGreaterThan(0);
    expect(an(4.6)).toBeLessThan(an(4.3));
  });

  it("ohne Eingabe nimmt der Wirbel die Perle ein Stück im Kreis mit und schleudert sie hinaus", () => {
    const k = wirbelkammer();
    // Bis zum Verlassen des Wirbels: gegen den Uhrzeigersinn von oben,
    // von (2, 0) aus also Richtung −z, mindestens 60 Grad weit.
    const { pos } = fahre(
      k,
      v3(2, 3, 0),
      5,
      standardwerte(),
      {},
      120,
      (p) => Math.hypot(p.x, p.z) >= R,
    );
    expect(Math.hypot(pos.x, pos.z)).toBeGreaterThanOrEqual(R);
    expect(Math.atan2(-pos.z, pos.x)).toBeGreaterThan(Math.PI / 3);
  });

  it("die Stärke folgt dem Tastaturbezug der aktuellen Regler", () => {
    const k = wirbelkammer();
    const w = { ...standardwerte(), beschleunigung: 3 };
    const a = laenge(wirbelAn(v3(R / 2, 3, 0), k.wirbel!, w));
    expect(a).toBeCloseTo(WIRBEL_HOECHSTANTEIL * 3, 9);
  });
});

describe("Wirbel durchqueren (F06-S05/AK3)", () => {
  /** Quer durch den Wirbel: von x = −5,5 nach x > 5,5, bei z = dz. */
  function quer(w: Werte, geraet: "tastatur" | "zeiger", stoss: number, dz: number) {
    // Zeitbudget nach der Eigengeschwindigkeit der Tastatur bei diesen Reglern.
    const eigen = Math.min(w.beschleunigung / w.widerstand, w.hoechstgeschwindigkeit);
    const sekunden = Math.min(400, (4 * 11) / eigen + 5);
    return fahre(
      wirbelkammer(),
      v3(-5.5, 3, dz),
      sekunden,
      w,
      { richtung: v3(1, 0, 0), geraet, stoss },
      120,
      (p) => p.x > 5.5,
    );
  }

  it("mit der Tastatur bei jeder Reglerstellung, durch die Mitte und seitlich versetzt", () => {
    for (const w of reglerstellungen())
      for (const dz of [0, -2, 2]) {
        const { pos } = quer(w, "tastatur", 0, dz);
        expect(
          pos.x,
          `Beschl. ${w.beschleunigung}, Widerst. ${w.widerstand}, Höchstg. ${w.hoechstgeschwindigkeit}, z ${dz}`,
        ).toBeGreaterThan(5.5);
      }
  });

  it("mit Maus und Trackball: gewöhnliches und schnelles Rollen", () => {
    for (const stoss of [0.08, 1000])
      for (const dz of [0, -2, 2]) {
        const { pos } = quer(standardwerte(), "zeiger", stoss, dz);
        expect(pos.x, `Stoß ${stoss}, z ${dz}`).toBeGreaterThan(5.5);
      }
  });

  it("an jeder Stelle fließt das Wasser langsamer, als die Tastatur schwimmt, bei jeder Reglerstellung", () => {
    const k = wirbelkammer();
    for (const w of reglerstellungen()) {
      // Wassergeschwindigkeit an der stärksten Stelle: Beschleunigung durch Widerstand.
      const wasser = laenge(wirbelAn(v3(R / 2, 3, 0), k.wirbel!, w)) / w.widerstand;
      const tastatur = Math.min(
        w.beschleunigung / w.widerstand,
        w.hoechstgeschwindigkeit,
      );
      expect(wasser / tastatur).toBeCloseTo(WIRBEL_HOECHSTANTEIL, 9);
    }
  });

  /** Weg gegen das Wasser an der stärksten Stelle: Start bei (R/2, 0), Schub nach +z. */
  function gegenDasWasser(k: Kammer) {
    return fahre(k, v3(R / 2, 3, 0), 1, standardwerte(), { richtung: v3(0, 0, 1) }).pos.z;
  }

  it("gegen das Wasser kommt die Tastatur an der stärksten Stelle voran", () => {
    expect(gegenDasWasser(wirbelkammer())).toBeGreaterThan(0.3);
  });

  it("Gegenprobe: ein Wirbel über dem Höchstanteil drückt die Tastatur dort zurück", () => {
    // Gegenbeispiel zu ANNAHME-WIRBEL (src/welt/erreichbarkeit.ts).
    // Ohne die Grenze der Kammerprüfung: Stärke dreimal so hoch wie erlaubt.
    const k = wirbelkammer();
    const stark = { ...wb(k), staerke: 3 * HOECHST, anteil: 3 * WIRBEL_HOECHSTANTEIL };
    expect(gegenDasWasser({ ...k, wirbel: [stark] })).toBeLessThan(0);
  });

  it("gleiches Verhalten bei 30, 60 und 144 Bildern pro Sekunde", () => {
    const k = wirbelkammer();
    const x = [30, 60, 144].map(
      (fps) => fahre(k, v3(2, 3, 0), 1, standardwerte(), {}, fps).pos,
    );
    // Höchstens ein Physikschritt Unterschied durch Rundung der Zeitsumme.
    const schritt = HOECHST / standardwerte().widerstand / 120;
    for (const p of [x[0]!, x[1]!])
      expect(Math.hypot(p.x - x[2]!.x, p.z - x[2]!.z)).toBeLessThanOrEqual(
        schritt + 1e-6,
      );
  });
});

describe("Wirbel im Kammerformat (F06-S05/AK4)", () => {
  it("Mitte, Achse, Radius, Stärke und Länge", () => {
    const w = wb(wirbelkammer({ laenge: 5, staerke: 3 }));
    expect(w).toMatchObject({
      mitte: v3(0, 3, 0),
      achse: "y",
      drehsinn: 1,
      radius: R,
      staerke: 3,
      laenge: 5,
    });
    expect(w.anteil).toBeCloseTo(3 / tastaturbezug(standardwerte()), 12);
    expect(hoechsteWirbelstaerke()).toBeCloseTo(HOECHST, 12);
    expect(wb(wirbelkammer()).laenge).toBeUndefined();
  });

  it("meldet fehlerhafte Wirbel mit Feld", () => {
    const fehler = (w: Roh) => () => wirbelkammer(w);
    expect(fehler({ achse: [1, 1, 0] })).toThrow(/wirbel\[0\]\.achse muss achsparallel/);
    expect(fehler({ achse: [0, 0, 0] })).toThrow(/wirbel\[0\]\.achse muss achsparallel/);
    expect(fehler({ radius: 0 })).toThrow(/wirbel\[0\]\.radius/);
    expect(fehler({ staerke: HOECHST + 0.01 })).toThrow(
      /wirbel\[0\]\.staerke .* bis 7\.2/,
    );
    expect(fehler({ staerke: -1 })).toThrow(/wirbel\[0\]\.staerke/);
    expect(fehler({ laenge: 0 })).toThrow(/wirbel\[0\]\.laenge/);
    expect(fehler({ mitte: [0, 3] })).toThrow(/wirbel\[0\]\.mitte muss 3 Zahlen/);
  });

  it("ein Wirbel berührt weder Röhre noch Strömung noch anderen Wirbel (Befund N1, Phase 7)", () => {
    // Gegenbeispiel zu ANNAHME-WIRBEL (src/welt/erreichbarkeit.ts).
    expect(() =>
      wirbelkammer({}, { roehren: [{ von: [-8, 3, 5], nach: [8, 3, 5] }] }),
    ).toThrow(/wirbel\[0\] berührt eine Röhre/);
    expect(() =>
      wirbelkammer(
        {},
        {
          stroemungen: [
            { bereich: [3, 0, -2, 6, 8, 2], richtung: [1, 0, 0], staerke: 20 },
          ],
        },
      ),
    ).toThrow(/wirbel\[0\] berührt stroemungen\[0\]/);
    // Auch eine schwache Strömung nicht: zusammen mit dem Wirbel könnte sie die
    // Grenze „überall gegen das Wasser voran“ überschreiten.
    expect(() =>
      wirbelkammer(
        {},
        {
          stroemungen: [
            { bereich: [3, 0, -2, 6, 8, 2], richtung: [1, 0, 0], staerke: 3 },
          ],
        },
      ),
    ).toThrow(/wirbel\[0\] berührt stroemungen\[0\]/);
    // Röhre und Strömung mit Abstand sind erlaubt.
    expect(() =>
      wirbelkammer(
        {},
        {
          roehren: [{ von: [-8, 3, 7], nach: [8, 3, 7] }],
          stroemungen: [
            { bereich: [6, 0, -2, 9, 8, 2], richtung: [1, 0, 0], staerke: 3 },
          ],
        },
      ),
    ).not.toThrow();
  });
});

describe("Darstellung des Wirbels (F06-S05/AK2)", () => {
  it("Striche kreisen im Drehsinn auf ihrer Bahn, schnell bei halbem Radius", () => {
    for (const achse of [
      [0, 1, 0],
      [0, -1, 0],
    ]) {
      const k = wirbelkammer({ achse, laenge: 4 });
      const d = new WirbelDarstellung(wb(k), k.raum);
      expect(d.anzahl).toBeGreaterThanOrEqual(30);
      const pos = () =>
        (d.striche.geometry.getAttribute("position").array as Float32Array).slice();
      const vorher = pos();
      d.aktualisiere(0.05);
      const nachher = pos();
      let imSinn = 0;
      for (let i = 0; i < nachher.length; i += 6) {
        const [x0, y0, z0] = [vorher[i]!, vorher[i + 1]!, vorher[i + 2]!];
        const [x1, , z1] = [nachher[i]!, nachher[i + 1]!, nachher[i + 2]!];
        // Auf der Kreisbahn: Abstand zur Achse bleibt, innerhalb des Radius und der Länge.
        expect(Math.hypot(x1, z1)).toBeCloseTo(Math.hypot(x0, z0), 4);
        expect(Math.hypot(x1, z1)).toBeLessThan(R);
        expect(Math.abs(y0 - 3)).toBeLessThanOrEqual(2);
        // Drehsinn von oben: Kreuzprodukt der Lagen.
        if (Math.sign(z0 * x1 - x0 * z1) === wb(k).drehsinn) imSinn++;
      }
      expect(imSinn).toBeGreaterThan(0.95 * (nachher.length / 6));
      // Bahngeschwindigkeit (Winkeltempo mal Radius): schnell bei halbem
      // Radius, fast still in der Mitte und am Rand.
      const bahn = (r: number) => Math.abs(d.drehtempo(r) * r);
      expect(bahn(R / 2)).toBeGreaterThan(10 * bahn(0.1));
      expect(bahn(R / 2)).toBeGreaterThan(10 * bahn(R - 0.1));
    }
  });
});

describe("Schwierigkeitsmaß (Kammergestaltung)", () => {
  it("Wirbel zählt als Strömung, die Röhre als eigenes Element", () => {
    const leer = (extra: Roh) =>
      schwierigkeit(
        leseKammer(
          {
            name: "Maß",
            raum: [-12, 0, -12, 12, 8, 12],
            start: [-9, 3, 0],
            muscheln: [{ auf: [-9, 0, -4] }, { auf: [-6, 0, -4] }],
            ...extra,
          },
          "kammern/9-01-mass.json",
        ),
      ).elemente;
    const wirbel = {
      wirbel: [{ mitte: [0, 3, 0], achse: [0, 1, 0], radius: 3, staerke: 4 }],
    };
    const strom = {
      stroemungen: [{ bereich: [5, 0, -8, 8, 8, -5], richtung: [0, 1, 0], staerke: 3 }],
    };
    const roehre = { roehren: [{ von: [-8, 6, 8], nach: [8, 6, 8] }] };
    expect(leer({})).toBe(0);
    expect(leer(wirbel)).toBe(1);
    expect(leer({ ...wirbel, ...strom })).toBe(1);
    expect(leer(roehre)).toBe(1);
    expect(leer({ ...roehre, ...strom })).toBe(2);
  });
});
