// Bauen mit der Maus (F07-S04/AK1, AK2, AK5; Spike S2 in T229).
// Reine Umrechnungen ohne Browser: Strahl zu Fläche, Platz eines neuen
// Elements, Wählen, Verschieben, Löschen. Randwerte und leere Mengen nach
// M46 und M47: Raumkante, Raster aus, leere Listen, letztes Tor, Strahl
// parallel zu einer Fläche oder von außerhalb des Raums.
import { describe, expect, it } from "vitest";
import {
  aufEbene,
  bezugspunkt,
  blockAuf,
  BLOCKKANTE,
  gerasterterSchritt,
  gerasterterVersatz,
  rasterschritt,
  eckeAm,
  forme,
  MINDESTKANTE,
  quaderVon,
  seiteFuer,
  elementOrte,
  elementUnter,
  flaecheUnter,
  fuegeAn,
  loesche,
  neuesElement,
  pfeilschritt,
  platzAuf,
  WERKZEUGE,
  rasten,
  schnitt,
  verschiebe,
  versetzeAuf,
  type Flaechentreffer,
  type Strahl,
} from "../../src/werkstatt/bauen";
import {
  formatiereKammer,
  gedachteDatei,
  leseKammertext,
} from "../../src/werkstatt/kammertext";
import type { Ort } from "../../src/werkstatt/meldungen";

const RAUM: Ort = { min: { x: -6, y: 0, z: -6 }, max: { x: 6, y: 6, z: 6 } };
const v = (x: number, y: number, z: number) => ({ x, y, z });
const strahl = (u: [number, number, number], r: [number, number, number]): Strahl => {
  const l = Math.hypot(...r);
  return { ursprung: v(...u), richtung: v(r[0] / l, r[1] / l, r[2] / l) };
};
const treffer = (
  p: [number, number, number],
  n: [number, number, number],
): Flaechentreffer => ({
  punkt: v(...p),
  normale: v(...n),
  abstand: 1,
});
/** Kleinste Kammer, wie die Werkstatt sie neu anlegt. */
const klein = () => ({
  name: "Probe",
  raum: [-6, 0, -6, 6, 6, 6],
  start: [0, 2, 3],
  hindernisse: [] as unknown[],
  muscheln: [{ auf: [-3, 0, -3] }, { auf: [3, 0, -3] }] as unknown[],
});
/** Keine negative Null in Ergebnissen: Sie stünde als „-0“ im Kammertext. */
const ohneMinusNull = (w: unknown) =>
  expect(JSON.stringify(w)).not.toMatch(/-0(?![.\d])/);

describe("rasten", () => {
  it("rundet auf das Raster 0,5, auch an der halben Rasterweite und negativ", () => {
    expect(rasten(0.24)).toBe(0);
    expect(rasten(0.25)).toBe(0.5);
    expect(rasten(-0.26)).toBe(-0.5);
    expect(rasten(1.74)).toBe(1.5);
    expect(Object.is(rasten(-0.1), -0)).toBe(false);
  });
  it("ohne Raster (0) auf eine Nachkommastelle", () => {
    expect(rasten(1.234, 0)).toBe(1.2);
    expect(rasten(-0.04, 0)).toBe(0);
    expect(Object.is(rasten(-0.04, 0), -0)).toBe(false);
  });
});

describe("schnitt", () => {
  const q: Ort = { min: v(-1, -1, -1), max: v(1, 1, 1) };
  it("trifft einen Quader von vorn mit Eintritt und Austritt", () => {
    const t = schnitt(strahl([0, 0, 5], [0, 0, -1]), q)!;
    expect(t.ein).toBeCloseTo(4);
    expect(t.aus).toBeCloseTo(6);
    expect(t.achseEin).toBe("z");
  });
  it("verfehlt daneben und parallel außerhalb", () => {
    expect(schnitt(strahl([3, 0, 5], [0, 0, -1]), q)).toBeNull();
    expect(schnitt(strahl([0, 2, 5], [0, 0, -1]), q)).toBeNull();
  });
  it("Ursprung im Quader: Eintritt hinter dem Ursprung", () => {
    const t = schnitt(strahl([0, 0, 0], [1, 0, 0]), q)!;
    expect(t.ein).toBeLessThan(0);
    expect(t.aus).toBeCloseTo(1);
  });
});

describe("flaecheUnter", () => {
  const leer = { raum: RAUM, hindernisse: [] as Ort[] };
  it("Blick nach unten trifft den Boden mit Normale nach oben", () => {
    const t = flaecheUnter(leer, strahl([1, 3, 1], [0, -1, 0]))!;
    expect(t.punkt).toEqual(v(1, 0, 1));
    expect(t.normale).toEqual(v(0, 1, 0));
  });
  it("Blick nach oben trifft die Decke, zur Seite eine Wand; die Normale zeigt in den Raum", () => {
    expect(flaecheUnter(leer, strahl([0, 3, 0], [0, 1, 0]))!.normale).toEqual(
      v(0, -1, 0),
    );
    const w = flaecheUnter(leer, strahl([0, 3, 0], [1, 0, 0]))!;
    expect(w.punkt.x).toBe(6);
    expect(w.normale).toEqual(v(-1, 0, 0));
  });
  it("ein Hindernis vor der Wand verdeckt sie; seine Seite zeigt zur Kamera", () => {
    const h: Ort = { min: v(2, 0, -1), max: v(3, 2, 1) };
    const t = flaecheUnter(
      { raum: RAUM, hindernisse: [h] },
      strahl([0, 1, 0], [1, 0, 0]),
    )!;
    expect(t.punkt.x).toBe(2);
    expect(t.normale).toEqual(v(-1, 0, 0));
  });
  it("von außerhalb des Raums zählt die gegenüberliegende Innenfläche", () => {
    const t = flaecheUnter(leer, strahl([0, 3, 20], [0, 0, -1]))!;
    expect(t.punkt.z).toBe(-6);
    expect(t.normale).toEqual(v(0, 0, 1));
  });
  it("ein Strahl am Raum vorbei trifft nichts", () => {
    expect(flaecheUnter(leer, strahl([0, 30, 20], [0, 0, -1]))).toBeNull();
  });
  it("ein Hindernis hinter der Kamera zählt nicht", () => {
    const h: Ort = { min: v(-3, 0, -1), max: v(-2, 2, 1) };
    const t = flaecheUnter(
      { raum: RAUM, hindernisse: [h] },
      strahl([0, 1, 0], [1, 0, 0]),
    )!;
    expect(t.punkt.x).toBe(6);
  });
});

describe("platzAuf (Muschel auf einer Fläche)", () => {
  it("Boden „auf“, Decke „unter“, im Raster", () => {
    expect(platzAuf(treffer([1.2, 0, -2.8], [0, 1, 0]))).toEqual({ auf: [1, 0, -3] });
    expect(platzAuf(treffer([1.2, 6, -2.8], [0, -1, 0]))).toEqual({ unter: [1, 6, -3] });
  });
  it("Wand mit waagrechter Richtung in den Raum; die Lage auf der Wand bleibt genau", () => {
    expect(platzAuf(treffer([6, 2.3, 0.1], [-1, 0, 0]))).toEqual({
      wand: [6, 2.5, 0],
      richtung: [-1, 0, 0],
    });
    const p = platzAuf(treffer([0.1, 2.3, -6], [0, 0, 1]));
    expect(p).toEqual({ wand: [0, 2.5, -6], richtung: [0, 0, 1] });
    ohneMinusNull(p);
  });
  it("ohne Raster auf eine Nachkommastelle", () => {
    expect(platzAuf(treffer([1.23, 0, -2.87], [0, 1, 0]), 0)).toEqual({
      auf: [1.2, 0, -2.9],
    });
  });
  it("jeder Platz aus einem Strahl im Raum erfüllt das Kammerformat für Muscheln", () => {
    // Zufällige Strahlen aus dem Raum; jede gesetzte Muschel muss im
    // Kammerformat lesbar sein (Platz, Richtung). Umgebungsregeln (zu nah an
    // der Wand o. ä.) dürfen melden; Fehler am Feld selbst nicht.
    let zufall = 7;
    const z = () => ((zufall = (zufall * 48271) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 200; i++) {
      const s = strahl([z() * 5, 3 + z() * 2, z() * 5], [z(), z(), z()]);
      const t = flaecheUnter({ raum: RAUM, hindernisse: [] }, s);
      if (!t) continue;
      const k = klein();
      k.muscheln.push(platzAuf(t), { auf: [0, 0, 0] });
      const e = leseKammertext(formatiereKammer(k), gedachteDatei("probe"));
      if (e.art === "format") expect(e.meldung).not.toMatch(/Richtung|braucht/);
      else expect(e.art).toBe("kammer");
    }
  });
});

describe("blockAuf", () => {
  it("liegt mit einer Seite auf dem Boden, Kante BLOCKKANTE", () => {
    expect(blockAuf(treffer([0.2, 0, 0.1], [0, 1, 0]), RAUM)).toEqual([
      -1, 0, -1, 1, 2, 1,
    ]);
  });
  it("hängt unter der Decke und steht an einer Wand", () => {
    expect(blockAuf(treffer([0, 6, 0], [0, -1, 0]), RAUM)).toEqual([-1, 4, -1, 1, 6, 1]);
    expect(blockAuf(treffer([6, 3, 0], [-1, 0, 0]), RAUM)).toEqual([4, 2, -1, 6, 4, 1]);
  });
  it("wird an der Raumkante in den Raum geschoben, ohne die Kante zu ändern", () => {
    const b = blockAuf(treffer([5.8, 0, -5.9], [0, 1, 0]), RAUM);
    expect(b).toEqual([4, 0, -6, 6, 2, -4]);
    expect(b[3]! - b[0]!).toBe(BLOCKKANTE);
  });
});

describe("Wählen (elementOrte, elementUnter)", () => {
  it("findet die Muschel vor einer Strömung, in der sie liegt", () => {
    const k = {
      ...klein(),
      stroemungen: [{ bereich: [-6, 0, -6, 6, 6, 0], richtung: [1, 0, 0], staerke: 2 }],
    };
    const s = strahl([-3, 3, -3], [0, -1, 0]);
    expect(elementUnter(k, s)).toEqual({ art: "muscheln", index: 0 });
  });
  it("ohne Körper unter dem Zeiger die Strömung", () => {
    const k = {
      ...klein(),
      stroemungen: [{ bereich: [-6, 0, -6, 6, 6, 0], richtung: [1, 0, 0], staerke: 2 }],
    };
    expect(elementUnter(k, strahl([0, 3, -3], [0, -1, 0]))).toEqual({
      art: "stroemungen",
      index: 0,
    });
  });
  it("nichts hinter der ersten Fläche, nichts im leeren Raum", () => {
    const s = strahl([-3, 3, -3], [0, -1, 0]);
    expect(elementUnter(klein(), s, 1)).toBeNull();
    expect(elementUnter(klein(), strahl([0, 5, -3], [0, 1, 0]))).toBeNull();
  });
  it("der Startpunkt ist wählbar; leere oder fehlende Listen schaden nicht", () => {
    const k = { name: "x", raum: [-6, 0, -6, 6, 6, 6], start: [0, 2, 3], muscheln: [] };
    expect(elementUnter(k, strahl([0, 2, 6], [0, 0, -1]))).toEqual({
      art: "start",
      index: null,
    });
    expect(elementOrte(k).map((e) => e.bezug.art)).toEqual(["start"]);
  });
  it("ungültige Einträge (falsche Zahl der Werte) haben keinen Ort", () => {
    const k = { ...klein(), hindernisse: [[1, 2, 3, 4], "x", null] };
    expect(elementOrte(k).filter((e) => e.bezug.art === "hindernisse")).toEqual([]);
  });
});

describe("verschiebe", () => {
  const d = v(1, 0.5, -1);
  it("Hindernis: beide Ecken; Original bleibt unverändert", () => {
    const k = { ...klein(), hindernisse: [[0, 0, 0, 2, 2, 2]] };
    const n = verschiebe(k, { art: "hindernisse", index: 0 }, d);
    expect(n.hindernisse).toEqual([[1, 0.5, -1, 3, 2.5, 1]]);
    expect(k.hindernisse).toEqual([[0, 0, 0, 2, 2, 2]]);
  });
  it("Orte wandern, Richtungen, Achsen und Normalen bleiben", () => {
    const k = {
      ...klein(),
      stroemungen: [{ bereich: [0, 0, 0, 1, 1, 1], richtung: [1, 0, 0], staerke: 2 }],
      wirbel: [{ mitte: [0, 3, 0], achse: [0, 1, 0], radius: 2, staerke: 1 }],
      roehren: [{ von: [-3, 1, 0], nach: [3, 1, 0] }],
      spiegel: [{ mitte: [0, 2, 0], normale: [1, 0, 0] }],
      steine: [[1, 1, 1]],
    };
    const st = verschiebe(k, { art: "stroemungen", index: 0 }, d).stroemungen as Record<
      string,
      unknown
    >[];
    expect(st[0]).toEqual({
      bereich: [1, 0.5, -1, 2, 1.5, 0],
      richtung: [1, 0, 0],
      staerke: 2,
    });
    const wi = verschiebe(k, { art: "wirbel", index: 0 }, d).wirbel as Record<
      string,
      unknown
    >[];
    expect(wi[0]!.mitte).toEqual([1, 3.5, -1]);
    expect(wi[0]!.achse).toEqual([0, 1, 0]);
    const ro = verschiebe(k, { art: "roehren", index: 0 }, d).roehren as Record<
      string,
      unknown
    >[];
    expect(ro[0]).toEqual({ von: [-2, 1.5, -1], nach: [4, 1.5, -1] });
    const sp = verschiebe(k, { art: "spiegel", index: 0 }, d).spiegel as Record<
      string,
      unknown
    >[];
    expect(sp[0]!.normale).toEqual([1, 0, 0]);
    expect(verschiebe(k, { art: "steine", index: 0 }, d).steine).toEqual([[2, 1.5, 0]]);
  });
  it("Muschel und Startpunkt", () => {
    const k = klein();
    expect(
      (verschiebe(k, { art: "muscheln", index: 1 }, d).muscheln as unknown[])[1],
    ).toEqual({
      auf: [4, 0.5, -4],
    });
    expect(verschiebe(k, { art: "start", index: null }, d).start).toEqual([1, 2.5, 2]);
  });
  it("fehlendes Element: Text bleibt gleich", () => {
    const k = klein();
    expect(verschiebe(k, { art: "muscheln", index: 9 }, d)).toEqual(k);
    expect(verschiebe(k, { art: "tore", index: 0 }, d)).toEqual(k);
  });
  it("keine Rundungsreste und keine negative Null", () => {
    const k = { ...klein(), hindernisse: [[0.1, 0, 0, 0.2, 1, 1]] };
    const n = verschiebe(k, { art: "hindernisse", index: 0 }, v(-0.1, 0, 0.3));
    expect(n.hindernisse).toEqual([[0, 0, 0.3, 0.1, 1, 1.3]]);
    ohneMinusNull(n);
  });
});

describe("versetzeAuf", () => {
  it("Muschel mit Glocke wechselt die Fläche, die Glocke bleibt", () => {
    const k = {
      ...klein(),
      muscheln: [{ auf: [0, 0, 0], glocke: true }, { auf: [1, 0, 0] }],
    };
    const n = versetzeAuf(
      k,
      { art: "muscheln", index: 0 },
      treffer([6, 2, 1], [-1, 0, 0]),
    );
    expect((n.muscheln as unknown[])[0]).toEqual({
      wand: [6, 2, 1],
      richtung: [-1, 0, 0],
      glocke: true,
    });
  });
  it("Schalter behält sein Tor; eine Wandrichtung verschwindet auf dem Boden", () => {
    const k = {
      ...klein(),
      schalter: [{ wand: [6, 2, 0], richtung: [-1, 0, 0], tor: 0 }],
    };
    const n = versetzeAuf(
      k,
      { art: "schalter", index: 0 },
      treffer([1, 0, 1], [0, 1, 0]),
    );
    expect((n.schalter as unknown[])[0]).toEqual({ auf: [1, 0, 1], tor: 0 });
  });
  it("ohne Liste oder ohne Index: unverändert", () => {
    const k = klein();
    expect(
      versetzeAuf(k, { art: "start", index: null }, treffer([1, 0, 1], [0, 1, 0])),
    ).toEqual(k);
  });
});

describe("loesche", () => {
  it("Eintrag einer Liste; der Startpunkt bleibt; eine Dunkelzone verschwindet ganz", () => {
    const k = { ...klein(), dunkelzone: [-6, 0, -6, -2, 4, -2] };
    expect(loesche(k, { art: "muscheln", index: 0 }).muscheln).toEqual([
      { auf: [3, 0, -3] },
    ]);
    expect(loesche(k, { art: "start", index: null })).toEqual(k);
    expect("dunkelzone" in loesche(k, { art: "dunkelzone", index: null })).toBe(false);
  });
  it("letzte Muschel: leere Liste, die Werkstatt meldet „keine Muscheln“", () => {
    let k: Record<string, unknown> = { ...klein(), muscheln: [{ auf: [0, 0, 0] }] };
    k = loesche(k, { art: "muscheln", index: 0 });
    expect(k.muscheln).toEqual([]);
    const e = leseKammertext(formatiereKammer(k), gedachteDatei("probe"));
    expect(e.art).toBe("format");
  });
  it("Tor löschen: spätere Verweise rücken nach, Verweise auf das gelöschte Tor entfallen", () => {
    const k = {
      ...klein(),
      tore: [
        { bereich: [0, 0, 0, 1, 1, 1] },
        { bereich: [2, 0, 0, 3, 1, 1] },
        { bereich: [4, 0, 0, 5, 1, 1] },
      ],
      schalter: [
        { auf: [1, 0, 1], tor: 0 },
        { auf: [2, 0, 1], tor: 1 },
        { auf: [3, 0, 1], tor: 2 },
        { auf: [4, 0, 1], wechselt: [0, 1, 2] },
      ],
      augen: [{ mitte: [0, 2, 0], tor: 2 }],
      sockel: [{ mitte: [0, 1, 0], tor: 1 }],
    };
    const n = loesche(k, { art: "tore", index: 1 });
    expect((n.tore as unknown[]).length).toBe(2);
    expect(n.schalter).toEqual([
      { auf: [1, 0, 1], tor: 0 },
      { auf: [2, 0, 1] },
      { auf: [3, 0, 1], tor: 1 },
      { auf: [4, 0, 1], wechselt: [0, 1] },
    ]);
    expect(n.augen).toEqual([{ mitte: [0, 2, 0], tor: 1 }]);
    expect(n.sockel).toEqual([{ mitte: [0, 1, 0] }]);
    // Original unverändert
    expect((k.schalter[1] as { tor: number }).tor).toBe(1);
  });
  it("einziges Tor löschen: kein Schalter zeigt danach auf ein anderes Tor", () => {
    const k = {
      ...klein(),
      tore: [{ bereich: [0, 0, 0, 1, 1, 1] }],
      schalter: [
        { auf: [1, 0, 1], tor: 0 },
        { auf: [2, 0, 1], wechselt: [0] },
      ],
    };
    const n = loesche(k, { art: "tore", index: 0 });
    expect(n.tore).toEqual([]);
    expect(n.schalter).toEqual([{ auf: [1, 0, 1] }, { auf: [2, 0, 1], wechselt: [] }]);
  });
  it("Index außerhalb der Liste: unverändert", () => {
    const k = klein();
    expect(loesche(k, { art: "muscheln", index: 5 })).toEqual(k);
    expect(loesche(k, { art: "tore", index: 0 })).toEqual(k);
  });
});

describe("fuegeAn", () => {
  it("legt eine fehlende Liste an und nennt den neuen Index", () => {
    const k = klein();
    const { roh, bezug } = fuegeAn(k, "steine", [0, 1, 0]);
    expect(roh.steine).toEqual([[0, 1, 0]]);
    expect(bezug).toEqual({ art: "steine", index: 0 });
    expect("steine" in k).toBe(false);
    expect(fuegeAn(k, "muscheln", { auf: [0, 0, 0] }).bezug.index).toBe(2);
  });
});

describe("pfeilschritt", () => {
  it("Blick nach −z: vor ist −z, rechts ist +x", () => {
    expect(pfeilschritt("vor", 0)).toEqual(v(0, 0, -0.5));
    expect(pfeilschritt("rechts", 0)).toEqual(v(0.5, 0, 0));
    expect(pfeilschritt("links", 0)).toEqual(v(-0.5, 0, 0));
    expect(pfeilschritt("zurueck", 0)).toEqual(v(0, 0, 0.5));
  });
  it("Blick nach −x (Gier 90°): vor ist −x, rechts ist −z", () => {
    expect(pfeilschritt("vor", Math.PI / 2)).toEqual(v(-0.5, 0, 0));
    expect(pfeilschritt("rechts", Math.PI / 2)).toEqual(v(0, 0, -0.5));
  });
  it("schräger Blick wählt die nächste Weltachse; hoch und runter senkrecht", () => {
    expect(pfeilschritt("vor", Math.PI / 4 - 0.01)).toEqual(v(0, 0, -0.5));
    expect(pfeilschritt("vor", Math.PI / 4 + 0.01)).toEqual(v(-0.5, 0, 0));
    expect(pfeilschritt("hoch", 1)).toEqual(v(0, 0.5, 0));
    expect(pfeilschritt("runter", 1, 0.1)).toEqual(v(0, -0.1, 0));
  });
  it("keine negative Null in den Schritten", () => {
    for (const g of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
      for (const t of ["vor", "zurueck", "links", "rechts"] as const)
        ohneMinusNull(pfeilschritt(t, g));
  });
});

describe("Lage im Raster (T249, Befund N5)", () => {
  it("rasterschritt: neben dem Raster zuerst auf die nächste Linie in Schrittrichtung", () => {
    expect(rasterschritt(0.3, 0.5, 0.5)).toBe(0.2);
    expect(rasterschritt(0.3, -0.5, 0.5)).toBe(-0.3);
    expect(rasterschritt(-0.3, 0.5, 0.5)).toBe(0.3);
    expect(rasterschritt(-0.3, -0.5, 0.5)).toBe(-0.2);
    // Auf dem Raster: ganzer Schritt, auch bei 0 und negativen Werten.
    expect(rasterschritt(0, 0.5, 0.5)).toBe(0.5);
    expect(rasterschritt(-2.5, -0.5, 0.5)).toBe(-0.5);
    // Rundungsreste aus Dezimalzahlen gelten als auf dem Raster.
    expect(rasterschritt(0.1 + 0.2 + 0.2, 0.5, 0.5)).toBe(0.5);
    // Raster aus: Feinraster 0,1.
    expect(rasterschritt(0.33, 0.1, 0)).toBe(0.07);
    expect(rasterschritt(0.3, 0.1, 0)).toBe(0.1);
    expect(rasterschritt(0.3, 0, 0.5)).toBe(0);
  });

  it("bezugspunkt: untere Ecke eines Quaders, sonst der erste Ort", () => {
    const k = { ...klein(), hindernisse: [[0.3, 0, 1, 2.3, 2, 3]] };
    expect(bezugspunkt(k, { art: "hindernisse", index: 0 })).toEqual(v(0.3, 0, 1));
    expect(bezugspunkt(k, { art: "muscheln", index: 1 })).toEqual(v(3, 0, -3));
    expect(bezugspunkt(k, { art: "start", index: null })).toEqual(v(0, 2, 3));
    expect(bezugspunkt(k, { art: "muscheln", index: 9 })).toBeNull();
    expect(
      bezugspunkt({ ...k, tore: [{ tor: 1 }] }, { art: "tore", index: 0 }),
    ).toBeNull();
  });

  it("Pfeil an einem Block bei 0,3: erster Schritt auf 0,5, danach ganze Schritte", () => {
    let k: Record<string, unknown> = {
      ...klein(),
      hindernisse: [[0.3, 0, 1, 2.3, 2, 3]],
    };
    const b = { art: "hindernisse", index: 0 };
    const schritt = () => {
      const d = gerasterterSchritt(k, b, pfeilschritt("rechts", 0), 0.5);
      k = verschiebe(k, b, d);
    };
    schritt();
    expect(k.hindernisse).toEqual([[0.5, 0, 1, 2.5, 2, 3]]);
    schritt();
    expect(k.hindernisse).toEqual([[1, 0, 1, 3, 2, 3]]);
    ohneMinusNull(k);
  });

  it("Umschalt + Pfeil formt an der wandernden Seite, nicht am Bezugspunkt", () => {
    const k = { ...klein(), hindernisse: [[0, 0, 0, 2.3, 2, 2]] };
    const b = { art: "hindernisse", index: 0 };
    const seiten = seiteFuer("rechts", 0);
    const d = gerasterterSchritt(k, b, pfeilschritt("rechts", 0), 0.5, seiten);
    expect(d).toEqual(v(0.2, 0, 0));
    expect(forme(k, b, seiten, d).hindernisse).toEqual([[0, 0, 0, 2.5, 2, 2]]);
  });

  it("gerasterterVersatz: die Lage landet auf dem Raster, auch ohne Raster auf 0,1", () => {
    expect(gerasterterVersatz(0.3, 1.1, 0.5)).toBe(1.2);
    expect(gerasterterVersatz(0.3, 0.1, 0.5)).toBe(0.2);
    expect(gerasterterVersatz(0, 0.2, 0.5)).toBe(0);
    expect(gerasterterVersatz(0.33, 0.04, 0)).toBe(0.07);
    expect(Object.is(gerasterterVersatz(-0.5, 0.1, 0.5), -0)).toBe(false);
  });
});

describe("aufEbene", () => {
  it("trifft die waagrechte Ebene vor der Kamera, nicht dahinter und nicht parallel", () => {
    expect(aufEbene(strahl([0, 4, 0], [0, -1, 1]), 2)).toEqual(v(0, 2, 2));
    expect(aufEbene(strahl([0, 4, 0], [0, 1, 1]), 2)).toBeNull();
    expect(aufEbene(strahl([0, 4, 0], [1, 0, 0]), 2)).toBeNull();
  });
});

describe("neuesElement: Grundwerte der Leiste (F07-S04/AK1, T230)", () => {
  const boden = (x: number, z: number) => treffer([x, 0, z], [0, 1, 0]);
  const wand = treffer([6, 2, 0], [-1, 0, 0]);
  const lies = (k: Record<string, unknown>) =>
    leseKammertext(formatiereKammer(k), gedachteDatei("probe"));

  it("Reihenfolge der Leiste: die ersten drei wie im Spike; Wählen und alle 15 Elemente (T231)", () => {
    expect(WERKZEUGE.slice(0, 3)).toEqual(["waehlen", "muschel", "block"]);
    expect(WERKZEUGE).toHaveLength(16);
  });

  it("Wählen setzt nichts; ohne gültigen Raum setzt kein Werkzeug etwas", () => {
    expect(neuesElement("waehlen", boden(0, 0), klein(), 0)).toBeNull();
    for (const w of WERKZEUGE)
      expect(neuesElement(w, boden(0, 0), { ...klein(), raum: [1, 2] }, 0)).toBeNull();
  });

  it("Glocke und Tor nur auf einem Boden", () => {
    expect(neuesElement("glocke", wand, klein(), 0)).toBeNull();
    expect(neuesElement("tor", wand, klein(), 0)).toBeNull();
    expect(neuesElement("tor", treffer([0, 6, 0], [0, -1, 0]), klein(), 0)).toBeNull();
    expect(neuesElement("glocke", boden(0, 0), klein(), 0)).toEqual({
      art: "muscheln",
      wert: { auf: [0, 0, 0], glocke: true },
    });
  });

  it("Strömung: Würfel der Kante 2 auf der Fläche, Stärke 3, Richtung entlang des Blicks", () => {
    expect(neuesElement("stroemung", boden(0, 0), klein(), 0)).toEqual({
      art: "stroemungen",
      wert: { bereich: [-1, 0, -1, 1, 2, 1], richtung: [0, 0, -1], staerke: 3 },
    });
    const w = neuesElement("stroemung", boden(0, 0), klein(), Math.PI / 2)!.wert as {
      richtung: number[];
    };
    expect(w.richtung).toEqual([-1, 0, 0]);
    ohneMinusNull(w);
  });

  it("Tor: Platte quer zum Blick, 2 breit, 3 hoch, 0,5 tief", () => {
    expect(neuesElement("tor", boden(0, -1), klein(), 0)!.wert).toEqual({
      bereich: [-1, 0, -1.25, 1, 3, -0.75],
    });
    expect(neuesElement("tor", boden(0, 0), klein(), Math.PI / 2)!.wert).toEqual({
      bereich: [-0.25, 0, -1, 0.25, 3, 1],
    });
  });

  it("Schalter und Wechselschalter nehmen das zuletzt gesetzte Tor; ohne Tor bleibt es offen", () => {
    expect(neuesElement("schalter", boden(2, 2), klein(), 0)!.wert).toEqual({
      auf: [2, 0, 2],
    });
    expect(neuesElement("wechselschalter", boden(2, 2), klein(), 0)!.wert).toEqual({
      auf: [2, 0, 2],
      wechselt: [],
    });
    const mitToren = {
      ...klein(),
      tore: [{ bereich: [0, 0, 0, 1, 1, 1] }, { bereich: [2, 0, 0, 3, 1, 1] }],
    };
    expect(neuesElement("schalter", wand, mitToren, 0)!.wert).toEqual({
      wand: [6, 2, 0],
      richtung: [-1, 0, 0],
      tor: 1,
    });
    expect(neuesElement("wechselschalter", boden(2, 2), mitToren, 0)!.wert).toEqual({
      auf: [2, 0, 2],
      wechselt: [1],
    });
  });

  it("gesetzt wie im Editor ergeben Tor mit Schalter, Strömung und Glocke eine gültige Kammer", () => {
    let k: Record<string, unknown> = klein();
    const setze = (w: (typeof WERKZEUGE)[number], t: Flaechentreffer) => {
      const neu = neuesElement(w, t, k, 0)!;
      k = fuegeAn(k, neu.art, neu.wert).roh;
    };
    setze("tor", boden(0, -1));
    // Tor ohne Schalter: Die Werkstatt meldet es.
    expect(lies(k).art).toBe("format");
    setze("schalter", boden(3, 2));
    expect(lies(k).art).toBe("kammer");
    setze("stroemung", boden(-4, 3));
    expect(lies(k).art).toBe("kammer");
    setze("glocke", boden(3, -0.5));
    setze("muschel", boden(-3, 0));
    const e = lies(k);
    expect(e.art === "format" ? e.meldung : e.art).toBe("kammer");
  });
});

describe("neuesElement: Elemente der späteren Kapitel (F07-S04/AK1, T231)", () => {
  const boden = (x: number, z: number) => treffer([x, 0, z], [0, 1, 0]);
  const wand = treffer([-6, 2, 0], [1, 0, 0]);
  const decke = treffer([0, 6, 0], [0, -1, 0]);
  const lies = (k: Record<string, unknown>) => {
    const e = leseKammertext(formatiereKammer(k), gedachteDatei("probe"));
    return e.art === "format" ? e.meldung : e.art;
  };
  const baue = (
    schritte: [(typeof WERKZEUGE)[number], Flaechentreffer][],
    k: Record<string, unknown> = klein(),
    gier = 0,
  ) => {
    for (const [w, t] of schritte) {
      const neu = neuesElement(w, t, k, gier);
      expect(neu, w).not.toBeNull();
      k = fuegeAn(k, neu!.art, neu!.wert).roh;
    }
    return k;
  };

  it("Röhre: in Blickrichtung, Länge 6, Achse 1,5 über dem Boden, nur auf einem Boden", () => {
    expect(neuesElement("roehre", boden(0, 0), klein(), 0)!.wert).toEqual({
      von: [0, 1.5, 3],
      nach: [0, 1.5, -3],
    });
    expect(neuesElement("roehre", boden(0, 0), klein(), Math.PI / 2)!.wert).toEqual({
      von: [3, 1.5, 0],
      nach: [-3, 1.5, 0],
    });
    expect(neuesElement("roehre", wand, klein(), 0)).toBeNull();
    // An der Raumkante zurückgeschoben, mit einer freien Einheit vor jeder Öffnung.
    expect(neuesElement("roehre", boden(5.5, -5.5), klein(), 0)!.wert).toEqual({
      von: [4.5, 1.5, 1],
      nach: [4.5, 1.5, -5],
    });
    expect(lies(baue([["roehre", boden(0, 0)]], { ...klein(), start: [4, 2, 4] }))).toBe(
      "kammer",
    );
  });

  it("Wirbel: Mitte über der Fläche, Achse senkrecht, Radius 2, Länge 4", () => {
    expect(neuesElement("wirbel", boden(0, 0), klein(), 0)!.wert).toEqual({
      mitte: [0, 2, 0],
      achse: [0, 1, 0],
      radius: 2,
      staerke: 3,
      laenge: 4,
    });
    expect(lies(baue([["wirbel", boden(0, 0)]]))).toBe("kammer");
  });

  it("Lichtauge mit Tor, Leuchtqualle an der Wand leuchtet in den Raum, Spiegelmuschel zum Betrachter", () => {
    expect(neuesElement("licht", wand, klein(), 0)!.wert).toEqual({
      quelle: [-4.5, 2, 0],
      richtung: [1, 0, 0],
    });
    expect(neuesElement("licht", boden(0, 0), klein(), 0)!.wert).toEqual({
      quelle: [0, 1.5, 0],
      richtung: [0, 0, -1],
    });
    expect(neuesElement("spiegel", boden(0, 0), klein(), 0)!.wert).toEqual({
      mitte: [0, 1.5, 0],
      normale: [0, 0, 1],
    });
    expect(neuesElement("auge", decke, klein(), 0)!.wert).toEqual({ mitte: [0, 4.5, 0] });
    const k = baue([
      ["tor", boden(0, -1)],
      ["auge", boden(4, 2)],
      ["licht", wand],
      ["spiegel", boden(-3, 3)],
    ]);
    expect((k.augen as unknown[])[0]).toEqual({ mitte: [4, 1.5, 2], tor: 0 });
    expect(lies(k)).toBe("kammer");
  });

  it("Leuchtstein schwebt, Sockel ohne Tor sendet Licht, mit Tor öffnet er es", () => {
    expect(neuesElement("stein", boden(-3, 3), klein(), 0)!.wert).toEqual([-3, 1.5, 3]);
    expect(neuesElement("sockel", boden(3, 3), klein(), 0)!.wert).toEqual({
      mitte: [3, 0.5, 3],
      richtung: [0, 0, -1],
    });
    expect(
      lies(
        baue([
          ["stein", boden(-3, 3)],
          ["sockel", boden(3, 3)],
        ]),
      ),
    ).toBe("kammer");
    const mitTor = baue([
      ["tor", boden(0, -1)],
      ["stein", boden(-3, 3)],
      ["sockel", boden(3, 3)],
    ]);
    expect((mitTor.sockel as unknown[])[0]).toEqual({ mitte: [3, 0.5, 3], tor: 0 });
    expect(lies(mitTor)).toBe("kammer");
  });

  it("Dunkelzone: Würfel der Kante 4; eine zweite ersetzt die erste", () => {
    const k = baue([["dunkelzone", boden(-3, -3)]]);
    expect(k.dunkelzone).toEqual([-5, 0, -5, -1, 4, -1]);
    expect(lies(k)).toBe("kammer");
    const neu = neuesElement("dunkelzone", boden(3, -3), k, 0)!;
    const { roh, bezug } = fuegeAn(k, neu.art, neu.wert);
    expect(bezug).toEqual({ art: "dunkelzone", index: null });
    expect(roh.dunkelzone).toEqual([1, 0, -5, 5, 4, -1]);
  });

  it("keine negative Null in den Werten, für alle Werkzeuge und Blickrichtungen", () => {
    for (const w of WERKZEUGE)
      for (const g of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
        for (const t of [boden(0, 0), wand, decke])
          ohneMinusNull(neuesElement(w, t, klein(), g));
  });
});

describe("Formen (F07-S04/AK2, T232)", () => {
  const k = () => ({
    ...klein(),
    hindernisse: [[0, 0, 0, 2, 2, 2]],
    tore: [{ bereich: [-1, 0, -1, 1, 3, -0.5] }],
    stroemungen: [{ bereich: [3, 0, 3, 5, 2, 5], richtung: [1, 0, 0], staerke: 3 }],
    dunkelzone: [-5, 0, -5, -2, 3, -2],
  });
  const e = (art: string, index: number | null = 0) => ({ art, index });

  it("quaderVon: Block, Tor, Strömung, Dunkelzone; sonst nichts", () => {
    expect(quaderVon(k(), e("hindernisse"))).toEqual([0, 0, 0, 2, 2, 2]);
    expect(quaderVon(k(), e("tore"))).toEqual([-1, 0, -1, 1, 3, -0.5]);
    expect(quaderVon(k(), e("stroemungen"))).toEqual([3, 0, 3, 5, 2, 5]);
    expect(quaderVon(k(), e("dunkelzone", null))).toEqual([-5, 0, -5, -2, 3, -2]);
    expect(quaderVon(k(), e("muscheln"))).toBeNull();
    expect(quaderVon(k(), e("start", null))).toBeNull();
    expect(quaderVon(k(), e("hindernisse", 3))).toBeNull();
  });

  it("nur die genannten Seiten wandern; Richtung und Stärke der Strömung bleiben", () => {
    const n = forme(k(), e("hindernisse"), { x: "max", z: "min" }, v(1, 5, -0.5));
    expect(n.hindernisse).toEqual([[0, 0, -0.5, 3, 2, 2]]);
    const s = forme(k(), e("stroemungen"), { y: "max" }, v(0, 1, 0));
    expect((s.stroemungen as unknown[])[0]).toEqual({
      bereich: [3, 0, 3, 5, 3, 5],
      richtung: [1, 0, 0],
      staerke: 3,
    });
    expect(
      forme(k(), e("dunkelzone", null), { x: "min" }, v(-1, 0, 0)).dunkelzone,
    ).toEqual([-6, 0, -5, -2, 3, -2]);
    expect(
      (forme(k(), e("tore"), { x: "max" }, v(1, 0, 0)).tore as unknown[])[0],
    ).toEqual({
      bereich: [-1, 0, -1, 2, 3, -0.5],
    });
  });

  it("Randwert: keine Kante unter MINDESTKANTE, keine Seite springt über die andere", () => {
    const n = forme(k(), e("hindernisse"), { x: "max" }, v(-5, 0, 0));
    expect((n.hindernisse as number[][])[0]![3]).toBe(MINDESTKANTE);
    const m = forme(k(), e("hindernisse"), { y: "min" }, v(0, 5, 0));
    expect((m.hindernisse as number[][])[0]![1]).toBe(2 - MINDESTKANTE);
  });

  it("andere Elemente und fehlende Einträge bleiben unverändert; das Original auch", () => {
    const vorher = k();
    expect(forme(vorher, e("muscheln"), { x: "max" }, v(1, 0, 0))).toEqual(k());
    expect(forme(vorher, e("hindernisse", 4), { x: "max" }, v(1, 0, 0))).toEqual(k());
    forme(vorher, e("hindernisse"), { x: "max" }, v(1, 0, 0));
    expect(vorher.hindernisse).toEqual([[0, 0, 0, 2, 2, 2]]);
  });

  it("seiteFuer: rechte, hintere und obere Seite bezogen auf den Blick", () => {
    expect(seiteFuer("rechts", 0)).toEqual({ x: "max" });
    expect(seiteFuer("links", 0)).toEqual({ x: "max" });
    expect(seiteFuer("vor", 0)).toEqual({ z: "min" });
    expect(seiteFuer("zurueck", 0)).toEqual({ z: "min" });
    expect(seiteFuer("rechts", Math.PI / 2)).toEqual({ z: "min" });
    expect(seiteFuer("vor", Math.PI / 2)).toEqual({ x: "min" });
    expect(seiteFuer("hoch", 1)).toEqual({ y: "max" });
  });

  it("Umschalt + Pfeil rechts vergrößert, links verkleinert dieselbe Seite", () => {
    const groesser = forme(
      k(),
      e("hindernisse"),
      seiteFuer("rechts", 0),
      pfeilschritt("rechts", 0),
    );
    expect((groesser.hindernisse as number[][])[0]).toEqual([0, 0, 0, 2.5, 2, 2]);
    const kleiner = forme(
      k(),
      e("hindernisse"),
      seiteFuer("links", 0),
      pfeilschritt("links", 0),
    );
    expect((kleiner.hindernisse as number[][])[0]).toEqual([0, 0, 0, 1.5, 2, 2]);
    const weiter = forme(
      k(),
      e("hindernisse"),
      seiteFuer("vor", 0),
      pfeilschritt("vor", 0),
    );
    expect((weiter.hindernisse as number[][])[0]).toEqual([0, 0, -0.5, 2, 2, 2]);
  });

  it("eckeAm: die dem Griff nächsten Seiten, auch genau in der Mitte", () => {
    const q = [0, 0, 0, 2, 2, 2];
    expect(eckeAm(q, v(1.8, 2, 0.2))).toEqual({ x: "max", z: "min" });
    expect(eckeAm(q, v(0.1, 2, 1.9))).toEqual({ x: "min", z: "max" });
    expect(eckeAm(q, v(1, 2, 1))).toEqual({ x: "max", z: "max" });
  });
});
