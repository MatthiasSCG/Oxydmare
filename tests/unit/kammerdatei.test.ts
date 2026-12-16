// Eigene Kammer als Datei sichern und laden (F07-S06, T205).
// Prüfliste „fremde Eingabe“ (M42): Größe, ungültige Datei, fremde Felder,
// HTML im Namen, doppelte Namen.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  dateiname,
  kammerAusDatei,
  zuGrosseDatei,
} from "../../src/werkstatt/kammerdatei";
import { GRENZEN } from "../../src/werkstatt/kammertext";
import { KAMMERFELDER } from "../../src/werkstatt/kammerdatei";
import { leseKammer, ordneKammerdateien } from "../../src/welt/kammerformat";

const text = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    name: "Meine Grotte",
    raum: [-6, 0, -6, 6, 6, 6],
    start: [0, 2, 3],
    hindernisse: [],
    muscheln: [{ auf: [-3, 0, -3] }, { auf: [3, 0, -3] }],
    ...extra,
  });

describe("Datei sichern (F07-S06/AK1)", () => {
  it("Dateiname aus dem Namen, nur Kleinbuchstaben, Ziffern und Bindestriche", () => {
    expect(dateiname({ name: "Meine Grotte" })).toBe("meine-grotte.json");
    expect(dateiname({ name: "Über <b>Höhen</b> & Tiefen!" })).toBe(
      "ueber-b-hoehen-b-tiefen.json",
    );
  });
});

describe("Datei laden (F07-S06/AK2, AK4)", () => {
  it("gültige Datei: eigene Kammer in Arbeit, Inhalt gleich, eindeutige Kennung", () => {
    const t = text();
    const e = kammerAusDatei(t, ["meine-grotte"]);
    expect(e.art).toBe("geladen");
    if (e.art !== "geladen") return;
    expect(e.kammer).toMatchObject({
      id: "meine-grotte-2",
      name: "Meine Grotte",
      freigegeben: false,
      geloest: false,
    });
    // Seit T219 neu formatiert, inhaltlich gleich.
    expect(JSON.parse(e.kammer.text)).toEqual(JSON.parse(t));
  });

  it("Befund M7: unbekannte Felder der obersten Ebene werden beim Laden entfernt (F07-S06/AK4)", () => {
    const e = kammerAusDatei(text({ fremd: { a: 1 }, skript: "<script>" }), []);
    expect(e.art).toBe("geladen");
    if (e.art !== "geladen") return;
    const roh = JSON.parse(e.kammer.text) as Record<string, unknown>;
    expect(roh).not.toHaveProperty("fremd");
    expect(roh).not.toHaveProperty("skript");
    expect(
      Object.keys(roh).every((k) => (KAMMERFELDER as readonly string[]).includes(k)),
    ).toBe(true);
  });

  it("ungültige, zu große oder regelwidrige Dateien werden abgewiesen", () => {
    for (const t of [
      "kein JSON",
      "[]",
      text({ raum: [-100, 0, -6, 6, 6, 6] }),
      text({ muscheln: [{ auf: [-3, 0, -3] }] }),
      text({ name: "" }),
      text({ beschreibung: "x".repeat(GRENZEN.textBytes) }),
    ]) {
      const e = kammerAusDatei(t, []);
      expect(e.art, t.slice(0, 40)).toBe("abgewiesen");
      if (e.art === "abgewiesen")
        expect(e.meldung).toMatch(/^Die Datei wurde nicht geladen\./);
    }
  });

  it("Größe wird vor dem Lesen geprüft", () => {
    expect(zuGrosseDatei(GRENZEN.textBytes)).toBe(false);
    expect(zuGrosseDatei(GRENZEN.textBytes + 1)).toBe(true);
  });

  it("HTML im Namen bleibt reiner Text; fremde Felder werden nicht ausgewertet", () => {
    const t = text({ name: "<img src=x onerror=alert(1)>", fremd: { a: 1 } });
    const e = kammerAusDatei(t, []);
    // Fremde Felder lehnt das Kammerformat ab oder übergeht sie; nie wird etwas ausgeführt.
    if (e.art === "geladen") expect(e.kammer.name).toBe("<img src=x onerror=alert(1)>");
    else expect(e.meldung).toBeTruthy();
  });
});

describe("Übernahme in das Spiel (F07-S06/AK3)", () => {
  it("der Inhalt einer gesicherten Datei ist nach Umbenennen eine gültige Kammerdatei", () => {
    const t = text();
    const pfad = "kammern/9-01-meine-grotte.json";
    expect(() => ordneKammerdateien([pfad])).not.toThrow();
    expect(() => leseKammer(JSON.parse(t), pfad)).not.toThrow();
    // Ohne Umbenennen nach der Regel scheitert das Laden der Kammerfolge.
    expect(() =>
      ordneKammerdateien([`kammern/${dateiname({ name: "Meine Grotte" })}`]),
    ).toThrow();
  });

  it("eine echte Kammer des Spiels lässt sich als Datei laden", () => {
    const t = readFileSync("kammern/5-06-lichtgrund.json", "utf-8");
    const e = kammerAusDatei(t, []);
    expect(e.art).toBe("geladen");
  });
});
