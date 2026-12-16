import { describe, expect, it } from "vitest";
import { naechstes, type Rechteck } from "../../src/ui/fokusnavigation";

// Wahl des nächsten Bedienelements in einer Richtung (F01-S09/AK4, T215).

const r = (x: number, y: number, b = 100, h = 30): Rechteck => ({ x, y, b, h });

/** Spalte aus fünf Knöpfen wie die Hauptseite des Menüs. */
const spalte = [0, 40, 80, 120, 160].map((y) => r(0, y));

describe("Richtungswahl über Rechtecken", () => {
  it("runter und hoch in einer Spalte wählen den Nachbarn", () => {
    const ohne = (i: number) => spalte.filter((_, j) => j !== i);
    expect(ohne(1)[naechstes(spalte[1]!, ohne(1), "runter")]).toBe(spalte[2]);
    expect(ohne(1)[naechstes(spalte[1]!, ohne(1), "hoch")]).toBe(spalte[0]);
  });

  it("am Ende der Spalte läuft runter zum Anfang um, hoch zum Ende", () => {
    const andere = spalte.slice(0, 4);
    expect(andere[naechstes(spalte[4]!, andere, "runter")]).toBe(spalte[0]);
    const obere = spalte.slice(1);
    expect(obere[naechstes(spalte[0]!, obere, "hoch")]).toBe(spalte[4]);
  });

  it("links und rechts laufen nicht um", () => {
    expect(naechstes(spalte[0]!, spalte.slice(1), "rechts")).toBe(-1);
    expect(naechstes(spalte[0]!, spalte.slice(1), "links")).toBe(-1);
  });

  it("Zeile nebeneinander: rechts wählt den nächsten Knopf rechts, nicht den darunter", () => {
    const zeile = [r(0, 0, 80), r(90, 0, 80), r(180, 0, 80), r(0, 40, 80)];
    const andere = zeile.slice(1);
    expect(andere[naechstes(zeile[0]!, andere, "rechts")]).toBe(zeile[1]);
    expect(andere[naechstes(zeile[0]!, andere, "runter")]).toBe(zeile[3]);
  });

  it("runter wählt das Element, das quer am nächsten liegt", () => {
    // Regler oben über zwei Knöpfen nebeneinander (Einstellungsseite).
    const regler = r(150, 0, 200);
    const knoepfe = [r(0, 50, 150), r(260, 50, 150)];
    expect(naechstes(regler, knoepfe, "runter")).toBe(1);
  });

  it("Raster der Kammerauswahl: runter bleibt in der Spalte", () => {
    const raster: Rechteck[] = [];
    for (let z = 0; z < 3; z++)
      for (let s = 0; s < 3; s++) raster.push(r(s * 110, z * 40));
    const von = raster[4]!;
    const andere = raster.filter((x) => x !== von);
    expect(andere[naechstes(von, andere, "runter")]).toBe(raster[7]);
    expect(andere[naechstes(von, andere, "links")]).toBe(raster[3]);
    expect(andere[naechstes(von, andere, "hoch")]).toBe(raster[1]);
  });

  it("Befund T215: runter wählt die nächste Zeile, auch wenn ihr Schalter seitlich versetzt steht", () => {
    // Einstellungsseite: Regler „Hintergrundklang“, darunter der Schalter
    // „Klang aus“ links in der Spalte, darunter wieder ein Regler.
    const regler1 = r(200, 0, 200, 20);
    const schalter = r(200, 30, 16, 16);
    const regler2 = r(200, 60, 200, 20);
    expect(naechstes(regler1, [schalter, regler2], "runter")).toBe(0);
    expect(naechstes(regler2, [regler1, schalter], "hoch")).toBe(1);
  });

  it("links und rechts bleiben in der Zeile, auch wenn darüber etwas weiter rechts liegt", () => {
    const schalter = r(200, 30, 16, 16);
    const reglerDarueber = r(200, 0, 200, 20);
    expect(naechstes(schalter, [reglerDarueber], "rechts")).toBe(-1);
  });

  it("ohne Kandidaten oder nur auf gleicher Höhe: kein Ziel", () => {
    expect(naechstes(r(0, 0), [], "runter")).toBe(-1);
    expect(naechstes(r(0, 0), [r(0, 0)], "runter")).toBe(-1);
  });
});
