import { describe, expect, it } from "vitest";
import { standardwerte } from "../../src/einstellungen";
import { bewege } from "../../src/physik/kollision";
import { neuePerle } from "../../src/physik/perle";
import { v3 } from "../../src/physik/vektor";
import { erreichbarkeit } from "../../src/welt/erreichbarkeit";
import { HOECHSTE_TORZAHL, Kammerfehler, leseKammer } from "../../src/welt/kammerformat";
import { alsWelt, PERLE_RADIUS, SCHALTER_RADIUS } from "../../src/welt/testkammer";

/** Wand quer zur Kammer bei z mit einer Türöffnung x −1..1, y 0..3. */
const wandMitTuer = (z: number) => [
  [-6, 0, z - 0.3, -1, 6, z + 0.3],
  [1, 0, z - 0.3, 6, 6, z + 0.3],
  [-1, 3, z - 0.3, 1, 6, z + 0.3],
];
const tuer = (z: number) => ({ bereich: [-1, 0, z - 0.3, 1, 3, z + 0.3] });

const roh = (schalter: unknown[] = [{ auf: [3, 0, 5], tor: 0 }]) => ({
  name: "Torprobe",
  raum: [-6, 0, -10, 6, 6, 10],
  start: [0, 1, 6],
  hindernisse: wandMitTuer(0),
  muscheln: [{ auf: [-3, 0, -6] }, { auf: [3, 0, -6] }],
  tore: [tuer(0)],
  schalter,
});
const lies = (r: unknown) => leseKammer(r, "kammern/tor.json");

describe("Schalter und Tore (F06-S02)", () => {
  it("Kammerformat: Tore und Schalter mit Zuordnung", () => {
    const k = lies(roh());
    expect(k.tore).toHaveLength(1);
    expect(k.schalter![0]).toEqual({
      pos: { x: 3, y: 0.3, z: 5 },
      normale: { x: 0, y: 1, z: 0 },
      tor: 0,
    });
  });

  const fehler: [string, unknown, RegExp][] = [
    [
      "Schalter ohne gültiges Tor",
      roh([{ auf: [3, 0, 5], tor: 1 }]),
      /schalter\[0\]\.tor/,
    ],
    ["Tor ohne Schalter", roh([]), /tore\[0\] hat keinen Schalter/],
    [
      "zu viele Tore",
      {
        ...roh(),
        tore: Array.from({ length: HOECHSTE_TORZAHL + 1 }, () => tuer(0)),
      },
      /höchstens 4 Tore/,
    ],
  ];
  for (const [fall, r, meldung] of fehler) {
    it(`Kammerformat meldet ${fall}`, () => {
      expect(() => lies(r)).toThrow(Kammerfehler);
      expect(() => lies(r)).toThrow(meldung);
    });
  }

  it("AK2: geschlossene Tore sind Hindernisse, offene nicht; Schalter folgen den Muscheln", () => {
    const k = lies(roh());
    const zu = alsWelt(k);
    const offen = alsWelt(k, new Set([0]));
    expect(zu.hindernisse).toHaveLength(4);
    expect(offen.hindernisse).toHaveLength(3);
    expect(zu.kugeln!.map((q) => q.radius)).toEqual([0.7, 0.7, SCHALTER_RADIUS]);
  });

  it("AK2: das geschlossene Tor hält die Perle auf, das offene lässt sie durch", () => {
    const k = lies(roh());
    const w = standardwerte();
    const fahre = (offen: Set<number>) => {
      const z = neuePerle(v3(0, 1, 3));
      for (let i = 0; i < 240; i++) {
        z.vel = v3(0, 0, -5);
        bewege(z, PERLE_RADIUS, alsWelt(k, offen), w, 1 / 120);
      }
      return z.pos.z;
    };
    expect(fahre(new Set())).toBeGreaterThanOrEqual(0.3 + PERLE_RADIUS - 1e-9);
    expect(fahre(new Set([0]))).toBeLessThan(-1);
  });

  it("AK5: Muscheln hinter einem Tor sind erreichbar, wenn sein Schalter erreichbar ist", () => {
    expect(erreichbarkeit(lies(roh()))).toMatchObject({
      muscheln: [],
      schalter: [],
      offeneTore: [0],
    });
  });

  it("AK5: liegt der Schalter hinter seinem eigenen Tor, bleibt die Kammer unlösbar", () => {
    expect(erreichbarkeit(lies(roh([{ auf: [3, 0, -3.5], tor: 0 }])))).toMatchObject({
      muscheln: [0, 1],
      schalter: [0],
      offeneTore: [],
    });
  });

  it("AK5: eine Schalterfolge über zwei Tore wird gefunden", () => {
    // Schalter von Tor 1 liegt zwischen beiden Wänden, also erst nach Tor 0.
    const k = lies({
      ...roh(),
      hindernisse: [...wandMitTuer(0), ...wandMitTuer(-4)],
      muscheln: [{ auf: [-3, 0, -8] }, { auf: [3, 0, -8] }],
      tore: [tuer(0), tuer(-4)],
      schalter: [
        { auf: [-3, 0, -2], tor: 1 },
        { auf: [3, 0, 5], tor: 0 },
      ],
    });
    expect(erreichbarkeit(k)).toMatchObject({
      muscheln: [],
      schalter: [],
      offeneTore: [0, 1],
      // ohne Tor, Tor 0, Tore 0 und 1
      zustaende: 3,
      aussperrungen: 0,
    });
  });
});
