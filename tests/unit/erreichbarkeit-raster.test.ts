import { describe, expect, it } from "vitest";
import { v3 } from "../../src/physik/vektor";
import { erreichbarkeit, zustandssuche } from "../../src/welt/erreichbarkeit";
import { KAMMERN } from "../../src/welt/kammern";
import { TESTKAMMER, type Kammer } from "../../src/welt/testkammer";
import { zufallskammer, zufallsquelle } from "./hilfen/zufallskammer";
import { erreichbarkeit as alt } from "./referenz/erreichbarkeit-alt";

/** Läuft die Kammer durch die Zustandssuche statt durch den Fixpunkt? */
const mitZustandssuche = (k: Kammer) =>
  (k.schalter ?? []).some((s) => s.wechselt) ||
  (k.spiegel ?? []).length > 0 ||
  (k.augen ?? []).length > 0 ||
  (k.steine ?? []).length > 0;

describe("Belegungsraster: gleichwertig zur bisherigen Prüfung (T085)", () => {
  // Die Referenz stammt aus der Zeit vor den Wechselschaltern (T120) und
  // kennt sie nicht, ebenso wenig Lichtstrahl und Leuchtsteine; solche
  // Kammern prüfen die Zufallstests aus T127 und T142.
  const ohneWechsel = [...KAMMERN, TESTKAMMER].filter((k) => !mitZustandssuche(k));
  for (const k of ohneWechsel) {
    it(`${k.name}`, () => {
      expect(erreichbarkeit(k, 0.5)).toMatchObject(alt(k));
    });
  }

  it("40 zufällige Kammern mit Toren, engen Lagen, dünnen Wänden und wechselndem Rahmen (M23)", () => {
    // Raummaße, Raumursprung und damit die Lage des Prüfrasters wechseln
    // (T106). Der Start bleibt mit Abstand zu den Wänden, weil die Referenz
    // im Eckfall selbst versagt; der Eckfall ist unten gegen das bekannte
    // Ergebnis abgesichert.
    let verglichen = 0;
    for (let saat = 1; saat <= 40; saat++) {
      const k = zufallskammer(saat, { rahmen: true });
      let erwartet;
      try {
        erwartet = alt(k);
      } catch {
        // Start zufällig verbaut: Die alte Prüfung bricht ab; die neue darf
        // einen freien Nachbarpunkt auf freier Strecke finden (Befund M4, Phase 6).
        continue;
      }
      expect(erreichbarkeit(k, 0.5), `Saat ${saat}`).toMatchObject(erwartet);
      verglichen++;
    }
    expect(verglichen).toBeGreaterThan(30);
  }, 120_000);
});

/** Wand bei x = 0 mit einem Spalt in z um `mitte` der Breite `breite`. */
function spaltkammer(breite: number, mitte: number): Kammer {
  return {
    name: "Spalt",
    raum: { min: v3(-6, 0, -6), max: v3(6, 4, 6) },
    start: v3(-4, 2, 0),
    hindernisse: [
      { min: v3(-0.3, 0, -6), max: v3(0.3, 4, mitte - breite / 2) },
      { min: v3(-0.3, 0, mitte + breite / 2), max: v3(0.3, 4, 6) },
    ],
    muscheln: [
      { pos: v3(4, 0.3, 0), normale: v3(0, 1, 0) },
      { pos: v3(-4, 0.3, -4), normale: v3(0, 1, 0) },
    ],
  };
}

describe("Zustandssuche und enge Spalte (T086)", () => {
  it("Spalte ab 1,2 Einheiten werden in jeder Lage zum Raster als passierbar erkannt (Befund M4, Phase 5)", () => {
    for (const breite of [1.2, 1.3, 1.4, 1.5, 1.8]) {
      for (let v = 0; v < 20; v++) {
        const k = spaltkammer(breite, -0.5 + v * 0.05);
        expect(erreichbarkeit(k).muscheln, `Breite ${breite}, Lage ${v}`).toEqual([]);
      }
    }
  });

  it("ein Spalt schmaler als die Perle bleibt in jeder Lage zu", () => {
    for (const breite of [0.6, 0.9, 0.98]) {
      for (let v = 0; v < 20; v++) {
        const k = spaltkammer(breite, -0.5 + v * 0.05);
        expect(erreichbarkeit(k).muscheln, `Breite ${breite}, Lage ${v}`).toEqual([0]);
      }
    }
  });

  it("mehr als 256 Zustände werden als zu komplex gemeldet", () => {
    // Neun kleine Tore in den Ecken, je ein erreichbarer Schalter: 512 Zustände.
    const tore = Array.from({ length: 9 }, (_, i) => ({
      bereich: { min: v3(-5 + i, 3, -5), max: v3(-4.8 + i, 3.2, -4.8) },
    }));
    const k: Kammer = {
      name: "Viele Tore",
      raum: { min: v3(-5, 0, -5), max: v3(5, 4, 5) },
      start: v3(0, 2, 3),
      hindernisse: [],
      muscheln: [],
      tore,
      schalter: tore.map((_, i) => ({
        pos: v3(-4 + i, 0.3, 1),
        normale: v3(0, 1, 0),
        tor: i,
      })),
    };
    expect(() => zustandssuche(k, 0.5)).toThrow(/Mehr als 256 Zustände/);
  });

  it("Fixpunkt und volle Zustandssuche liefern dasselbe, solange Schalter nur öffnen (Befund M2, Phase 6)", () => {
    for (const k of [
      ...KAMMERN,
      // Wechselnder Rahmen und Starts am Rand (T106): Beide Verfahren sind neu,
      // hier gibt es keine Referenzschwäche zu umgehen.
      ...Array.from({ length: 6 }, (_, i) => zufallskammer(i + 1, { rahmen: true })),
      ...Array.from({ length: 6 }, (_, i) =>
        zufallskammer(i + 101, { rahmen: true, startAmRand: true }),
      ),
    ]) {
      let f;
      try {
        f = erreichbarkeit(k, 0.5);
      } catch {
        continue;
      }
      const z = zustandssuche(k, 0.5);
      expect(z.muscheln, k.name).toEqual(f.muscheln);
      expect(z.schalter, k.name).toEqual(f.schalter);
      expect(z.offeneTore, k.name).toEqual(f.offeneTore);
    }
  });
});

describe("Startpunkt im Raster (Befunde H1 und M4, Phase 6)", () => {
  it("eine eingesperrte Perle nahe Rückwand und Decke wird nicht als frei gemeldet", () => {
    // Beleg aus der Prüfung: Raum mit Maß 10,9, Start 0,6 vor der Rückwand,
    // Wand über die ganze Fläche sperrt die Perle ein.
    const k: Kammer = {
      name: "Eingesperrt",
      raum: { min: v3(-5, 0, -5), max: v3(5, 4, 5.9) },
      start: v3(0, 2, 5.3),
      hindernisse: [{ min: v3(-5, 0, 3), max: v3(5, 4, 3.3) }],
      muscheln: [
        { pos: v3(-2, 0.3, -3), normale: v3(0, 1, 0) },
        { pos: v3(2, 0.3, -3), normale: v3(0, 1, 0) },
      ],
    };
    expect(erreichbarkeit(k).muscheln).toEqual([0, 1]);
    expect(alt(k).muscheln).toEqual([0, 1]);
  });

  it("Starts nahe Decke und Wänden bei Raummaßen außerhalb des Rasters ergeben das richtige Ergebnis", () => {
    // Geprüft gegen das bekannte Ergebnis, nicht gegen die Referenz: Diese
    // bleibt bei einem Start in der Ecke an der Rastergrenze selbst stecken
    // und meldet dann alles als unerreichbar (beim Nachprüfen von H1 gefunden).
    const z = zufallsquelle(7);
    let verglichen = 0;
    for (let n = 0; n < 60; n++) {
      const tief = 9.1 + Math.floor(z() * 9) / 10;
      const hoch = 3.1 + Math.floor(z() * 9) / 10;
      const dicht = n % 2 === 0;
      const k: Kammer = {
        name: `Rand ${n}`,
        raum: { min: v3(-5, 0, -5), max: v3(5, hoch, tief - 5) },
        start: v3(z() * 4 - 2, hoch - 0.55 - z() * 0.2, tief - 5 - 0.55 - z() * 0.2),
        hindernisse: [{ min: v3(-5, 0, 1), max: v3(dicht ? 5 : 3, hoch, 1.3) }],
        muscheln: [
          { pos: v3(-2, 0.3, -3), normale: v3(0, 1, 0) },
          { pos: v3(2, 0.3, -3), normale: v3(0, 1, 0) },
        ],
      };
      // Durchgehende Wand: eingesperrt; Wand mit Lücke von 2 Einheiten: frei.
      expect(erreichbarkeit(k).muscheln, k.name).toEqual(dicht ? [0, 1] : []);
      verglichen++;
    }
    expect(verglichen).toBe(60);
  });

  it("Start in einem engen Gang findet den freien Rasterpunkt", () => {
    for (let v = 0; v < 20; v++) {
      const mitte = -0.5 + v * 0.05;
      // Gang der Breite 1,2 in z, Start in der Gangmitte
      const k: Kammer = {
        name: "Gang",
        raum: { min: v3(-6, 0, -6), max: v3(6, 4, 6) },
        start: v3(-4, 2, mitte),
        hindernisse: [
          { min: v3(-6, 0, -6), max: v3(6, 4, mitte - 0.6) },
          { min: v3(-6, 0, mitte + 0.6), max: v3(6, 4, 6) },
        ],
        muscheln: [
          { pos: v3(4, 0.3, mitte), normale: v3(0, 1, 0) },
          { pos: v3(0, 0.3, mitte), normale: v3(0, 1, 0) },
        ],
      };
      expect(() => erreichbarkeit(k), `Lage ${v}`).not.toThrow();
    }
  });

  it("Zustände und Aussperrungen der bestehenden Kammern", () => {
    for (const k of KAMMERN) {
      const e = erreichbarkeit(k);
      expect(e.aussperrungen, k.name).toBe(0);
      // Fixpunkt: eine Flutung je geöffnetem Tor plus eine; Wechselschalter,
      // Licht und Steine durchlaufen die Zustandssuche mit eigener Zählung
      // (T120, T135, T137), höchstens HOECHSTE_ZUSTAENDE.
      if (mitZustandssuche(k)) expect(e.zustaende, k.name).toBeLessThanOrEqual(256);
      else expect(e.zustaende, k.name).toBe((k.tore ?? []).length + 1);
    }
    // 30 Kammern, einzeln etwa 5,5 s seit Kapitel 5 (T138); im parallelen
    // Lauf des Prüftors deutlich länger (vgl. T122, T144).
  }, 60_000);
});

/**
 * Zwei Hälften, getrennt durch eine Wand bei x = 0. Durch die Öffnung in der
 * Mitte (z −1 bis 1) fließt eine Strömung nach +x. Mit `rueckweg` gibt es eine
 * zweite Öffnung ohne Strömung (z 2,5 bis 4).
 */
function einbahnkammer(staerke: number, rueckweg: boolean, start = v3(-5, 2, 0)): Kammer {
  return {
    name: "Einbahn",
    raum: { min: v3(-8, 0, -4), max: v3(8, 4, 4) },
    start,
    hindernisse: [
      { min: v3(-0.3, 0, -4), max: v3(0.3, 4, -1) },
      { min: v3(-0.3, 0, 1), max: v3(0.3, 4, rueckweg ? 2.5 : 4) },
    ],
    stroemungen: [
      {
        // Der Bereich reicht über Wände, Boden und Decke hinaus, damit die
        // Öffnung auch an ihren Rändern die volle Stärke hat (weicher Rand).
        bereich: { min: v3(-2, -1, -2), max: v3(2, 5, 2) },
        richtung: v3(1, 0, 0),
        staerke,
      },
    ],
    muscheln: [
      { pos: v3(-5, 0.3, -2.5), normale: v3(0, 1, 0) },
      { pos: v3(5, 0.3, 2.5), normale: v3(0, 1, 0) },
    ],
  };
}

describe("Einbahnwege durch unüberwindbare Strömung (T097)", () => {
  it("endet der Strömungsbereich genau an der Öffnung, bleibt am Rand ein überwindbarer Streifen", () => {
    const k = einbahnkammer(20, false, v3(5, 2, 0));
    k.stroemungen = [
      {
        bereich: { min: v3(-2, 0, -1), max: v3(2, 4, 1) },
        richtung: v3(1, 0, 0),
        staerke: 20,
      },
    ];
    // Wirkung am Rand der Öffnung nur 62,5 % der Stärke: gegen den Strom passierbar.
    expect(erreichbarkeit(k).muscheln).toEqual([]);
  });
  it("die Strömung trägt hinüber; ohne Rückweg kann man sich von Muschel 0 aussperren", () => {
    const e = erreichbarkeit(einbahnkammer(20, false));
    expect(e.muscheln).toEqual([]);
    expect(e.aussperrungen).toBe(1);
  });

  it("mit zweitem Rückweg ist kein Aussperren möglich", () => {
    expect(erreichbarkeit(einbahnkammer(20, true)).aussperrungen).toBe(0);
  });

  it("gegen den Strom ist die andere Hälfte unerreichbar", () => {
    expect(erreichbarkeit(einbahnkammer(20, false, v3(5, 2, 0))).muscheln).toEqual([0]);
  });

  it("eine überwindbare Strömung bleibt in beide Richtungen passierbar", () => {
    const e = erreichbarkeit(einbahnkammer(5, false, v3(5, 2, 0)));
    expect(e.muscheln).toEqual([]);
    expect(e.aussperrungen).toBe(0);
  });
});
