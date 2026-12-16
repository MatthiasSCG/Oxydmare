import { describe, expect, it } from "vitest";
import { BERUEHRUNG, naechsterPunkt } from "../../src/physik/kollision";
import { pruefeZeichen, mischeZeichen } from "../../src/regeln/muscheln";
import { abstand, normiert, v3 } from "../../src/physik/vektor";
import { erreichbarkeit, unerreichbareMuscheln } from "../../src/welt/erreichbarkeit";
import { standardwerte } from "../../src/einstellungen";
import { KAMMERN } from "../../src/welt/kammern";
import {
  MUSCHEL_RADIUS,
  PERLE_RADIUS,
  SCHALTER_RADIUS,
  TESTKAMMER,
  type Kammer,
} from "../../src/welt/testkammer";

describe("Muschelkammern (T035)", () => {
  for (const k of KAMMERN) {
    describe(k.name, () => {
      it("F02-S03/AK4: gerade Zahl von Muscheln, jede Verteilung lösbar", () => {
        const n = k.muscheln!.length;
        expect(n % 2).toBe(0);
        expect(() => pruefeZeichen(mischeZeichen(n / 2))).not.toThrow();
      });

      it("F02-S04/AK3: jede Muschel ist vom Start aus erreichbar", () => {
        expect(unerreichbareMuscheln(k)).toEqual([]);
      });

      it("Muscheln stecken nicht in Hindernissen und überlappen sich nicht", () => {
        const m = k.muscheln!;
        // Auch Torbereiche zählen als Hindernis (Befund N2, Phase 4).
        const feste = [...k.hindernisse, ...(k.tore ?? []).map((t) => t.bereich)];
        for (const a of m) {
          for (const q of feste) {
            // Die Muschel darf aufliegen (Abstand 0,3), aber nicht tief eindringen.
            expect(abstand(a.pos, naechsterPunkt(q, a.pos))).toBeGreaterThanOrEqual(0.29);
          }
        }
        for (let i = 0; i < m.length; i++) {
          for (let j = i + 1; j < m.length; j++) {
            expect(abstand(m[i]!.pos, m[j]!.pos)).toBeGreaterThan(
              // Nie zwei Muscheln zugleich berührbar (Befund N5)
              2 * MUSCHEL_RADIUS + 2 * PERLE_RADIUS + 2 * BERUEHRUNG,
            );
          }
        }
      });
    });
  }

  for (const k of KAMMERN) {
    describe(`${k.name}: Strömungen, Schalter und Tore`, () => {
      it("F06-S02/AK5, F06-S10/AK4: jeder Schalter erreichbar, jedes Tor zu öffnen, jeder Stein und Sockel nutzbar", () => {
        const e = erreichbarkeit(k);
        expect(e.schalter).toEqual([]);
        expect(e.offeneTore).toEqual((k.tore ?? []).map((_, i) => i));
        expect(e.steine).toEqual([]);
        expect(e.sockel).toEqual([]);
        // Gestaltungsregel Kapitel 5 (T138): mindestens so viele Steine wie
        // Sockel, damit kein Sockel für immer leer bleiben muss.
        expect((k.steine ?? []).length).toBeGreaterThanOrEqual((k.sockel ?? []).length);
      });

      it("Schalter stecken nicht in Hindernissen und halten Abstand zu Muscheln", () => {
        for (const s of k.schalter ?? []) {
          for (const q of [...k.hindernisse, ...(k.tore ?? []).map((t) => t.bereich)])
            expect(abstand(s.pos, naechsterPunkt(q, s.pos))).toBeGreaterThanOrEqual(0.29);
          for (const m of k.muscheln ?? [])
            expect(abstand(s.pos, m.pos)).toBeGreaterThan(
              MUSCHEL_RADIUS + SCHALTER_RADIUS + 2 * PERLE_RADIUS + 2 * BERUEHRUNG,
            );
        }
      });

      it("Strömungen bleiben überwindbar, die Erreichbarkeitsprüfung gilt also", () => {
        // Die Erreichbarkeit rechnet ohne Richtung, solange keine Strömung
        // unüberwindbar ist (T097: dann mit Richtungsmaske). Das ist nur gültig, wenn
        // die Perle auch mit der Tastatur allein gegen jede Strömung deutlich
        // ankommt (Grenze aus T060): waagrechter Anteil gegen die Beschleunigung,
        // senkrechter gegen die Steigbeschleunigung (Befund N13, Phase 4).
        // Ausgenommen sind Strömungsröhren (Grenzfaktor gesetzt): Sie sind als
        // Einbahnweg gekennzeichnet und unüberwindbar gewollt; die
        // Lösbarkeitsprüfung rechnet sie mit Richtung (T097, T102). Dafür darf
        // man sich an ihnen nie aussperren (Prüfung „Aussperrungen“ in
        // erreichbarkeit-raster.test.ts).
        const w = standardwerte();
        for (const s of (k.stroemungen ?? []).filter(
          (s) => s.grenzfaktor === undefined,
        )) {
          const r = normiert(s.richtung);
          expect(s.staerke * Math.hypot(r.x, r.z)).toBeLessThanOrEqual(
            0.6 * w.beschleunigung,
          );
          expect(s.staerke * Math.abs(r.y)).toBeLessThanOrEqual(
            0.6 * w.steigBeschleunigung,
          );
        }
      });
    });
  }

  it("F04-S01/AK1: die Kapitel führen die Elemente nacheinander ein", () => {
    // Kapitel 1 ohne Strömung und Tor, Kapitel 2 führt Strömung ein, Kapitel 3
    // das Tor; sein Meisterstück verbindet beides. Die steigende Schwierigkeit
    // prüft seit T113 der Zielkorridor (schwierigkeit.test.ts); die frühere
    // Regel „Zahl der Paare nimmt nie ab“ widersprach dem Bogen der Kapitel.
    const art = (k: Kammer) =>
      `${(k.stroemungen ?? []).length > 0 ? "S" : ""}${(k.tore ?? []).length > 0 ? "T" : ""}`;
    const imKapitel = (nr: number) => KAMMERN.filter((k) => k.kapitel === nr);
    for (const k of imKapitel(1)) expect(art(k), k.name).toBe("");
    expect(art(imKapitel(2)[0]!)).toBe("S");
    expect(imKapitel(2).every((k) => (k.tore ?? []).length === 0)).toBe(true);
    expect(art(imKapitel(3)[0]!)).toContain("T");
    // Das Meisterstück von Kapitel 3 verbindet Strömung und Tor.
    expect(art(imKapitel(3).at(-1)!)).toBe("ST");
    // Wechselschalter ab Kapitel 3, Stelle 2; Glocke ab Kapitel 4, Stelle 1;
    // Dunkelzone ab Kapitel 4, Stelle 2 (T123, T124).
    const ab = (f: (k: Kammer) => boolean) => {
      const k = KAMMERN.find(f)!;
      return [k.kapitel, imKapitel(k.kapitel!).indexOf(k) + 1];
    };
    expect(ab((k) => (k.schalter ?? []).some((s) => s.wechselt))).toEqual([3, 2]);
    expect(ab((k) => (k.muscheln ?? []).some((m) => m.glocke))).toEqual([4, 1]);
    expect(ab((k) => k.dunkelzone !== undefined)).toEqual([4, 2]);
    expect(KAMMERN.length).toBeGreaterThanOrEqual(4);
  });

  it("die Prüfung erkennt eine eingemauerte Muschel", () => {
    const eingemauert: Kammer = {
      ...TESTKAMMER,
      hindernisse: [
        ...TESTKAMMER.hindernisse,
        // Kasten um die Muschel bei (12, 0.3, 12), offen nur zum Boden
        { min: v3(10, 0, 10), max: v3(10.4, 3, 14) },
        { min: v3(13.6, 0, 10), max: v3(14, 3, 14) },
        { min: v3(10, 0, 10), max: v3(14, 3, 10.4) },
        { min: v3(10, 0, 13.6), max: v3(14, 3, 14) },
        { min: v3(10, 2.6, 10), max: v3(14, 3, 14) },
      ],
      muscheln: [
        { pos: v3(12, 0.3, 12), normale: v3(0, 1, 0) },
        { pos: v3(0, 0.3, 4), normale: v3(0, 1, 0) },
      ],
    };
    expect(unerreichbareMuscheln(eingemauert)).toEqual([0]);
  });
});

describe("Startpunkte der Kammern", () => {
  it("die Kamera steht beim Start frei hinter der Perle", async () => {
    const { freierAbstand, kamerarichtung } = await import("../../src/kamera");
    const { alsWelt } = await import("../../src/welt/testkammer");
    const { standardwerte } = await import("../../src/einstellungen");
    const w = standardwerte();
    for (const k of KAMMERN) {
      const frei = freierAbstand(k.start, kamerarichtung(0, w.kameraNeigung), alsWelt(k));
      expect(frei, k.name).toBeGreaterThanOrEqual(w.kameraAbstand);
    }
  });
});

describe("Erreichbarkeit bei dünnen Wänden (Befund M1 der Prüfung Phase 2)", () => {
  /** Geschlossener Kasten mit Wandstärke 0,05 um eine Muschel bei m. */
  function kasten(m: ReturnType<typeof v3>, luft: number) {
    const a = 0.7 + luft;
    const d = 0.05;
    const box = (
      x0: number,
      y0: number,
      z0: number,
      x1: number,
      y1: number,
      z1: number,
    ) => ({
      min: v3(m.x + x0, m.y + y0, m.z + z0),
      max: v3(m.x + x1, m.y + y1, m.z + z1),
    });
    return [
      box(-a - d, -a - d, -a - d, a + d, -a, a + d),
      box(-a - d, a, -a - d, a + d, a + d, a + d),
      box(-a - d, -a, -a - d, -a, a, a + d),
      box(a, -a, -a - d, a + d, a, a + d),
      box(-a, -a, -a - d, a, a, -a),
      box(-a, -a, a, a, a, a + d),
    ];
  }

  it("eine eingeschlossene Muschel gilt in keiner Lage zum Raster als erreichbar", () => {
    for (const versatz of [0, 0.1, 0.2, 0.3, 0.4]) {
      for (const luft of [0.02, 0.05, 0.1]) {
        const m = v3(4 + versatz, 5 + versatz / 2, versatz);
        const k: Kammer = {
          ...TESTKAMMER,
          hindernisse: [...TESTKAMMER.hindernisse, ...kasten(m, luft)],
          muscheln: [
            { pos: m, normale: v3(0, 1, 0) },
            { pos: v3(0, 0.3, 4), normale: v3(0, 1, 0) },
          ],
        };
        expect(unerreichbareMuscheln(k), `Versatz ${versatz}, Luft ${luft}`).toEqual([0]);
      }
    }
    // Einzeln etwa 2 s; im parallelen Lauf des Prüftors überschritt er die
    // Standardgrenze von 5 s (T121).
  }, 20_000);
});
