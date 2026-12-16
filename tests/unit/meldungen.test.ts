import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inAlltagssprache, ortAus, unerreichbar } from "../../src/werkstatt/meldungen";
import { leseKammertext } from "../../src/werkstatt/kammertext";

// Meldungen der Kammerprüfung in Alltagssprache (F07-S03/AK1, T204).

/**
 * Alle Fehlerstellen des Kammerformats als Textvorlage, gelesen aus dem
 * Quelltext. So fällt jede neue Fehlerstelle unter denselben Test.
 */
function fehlerstellen(): string[] {
  const quelle = readFileSync("src/welt/kammerformat.ts", "utf-8");
  const muster = /new Kammerfehler\(\s*(`(?:\\.|[^`])*`|"(?:\\.|[^"])*")/g;
  return [...quelle.matchAll(muster)].map((m) => m[1]!.slice(1, -1));
}

/** Platzhalter einer Vorlage mit Beispielwerten füllen, wie sie das Kammerformat einsetzt. */
function beispiel(vorlage: string): string {
  const werte: Record<string, string> = {
    wo: "stroemungen[1]",
    name: "muscheln[2]",
    bereich: "tore[0]",
    was: "hindernisse[3]",
    a: "wirbel[0]",
    b: "roehren[1]",
    i: "0",
    j: "1",
    k: "2",
    t: "0",
  };
  return vorlage.replace(
    /\$\{([^}]+)\}/g,
    (_, ausdruck: string) => werte[ausdruck.trim()] ?? "2",
  );
}

/**
 * Nur für die Dateien des Spiels erreichbar, nie in der Werkstatt: Die
 * Werkstatt bildet den Dateinamen selbst (gedachteDatei) und liest keine
 * Kapitelliste; der Dateiname wird beim Weiterreichen eines Fehlers vorn
 * angefügt.
 */
const NUR_SPIELDATEIEN = [
  /Dateiname muss/,
  /^\$\{wo\}: muss eine Liste sein$/,
  /^\$\{wo\}: \[\$\{i\}\]\./,
  /Kapitelnummer doppelt/,
  /^\$\{wo\}: Kapitel \$\{k\.kapitel\}/,
  /^\$\{datei\}: \$\{f\.message\}$/,
];

/** Bezeichner des Kammerformats, die in einer Meldung für Spieler nicht stehen dürfen. */
const TECHNISCH = [
  /\[\d+\]/,
  /\b[a-z]+\.[a-z]+\b/,
  // Erlaubt sind Feldnamen in Anführungszeichen: So stehen sie im Text, den
  // der Spieler schreibt, etwa „glocke“ oder ein Beispiel wie "name": "…".
  /(?<![A-Za-zÄÖÜäöüß„"])(hindernisse|muscheln|schalter|tore|stroemungen|roehren|wirbel|licht|spiegel|augen|steine|stein|sockel|start|raum|dunkelzone|name|staerke|laenge)(?![A-Za-zÄÖÜäöüß“"])/,
  /Objekt|Torindex|Mindestkoordinate|Höchstkoordinate|achsparallel|zuzüglich|Auslöseabstand|Kammerfehler|\$\{/,
];

describe("Jede Fehlerstelle des Kammerformats in Alltagssprache (F07-S03/AK1)", () => {
  const alle = fehlerstellen();

  it("alle 107 Fehlerstellen werden gefunden", () => {
    // Ändert sich die Zahl, ist eine Stelle hinzugekommen oder entfallen;
    // der Test unten prüft sie dann mit. 100 bis T204, sechs neue für
    // Leuchtqualle und Lichtauge in T235, eine für die Raumwand in T246.
    expect(alle.length).toBe(107);
  });

  const werkstatt = alle.filter((v) => !NUR_SPIELDATEIEN.some((m) => m.test(v)));

  it("ausgenommen sind nur die acht Stellen, die allein Dateien des Spiels betreffen", () => {
    // Dateiname, Kapitelliste (fünf Stellen) und das Voranstellen des Dateinamens.
    expect(alle.length - werkstatt.length).toBe(8);
  });

  it.each(werkstatt.map((v) => [v]))("„%s“ ist ohne technische Bezeichner", (vorlage) => {
    const m = inAlltagssprache(`99-01-x.json: ${beispiel(vorlage)}`);
    for (const t of TECHNISCH) expect(m.text, `${t} in „${m.text}“`).not.toMatch(t);
    expect(m.text).toMatch(/^Fehler: \S/);
    expect(m.text).toMatch(/\.$/);
    // Der Dateiname steht nicht in der Meldung.
    expect(m.text).not.toContain(".json");
  });

  it("Befund M5: Stellen mit Torzahl auch bei keinem und einem Tor ohne technische Bezeichner", () => {
    const mitTorzahl = werkstatt.filter((v) => v.includes("${torzahl - 1}"));
    expect(mitTorzahl.length).toBeGreaterThanOrEqual(4);
    for (const vorlage of mitTorzahl)
      for (const grenze of ["-1", "0"]) {
        const m = inAlltagssprache(
          beispiel(vorlage.replaceAll("${torzahl - 1}", grenze)),
        );
        for (const t of TECHNISCH) expect(m.text, m.text).not.toMatch(t);
        expect(m.text).not.toContain("bis -1");
      }
  });

  it("jede Stelle mit Verweis auf ein Element nennt es und liefert es zum Hervorheben", () => {
    for (const vorlage of werkstatt) {
      const technisch = beispiel(vorlage);
      if (!/[a-z]\[\d+\]|^start|^dunkelzone|^raum/.test(technisch)) continue;
      expect(inAlltagssprache(technisch).element, technisch).not.toBeNull();
    }
  });
});

describe("Beispiele", () => {
  it("Verweise werden zu Namen mit Nummer ab 1", () => {
    expect(inAlltagssprache("99-01-x.json: schalter[0] berührt tore[1]")).toEqual({
      text: "Fehler: Schalter Nr. 1 berührt Tor Nr. 2 (im Text Tor-Nummer 1).",
      element: { art: "schalter", index: 0 },
    });
  });

  it("Unterfeld eines Elements", () => {
    expect(inAlltagssprache("stroemungen[1].richtung darf nicht null sein").text).toBe(
      "Fehler: Richtung von Strömung Nr. 2 darf nicht aus lauter Nullen bestehen.",
    );
  });

  it("Startpunkt", () => {
    const m = inAlltagssprache("start liegt nicht im raum");
    expect(m.text).toBe("Fehler: Der Startpunkt liegt nicht im Raum.");
    expect(m.element).toEqual({ art: "start", index: null });
  });

  it("Abbruch der Lösbarkeitsprüfung: Startpunkt zugebaut", () => {
    const m = inAlltagssprache("Startpunkt liegt nicht frei.");
    expect(m.text).toContain("Startpunkt ist zugebaut");
    expect(m.element).toEqual({ art: "start", index: null });
  });

  it("kein doppeltes „steht“ bei Wechselschaltern", () => {
    const t = inAlltagssprache(
      "schalter[0]: Wechselschalter zu nah an tore[1] (mindestens 2)",
    ).text;
    expect(t).not.toMatch(/steht steht/);
    expect(t).toContain("Der Wechselschalter steht zu nah an Tor Nr. 2");
  });

  it("Befunde der Durchsicht: kein „liegt steht“, kein „ein Leuchtquallen“, kein doppelter Listenname", () => {
    expect(inAlltagssprache("start liegt zu nah an der Wand (mindestens 0,5)").text).toBe(
      "Fehler: Der Startpunkt liegt zu nah an der Wand; nötig sind mindestens 0,5 Einheiten Abstand.",
    );
    expect(
      inAlltagssprache(
        "spiegel und augen brauchen mindestens ein licht (oder einen Lichtsockel)",
      ).text,
    ).toBe(
      "Fehler: Spiegelmuscheln und Lichtaugen brauchen mindestens eine Leuchtqualle oder einen Sockel, der Licht aussendet.",
    );
    expect(
      inAlltagssprache(
        "steine: Leuchtsteine nicht mit Röhren oder unüberwindbaren Strömungen",
      ).text,
    ).toBe(
      "Fehler: Leuchtsteine gehen nicht zusammen mit Strömungsröhren oder Strömungen, gegen die die Perle nicht ankommt.",
    );
    // Ein Listenname vor einer Zahl bleibt: „Muscheln: 3 Paare …“.
    expect(
      inAlltagssprache("muscheln: 9 Paare, höchstens 8 (Zahl der Zeichen)").text,
    ).toMatch(/^Fehler: Muscheln: 9 Paare/);
  });

  it("Befund M5: Verweis auf ein Tor in einer Kammer ohne Tor", () => {
    for (const t of [
      "schalter[0].tor muss ein Torindex von 0 bis -1 sein",
      "schalter[0].wechselt muss eine Liste verschiedener Torindizes von 0 bis -1 sein",
      "augen[1].tor muss ein Torindex von 0 bis -1 sein",
    ]) {
      const m = inAlltagssprache(t).text;
      expect(m, t).toContain("hat noch keins");
      expect(m, t).not.toContain("-1");
    }
  });

  it("Befund N10: Dezimalkomma, Sätze ohne falsches Pronomen", () => {
    expect(
      inAlltagssprache(
        "muscheln[0]: Träger nur 0.20 dick, mindestens 0.35 (sonst von der Rückseite berührbar)",
      ).text,
    ).toContain("nur 0,20 dick, nötig sind 0,35");
    expect(inAlltagssprache("start liegt in Reichweite von steine[0]").text).toBe(
      "Fehler: Der Startpunkt liegt zu nah an Leuchtstein Nr. 1; die Perle würde gleich beim Start daran stoßen.",
    );
    expect(inAlltagssprache("schalter[0] braucht „auf“, „unter“ oder „wand“").text).toBe(
      "Fehler: Schalter Nr. 1 braucht eine Ortsangabe: „auf“, „unter“ oder „wand“.",
    );
  });

  it("unbekannte Meldung bleibt lesbar und ohne Element", () => {
    expect(inAlltagssprache("etwas ganz anderes")).toEqual({
      text: "Fehler: Etwas ganz anderes.",
      element: null,
    });
  });

  it("unerreichbare Muscheln mit Namen (F07-S03/AK2)", () => {
    expect(unerreichbar([2])).toBe("Nicht lösbar: Muschel Nr. 3 ist nicht erreichbar.");
    expect(unerreichbar([0, 1, 4])).toBe(
      "Nicht lösbar: Muschel Nr. 1, Muschel Nr. 2 und Muschel Nr. 5 sind nicht erreichbar.",
    );
  });
});

describe("Ort zum Hervorheben im Raum", () => {
  const roh = {
    start: [0, 2, 3],
    hindernisse: [[-2, 0, -1, 2, 2, 1]],
    muscheln: [{ auf: [-3, 0, -3] }, { wand: [3, 1, 6] }],
    roehren: [{ von: [0, 1, 0], nach: [4, 1, 0], weite: 2 }],
    tore: [{ bereich: [1, 0, 1, 2, 3, 2] }],
    dunkelzone: [-6, 0, -6, -2, 4, -2],
  };

  it("Quader, Punkt, Röhre und Felder ohne Liste", () => {
    expect(ortAus(roh, { art: "hindernisse", index: 0 })).toEqual({
      min: { x: -2, y: 0, z: -1 },
      max: { x: 2, y: 2, z: 1 },
    });
    expect(ortAus(roh, { art: "muscheln", index: 1 })!.min.x).toBeCloseTo(2.4, 9);
    expect(ortAus(roh, { art: "roehren", index: 0 })).toEqual({
      min: { x: -1, y: 0, z: -1 },
      max: { x: 5, y: 2, z: 1 },
    });
    expect(ortAus(roh, { art: "tore", index: 0 })!.max).toEqual({ x: 2, y: 3, z: 2 });
    expect(ortAus(roh, { art: "start", index: null })!.min.y).toBeCloseTo(1.4, 9);
    expect(ortAus(roh, { art: "dunkelzone", index: null })!.max.x).toBe(-2);
  });

  it("vertauschte Ecken ergeben trotzdem einen gültigen Quader", () => {
    expect(
      ortAus({ hindernisse: [[2, 2, 1, -2, 0, -1]] }, { art: "hindernisse", index: 0 }),
    ).toEqual({
      min: { x: -2, y: 0, z: -1 },
      max: { x: 2, y: 2, z: 1 },
    });
  });

  it("fehlende, unvollständige oder ungültige Angaben ergeben keinen Ort", () => {
    expect(ortAus(roh, null)).toBeNull();
    expect(ortAus(roh, { art: "hindernisse", index: 5 })).toBeNull();
    expect(
      ortAus({ hindernisse: [[1, 2, "x", 4, 5, 6]] }, { art: "hindernisse", index: 0 }),
    ).toBeNull();
    expect(
      ortAus({ start: [0, Number.NaN, 0] }, { art: "start", index: null }),
    ).toBeNull();
    expect(ortAus("kein Objekt", { art: "start", index: null })).toBeNull();
    expect(
      ortAus({ muscheln: [{ auf: [1, 2] }] }, { art: "muscheln", index: 0 }),
    ).toBeNull();
  });
});

describe("Werkstatt liest den Text und meldet in Alltagssprache", () => {
  const kammer = (zusatz: Record<string, unknown>) =>
    JSON.stringify({
      name: "Probe",
      raum: [-6, 0, -6, 6, 6, 6],
      start: [0, 2, 3],
      hindernisse: [],
      muscheln: [{ auf: [-3, 0, -3] }, { auf: [3, 0, -3] }],
      ...zusatz,
    });

  it("Startpunkt außerhalb des Raums", () => {
    const e = leseKammertext(kammer({ start: [0, 2, 9] }), "99-01-probe.json");
    expect(e.art).toBe("format");
    if (e.art !== "format") return;
    expect(e.meldung).toBe("Fehler: Der Startpunkt liegt nicht im Raum.");
    expect(e.ort).not.toBeNull();
  });

  it("Befund H1: eine eigene Kammer ohne Muscheln ist keine gültige Kammer", () => {
    const e = leseKammertext(kammer({ muscheln: [] }), "99-01-probe.json");
    expect(e.art).toBe("format");
    if (e.art === "format") expect(e.meldung).toContain("keine Muscheln");
  });

  it("Befund N6: tief verschachtelter Text sprengt das Lesen nicht", () => {
    const tief = `{"name": "x", "raum": ${"[".repeat(7000)}${"]".repeat(7000)}}`;
    expect(() => leseKammertext(tief, "99-01-probe.json")).not.toThrow();
    expect(leseKammertext(tief, "99-01-probe.json").art).not.toBe("kammer");
  });

  it("Hindernis mit vertauschten Ecken: Element und Ort", () => {
    const e = leseKammertext(
      kammer({
        hindernisse: [
          [-2, 0, -1, 2, 2, 1],
          [3, 3, 3, 1, 1, 1],
        ],
      }),
      "99-01-probe.json",
    );
    expect(e.art).toBe("format");
    if (e.art !== "format") return;
    expect(e.meldung).toContain("Hindernis Nr. 2");
    expect(e.meldung).toContain("die ersten drei Zahlen");
    expect(e.ort).toEqual({ min: { x: 1, y: 1, z: 1 }, max: { x: 3, y: 3, z: 3 } });
  });
});
