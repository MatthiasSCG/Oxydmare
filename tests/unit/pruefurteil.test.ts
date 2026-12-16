// Urteil der Prüfung beim Bauen und Einordnung der Schwierigkeit (F07-S03, T203).
import { describe, expect, it } from "vitest";
import { ZUSTANDSGRENZE, type Erreichbarkeit } from "../../src/welt/erreichbarkeit";
import { aehnlichesKapitel, MASS_JE_KAPITEL } from "../../src/werkstatt/einordnung";
import { freigebbar, urteil } from "../../src/werkstatt/pruefurteil";

const ergebnis = (teil: Partial<Erreichbarkeit>) => ({
  nr: 1,
  art: "ergebnis" as const,
  ms: 1,
  ergebnis: {
    muscheln: [],
    schalter: [],
    offeneTore: [],
    zustaende: 1,
    aussperrungen: 0,
    steine: [],
    sockel: [],
    ...teil,
  } as Erreichbarkeit,
});

describe("Urteil (F07-S03/AK2, AK4)", () => {
  it("lösbar ohne Falle: freigebbar", () => {
    const u = urteil(ergebnis({}));
    expect(u.art).toBe("loesbar");
    expect(freigebbar(u)).toBe(true);
  });

  it("unerreichbare Muscheln: nicht freigebbar, Muscheln mit Namen, die erste zum Hervorheben", () => {
    const u = urteil(ergebnis({ muscheln: [0, 3] }));
    expect(u).toMatchObject({ art: "unloesbar", element: { art: "muscheln", index: 0 } });
    // Seit T204 nennt die Meldung die Muscheln statt nur ihrer Zahl (F07-S03/AK2).
    if (u.art === "unloesbar")
      expect(u.meldung).toContain("Muschel Nr. 1 und Muschel Nr. 4");
    expect(freigebbar(u)).toBe(false);
    expect(urteil(ergebnis({ muscheln: [1] }))).toMatchObject({ art: "unloesbar" });
  });

  it("mögliche Falle sperrt die Freigabe wie bei den Kammern des Spiels", () => {
    const u = urteil(ergebnis({ aussperrungen: 1 }));
    expect(u.art).toBe("falle");
    expect(freigebbar(u)).toBe(false);
  });

  it("Zustandsgrenze und andere Fehler: verständliche Meldung, nicht freigebbar", () => {
    const z = urteil({
      nr: 1,
      art: "fehler",
      ms: 0,
      meldung: "Mehr als 256 Zustände: …",
    });
    expect(z).toMatchObject({ art: "fehler" });
    if (z.art === "fehler") expect(z.meldung).toContain("zu verwickelt");
    expect(freigebbar(z)).toBe(false);
    expect(freigebbar(urteil({ nr: 1, art: "abgebrochen" }))).toBe(false);
    expect(freigebbar(null)).toBe(false);
  });

  it("Befund N2: unerwarteter Abbruch erscheint nicht technisch; Zustandsgrenze an fester Wendung erkannt", () => {
    const u = urteil({
      nr: 1,
      art: "fehler",
      ms: 0,
      meldung: "Uncaught RangeError: Array buffer allocation failed",
    });
    expect(u).toMatchObject({ art: "fehler", element: null });
    if (u.art === "fehler") {
      expect(u.meldung).toContain("unerwartet abgebrochen");
      expect(u.meldung).not.toContain("RangeError");
    }
    const z = urteil({
      nr: 1,
      art: "fehler",
      ms: 0,
      meldung: `Mehr als 256 Zustände: ${ZUSTANDSGRENZE}.`,
    });
    if (z.art === "fehler") expect(z.meldung).toContain("zu verwickelt");
  });

  it("T204: zugebauter Startpunkt in Alltagssprache, Startpunkt zum Hervorheben", () => {
    const z = urteil({
      nr: 1,
      art: "fehler",
      ms: 0,
      meldung: "Startpunkt liegt nicht frei.",
    });
    expect(z).toMatchObject({ art: "fehler", element: { art: "start", index: null } });
    if (z.art === "fehler") {
      expect(z.meldung).toContain("Startpunkt ist zugebaut");
      expect(z.meldung).not.toContain("gescheitert");
    }
    expect(freigebbar(z)).toBe(false);
  });
});

describe("Einordnung der Schwierigkeit (F07-S03/AK5)", () => {
  it("Tabelle mit fünf Kapiteln zu je sechs Kammern", () => {
    expect(Object.keys(MASS_JE_KAPITEL)).toEqual(["1", "2", "3", "4", "5"]);
    for (const w of Object.values(MASS_JE_KAPITEL)) expect(w).toHaveLength(6);
  });

  it("nächstes Kapitel nach der mittleren Kammer", () => {
    expect(aehnlichesKapitel(13.3)).toBe(1);
    expect(aehnlichesKapitel(14.2)).toBe(4);
    expect(aehnlichesKapitel(16.5)).toBe(2);
    expect(aehnlichesKapitel(18.4)).toBe(5);
    expect(aehnlichesKapitel(0)).toBe(1);
    expect(aehnlichesKapitel(99)).toBe(5);
  });
});
