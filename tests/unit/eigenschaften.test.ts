// Eigenschaftsfeld des Editors (F07-S04/AK4, T234). Randwerte nach M46 und
// M47: Grenzen und knapp darüber, NaN, fehlende Werte mit Standard, eine
// Richtung außerhalb der Auswahl, Elemente ohne Eigenschaften.
import { describe, expect, it } from "vitest";
import {
  begrenze,
  felder,
  leseFeld,
  richtungsIndex,
  setzeFeld,
  ACHSRICHTUNGEN,
} from "../../src/werkstatt/eigenschaften";
import {
  formatiereKammer,
  gedachteDatei,
  leseKammertext,
} from "../../src/werkstatt/kammertext";
import { hoechsteWirbelstaerke } from "../../src/welt/kammerformat";

const k = () => ({
  name: "Probe",
  raum: [-6, 0, -6, 6, 6, 6],
  start: [0, 2, 3],
  hindernisse: [] as unknown[],
  muscheln: [
    { auf: [-3, 0, -3] },
    { wand: [6, 2, 0], richtung: [-1, 0, 0] },
  ] as unknown[],
  stroemungen: [{ bereich: [-1, 0, -1, 1, 2, 1], richtung: [0, 0, -1], staerke: 3 }],
  roehren: [{ von: [-4, 1.5, -3], nach: [-4, 1.5, 3] }],
  wirbel: [{ mitte: [3, 2, 3], achse: [0, 1, 0], radius: 2, staerke: 3, laenge: 4 }],
  spiegel: [{ mitte: [0, 2, 0], normale: [1, -1, 0] }],
  sockel: [{ mitte: [3, 0.5, 3], tor: 0 }],
});
const e = (art: string, index: number | null = 0) => ({ art, index });
const namen = (art: string, i = 0) => felder(k(), e(art, i)).map((f) => f.schluessel);

describe("felder", () => {
  it("je Elementart die einstellbaren Werte", () => {
    expect(namen("stroemungen")).toEqual(["richtung", "staerke"]);
    expect(namen("roehren")).toEqual(["weite"]);
    expect(namen("wirbel")).toEqual(["achse", "radius", "staerke", "laenge"]);
    expect(namen("spiegel")).toEqual(["normale", "offen"]);
  });
  it("Glocke nur bei einer Muschel „auf“; Torsockel nur „sendet Licht“; Block und Start ohne Felder", () => {
    expect(namen("muscheln", 0)).toEqual(["glocke"]);
    expect(namen("muscheln", 1)).toEqual([]);
    expect(namen("sockel")).toEqual(["strahl"]);
    expect(felder(k(), e("start", null))).toEqual([]);
    expect(felder(k(), e("hindernisse"))).toEqual([]);
    expect(felder(k(), e("stroemungen", 5))).toEqual([]);
  });
  it("die Stärke eines Wirbels endet am Höchstmaß seiner Achse", () => {
    const f = felder(k(), e("wirbel")).find((x) => x.schluessel === "staerke")!;
    expect(f.art === "zahl" && f.max).toBe(
      Math.floor(hoechsteWirbelstaerke("y") * 10) / 10,
    );
  });
});

describe("leseFeld und richtungsIndex", () => {
  it("Werte aus dem Text; fehlende mit Standard; schräge Richtung ist -1", () => {
    const fs = (art: string) => felder(k(), e(art));
    expect(leseFeld(k(), e("stroemungen"), fs("stroemungen")[1]!)).toBe(3);
    expect(leseFeld(k(), e("stroemungen"), fs("stroemungen")[0]!)).toBe(5);
    expect(leseFeld(k(), e("roehren"), fs("roehren")[0]!)).toBe(2);
    expect(leseFeld(k(), e("spiegel"), fs("spiegel")[0]!)).toBe(-1);
    expect(leseFeld(k(), e("spiegel"), fs("spiegel")[1]!)).toBe(true);
    expect(richtungsIndex("x", ACHSRICHTUNGEN)).toBe(-1);
  });
});

describe("begrenze und setzeFeld", () => {
  const staerke = {
    schluessel: "staerke",
    art: "zahl",
    min: 0.5,
    max: 15,
    schritt: 0.5,
  } as const;
  it("Grenzen, knapp darüber, Rasterung, NaN", () => {
    expect(begrenze(staerke, 15)).toBe(15);
    expect(begrenze(staerke, 15.3)).toBe(15);
    expect(begrenze(staerke, 0)).toBe(0.5);
    expect(begrenze(staerke, -4)).toBe(0.5);
    expect(begrenze(staerke, 3.3)).toBe(3.5);
    expect(begrenze(staerke, Number.NaN)).toBe(0.5);
  });
  it("Zahl, Richtung und Schalter ändern den Text; das Original bleibt", () => {
    const vorher = k();
    const n = setzeFeld(vorher, e("stroemungen"), "staerke", 99);
    expect((n.stroemungen as { staerke: number }[])[0]!.staerke).toBe(15);
    expect(vorher.stroemungen[0]!.staerke).toBe(3);
    const r = setzeFeld(k(), e("stroemungen"), "richtung", 0);
    expect((r.stroemungen as { richtung: number[] }[])[0]!.richtung).toEqual([1, 0, 0]);
    const g = setzeFeld(k(), e("muscheln"), "glocke", true);
    expect((g.muscheln as unknown[])[0]).toEqual({ auf: [-3, 0, -3], glocke: true });
    const ohne = setzeFeld(g, e("muscheln"), "glocke", false);
    expect((ohne.muscheln as unknown[])[0]).toEqual({ auf: [-3, 0, -3] });
  });
  it("unbekannte Felder, falsche Typen und Richtungen außerhalb ändern nichts", () => {
    expect(setzeFeld(k(), e("stroemungen"), "radius", 2)).toEqual(k());
    expect(setzeFeld(k(), e("stroemungen"), "staerke", true)).toEqual(k());
    expect(setzeFeld(k(), e("stroemungen"), "richtung", 9)).toEqual(k());
    expect(setzeFeld(k(), e("hindernisse"), "staerke", 2)).toEqual(k());
  });
  it("Wirbel auf waagrechte Achse: die Stärke sinkt auf das Höchstmaß der neuen Achse", () => {
    const stark = setzeFeld(k(), e("wirbel"), "staerke", 99);
    const quer = setzeFeld(stark, e("wirbel"), "achse", 0);
    const w = (quer.wirbel as { staerke: number; achse: number[] }[])[0]!;
    expect(w.achse).toEqual([1, 0, 0]);
    expect(w.staerke).toBeLessThanOrEqual(hoechsteWirbelstaerke("x"));
  });
  it("jede Grenze jedes Zahlenfelds ergibt eine gültige Kammer, je Element allein in einem großen Raum", () => {
    // Je Element eine eigene, gültige Grundkammer; sonst bestünde der Test
    // wegen eines fremden Fehlers immer.
    const allein: Record<string, Record<string, unknown>> = {
      stroemungen: { bereich: [-1, 0, -1, 1, 2, 1], richtung: [0, 0, -1], staerke: 3 },
      roehren: { von: [-6, 5, -4], nach: [-6, 5, 4] },
      wirbel: { mitte: [5, 5, 0], achse: [0, 1, 0], radius: 2, staerke: 3, laenge: 4 },
    };
    for (const [art, wert] of Object.entries(allein)) {
      const grund = {
        name: "Probe",
        raum: [-16, 0, -16, 16, 10, 16],
        start: [0, 2, 10],
        hindernisse: [],
        muscheln: [{ auf: [-10, 0, -10] }, { auf: [10, 0, -10] }],
        [art]: [wert],
      };
      const lies = (r: Record<string, unknown>) => {
        const l = leseKammertext(formatiereKammer(r), gedachteDatei("probe"));
        return l.art === "format" ? l.meldung : l.art;
      };
      expect(lies(grund), art).toBe("kammer");
      for (const f of felder(grund, e(art))) {
        if (f.art !== "zahl") continue;
        for (const w of [f.min, f.max])
          expect(
            lies(setzeFeld(grund, e(art), f.schluessel, w)),
            `${art}.${f.schluessel}=${w}`,
          ).toBe("kammer");
      }
    }
  });
});

describe("Sockel: Tor oder Licht (Befund M3, T246)", () => {
  const sockel = (r: Record<string, unknown>) => (r.sockel as unknown[])[0];
  const strahl = (r: Record<string, unknown>) =>
    leseFeld(r, e("sockel"), felder(r, e("sockel"))[0]!);
  it("Torsockel wird Lichtsockel mit Richtung; zurück öffnet er das zuletzt gesetzte Tor", () => {
    const mitTor = { ...k(), tore: [{ bereich: [0, 0, 0, 1, 2, 1] }] };
    expect(strahl(mitTor)).toBe(false);
    const licht = setzeFeld(mitTor, e("sockel"), "strahl", true);
    expect(sockel(licht)).toEqual({ mitte: [3, 0.5, 3], richtung: [1, 0, 0] });
    expect(strahl(licht)).toBe(true);
    expect(felder(licht, e("sockel")).map((f) => f.schluessel)).toEqual([
      "strahl",
      "richtung",
    ]);
    const tor = setzeFeld(licht, e("sockel"), "strahl", false);
    expect(sockel(tor)).toEqual({ mitte: [3, 0.5, 3], tor: 0 });
  });
  it("ohne Tor: zurück zum Torsockel lässt den Verweis offen, die Werkstatt meldet es", () => {
    const ohneTor = { ...k(), sockel: [{ mitte: [3, 0.5, 3], richtung: [0, 0, 1] }] };
    expect(sockel(setzeFeld(ohneTor, e("sockel"), "strahl", false))).toEqual({
      mitte: [3, 0.5, 3],
    });
    // Ein Lichtsockel behält beim erneuten Einschalten seine Richtung.
    expect(sockel(setzeFeld(ohneTor, e("sockel"), "strahl", true))).toEqual({
      mitte: [3, 0.5, 3],
      richtung: [0, 0, 1],
    });
  });
});
