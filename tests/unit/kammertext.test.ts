// Kammertext der Werkstatt lesen (F07-S03/AK6, AK7; T201).
// Prüfliste „fremde Eingabe“ (Konventionen, Abschnitt 7, M42): Größe,
// unvollständige und ungültige Eingabe, Reihenfolge der Prüfungen.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  fehlerzeile,
  formatiereKammer,
  gedachteDatei,
  GRENZEN,
  leseKammertext,
} from "../../src/werkstatt/kammertext";
import { kapitelAus, kennungAus } from "../../src/welt/kammerformat";

const DATEI = gedachteDatei("probe");
const KAMMERN = readdirSync("kammern")
  .filter((d) => /^\d/.test(d))
  .map((d) => ({ d, text: readFileSync(`kammern/${d}`, "utf-8") }));

/** Kleinste gültige Kammer, wie sie die Werkstatt neu anlegt (F07-S02/AK1). */
const klein = (extra: Record<string, unknown> = {}) =>
  JSON.stringify(
    {
      name: "Probe",
      raum: [-6, 0, -6, 6, 6, 6],
      start: [0, 2, 3],
      hindernisse: [],
      muscheln: [{ auf: [-3, 0, -3] }, { auf: [3, 0, -3] }],
      ...extra,
    },
    null,
    2,
  );

describe("Gedachter Dateiname eigener Kammern", () => {
  it("Kapitel jenseits des Spiels, Kennung mit eigenem Präfix, Sonderzeichen entfernt", () => {
    expect(kapitelAus(DATEI)).toBe(99);
    expect(kennungAus(DATEI)).toBe("eigene-probe");
    expect(gedachteDatei("A/../b c")).toBe("kammern/99-01-eigene-bc.json");
  });
});

describe("Kammertext lesen (F07-S03/AK6, AK7)", () => {
  it("alle 30 Kammern des Spiels werden gelesen und halten die Grenzen ein", () => {
    expect(KAMMERN.length).toBe(30);
    for (const { d, text } of KAMMERN) {
      const e = leseKammertext(text, DATEI);
      expect(e.art, `${d}: ${"meldung" in e ? e.meldung : ""}`).toBe("kammer");
    }
  });

  it("eine kleinste Kammer ist gültig; auch eine Dunkelzone ist erlaubt", () => {
    expect(leseKammertext(klein(), DATEI).art).toBe("kammer");
    const mitZone = leseKammertext(klein({ dunkelzone: [-6, 0, -6, -2, 4, -2] }), DATEI);
    expect(mitZone.art, "meldung" in mitZone ? mitZone.meldung : "").toBe("kammer");
  });

  it("unvollständiger Text: Zeile des Fehlers und Meldung aus dem Textkatalog", () => {
    const text = klein().replace('"start"', '"start" 1');
    const e = leseKammertext(text, DATEI);
    expect(e.art).toBe("syntax");
    if (e.art !== "syntax") return;
    const zeileStart = text.split("\n").findIndex((z) => z.includes('"start"')) + 1;
    expect(e.zeile).toBe(zeileStart);
    expect(e.meldung).toContain(`Zeile ${zeileStart}`);
  });

  it("offene Klammer am Ende: letzte Zeile", () => {
    const text = klein().slice(0, -1);
    const e = leseKammertext(text, DATEI);
    expect(e.art).toBe("syntax");
    if (e.art === "syntax") expect(e.zeile).toBe(text.split("\n").length);
  });

  it("Text ohne Objekt wird abgewiesen", () => {
    for (const text of ["[]", "42", "null", '"Kammer"'])
      expect(leseKammertext(text, DATEI).art, text).toBe("syntax");
  });

  it("Fehlerzeile auch aus Meldungen mit Zeichenposition", () => {
    expect(fehlerzeile("a\nb\nc", "Unexpected token in JSON at position 4")).toBe(3);
    expect(fehlerzeile("a\nb", "Bad control character (line 2 column 1)")).toBe(2);
    expect(fehlerzeile("a", "etwas anderes")).toBeNull();
  });
});

describe("Größengrenzen (F07-S03/AK6, Befund H1 der Prüfung Phase 12)", () => {
  it("Tippfehler -160 statt -16: abgewiesen, bevor das Kammerformat rechnet", () => {
    const e = leseKammertext(klein({ raum: [-160, 0, -16, 16, 12, 16] }), DATEI);
    expect(e.art).toBe("grenze");
    if (e.art === "grenze") expect(e.feld).toBe("raum");
  });

  it("Randwerte: genau an der Grenze gültig, eine Einheit darüber abgewiesen", () => {
    const w = GRENZEN.raumWaagrecht;
    const h = GRENZEN.raumHoehe;
    expect(
      leseKammertext(klein({ raum: [-w / 2, 0, -w / 2, w / 2, h, w / 2] }), DATEI).art,
    ).toBe("kammer");
    expect(
      leseKammertext(klein({ raum: [-w / 2, 0, -6, w / 2 + 1, 6, 6] }), DATEI).art,
    ).toBe("grenze");
    expect(
      leseKammertext(klein({ raum: [-6, 0, -w / 2, 6, 6, w / 2 + 1] }), DATEI).art,
    ).toBe("grenze");
    expect(leseKammertext(klein({ raum: [-6, 0, -6, 6, h + 1, 6] }), DATEI).art).toBe(
      "grenze",
    );
  });

  it("zu viele Einträge je Elementart, zu langer Name", () => {
    const viele = (n: number) => Array.from({ length: n }, () => [0, 0, 0, 1, 1, 1]);
    const h = leseKammertext(
      klein({ hindernisse: viele(GRENZEN.hindernisse + 1) }),
      DATEI,
    );
    expect(h.art).toBe("grenze");
    if (h.art === "grenze") expect(h.feld).toBe("hindernisse");
    const s = leseKammertext(klein({ steine: viele(GRENZEN.jeElementart + 1) }), DATEI);
    expect(s.art).toBe("grenze");
    const n = leseKammertext(klein({ name: "x".repeat(GRENZEN.nameZeichen + 1) }), DATEI);
    expect(n.art).toBe("grenze");
    expect(
      leseKammertext(klein({ name: "ä".repeat(GRENZEN.nameZeichen) }), DATEI).art,
    ).toBe("kammer");
  });

  it("jede Zahl über der Zahlengrenze wird abgewiesen, auch verschachtelt", () => {
    const g = GRENZEN.zahl;
    const w = leseKammertext(
      klein({
        wirbel: [{ mitte: [0, 2, 0], achse: [0, 1, 0], radius: g + 1, staerke: 1 }],
      }),
      DATEI,
    );
    expect(w.art).toBe("grenze");
    if (w.art === "grenze") expect(w.feld).toBe("wirbel");
    expect(leseKammertext(klein({ start: [0, 2, -g - 1] }), DATEI).art).toBe("grenze");
    // Genau an der Grenze greift das Kammerformat, nicht die Zahlengrenze.
    expect(leseKammertext(klein({ start: [0, 2, g] }), DATEI).art).toBe("format");
  });

  it("zu großer Text wird vor dem Lesen abgewiesen, auch wenn er kein JSON ist", () => {
    const e = leseKammertext("{" + " ".repeat(GRENZEN.textBytes) + "}", DATEI);
    expect(e.art).toBe("zu-gross");
    // Mehrbyte-Zeichen zählen nach Bytes, nicht nach Zeichen.
    const umlaute = klein({ beschreibung: "ä".repeat(GRENZEN.textBytes / 2) });
    expect(leseKammertext(umlaute, DATEI).art).toBe("zu-gross");
  });

  it("Grenzen liegen beim Zwei- bis Dreifachen der Kammern des Spiels", () => {
    let hindernisse = 0;
    let kante = 0;
    for (const { text } of KAMMERN) {
      const k = JSON.parse(text) as { raum: number[]; hindernisse: unknown[] };
      hindernisse = Math.max(hindernisse, k.hindernisse.length);
      kante = Math.max(kante, k.raum[3]! - k.raum[0]!, k.raum[5]! - k.raum[2]!);
    }
    expect(GRENZEN.hindernisse).toBeGreaterThanOrEqual(2 * hindernisse);
    expect(GRENZEN.raumWaagrecht).toBeGreaterThan(kante);
  });
});

describe("Kammertext formatieren", () => {
  it("Listen aus Zahlen in einer Zeile, sonst zwei Leerzeichen Einzug; Inhalt unverändert", () => {
    const roh = {
      name: "x",
      raum: [-6, 0, -6.5, 6, 6, 6],
      hindernisse: [[1, 2, 3, 4, 5, 6]],
      m: [{ auf: [1e-3, 0, -3] }],
      leer: [],
    };
    const t = formatiereKammer(roh);
    expect(t).toContain('"raum": [-6, 0, -6.5, 6, 6, 6]');
    expect(t).toContain("[1, 2, 3, 4, 5, 6]");
    expect(t).toContain('"auf": [0.001, 0, -3]');
    expect(JSON.parse(t)).toEqual(roh);
    for (const { text } of KAMMERN) {
      const r = JSON.parse(text) as unknown;
      expect(JSON.parse(formatiereKammer(r))).toEqual(r);
    }
  });
});

describe("Fehler des Kammerformats", () => {
  it("ein Kammerfehler wird als Ergebnis gemeldet, nicht geworfen", () => {
    const e = leseKammertext(klein({ muscheln: [{ auf: [-3, 0, -3] }] }), DATEI);
    expect(e.art).toBe("format");
  });

  it("unsinnige Werte führen zu Meldungen, nie zu einem Absturz", () => {
    const faelle = [
      { raum: "groß" },
      { raum: [0, 0, 0, 0, 0, 0] },
      { start: null },
      { muscheln: [1, 2] },
      { hindernisse: [[1, 2]] },
      { name: 7 },
      { tore: [{}] },
      { schalter: [{ auf: [0, 0, 0], tor: 9 }] },
      { steine: [[1e9, 0, 0]] },
      { wirbel: [{ mitte: [0, 2, 0], achse: [0, 1, 0], radius: 1e9, staerke: 1 }] },
    ];
    for (const f of faelle) {
      const e = leseKammertext(klein(f), DATEI);
      expect(["format", "grenze"], JSON.stringify(f)).toContain(e.art);
    }
  });
});
