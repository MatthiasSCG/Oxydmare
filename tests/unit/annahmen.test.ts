// Annahmen der Lösbarkeitsprüfung sind erzwungen (T143, Lernlog L015).
//
// Jede Annahme steht im Code als ANNAHME(Kennung) mit einer Zeile
// „Erzwungen: "Stelle"“. Der Test verlangt: Die Stelle kommt im Kammerformat
// vor, und mindestens ein Test trägt die Kennung als Gegenbeispiel. So kann
// keine Annahme nur im Kommentar stehen.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const QUELLEN = ["src/welt/erreichbarkeit.ts", "src/welt/schwierigkeit.ts"];
const FORMAT = readFileSync("src/welt/kammerformat.ts", "utf-8");
const TESTS = readdirSync("tests/unit")
  .filter((d) => d.endsWith(".test.ts") && d !== "annahmen.test.ts")
  .map((d) => readFileSync(`tests/unit/${d}`, "utf-8"))
  .join("\n");

interface Annahme {
  kennung: string;
  stelle: string | null;
  datei: string;
}

function annahmen(): Annahme[] {
  const liste: Annahme[] = [];
  for (const datei of QUELLEN) {
    const text = readFileSync(datei, "utf-8");
    for (const m of text.matchAll(
      /ANNAHME\(([A-Z-]+)\)([\s\S]*?)(?=ANNAHME\(|\*\/|\n\n|$)/g,
    )) {
      const erzwungen = /Erzwungen: "([^"]+)"/.exec(m[2]!);
      liste.push({ kennung: m[1]!, stelle: erzwungen ? erzwungen[1]! : null, datei });
    }
  }
  return liste;
}

describe("Annahmen der Lösbarkeitsprüfung (T143, Lernlog L015)", () => {
  const liste = annahmen();

  it("die Annahmen sind gefunden", () => {
    expect(liste.map((a) => a.kennung).sort()).toEqual([
      "GLOCKE",
      "LETZTE-BAHN",
      "LICHT-EINBAHN",
      "LICHT-PERLE",
      "STEIN-EINBAHN",
      "STEIN-SOCKEL",
      "WECHSEL-EINBAHN",
      "WECHSEL-TOR",
      "WIRBEL",
    ]);
  });

  for (const a of liste) {
    it(`ANNAHME(${a.kennung}) ist im Kammerformat erzwungen und durch ein Gegenbeispiel getestet`, () => {
      expect(a.stelle, `${a.datei}: Zeile „Erzwungen: …“ fehlt`).not.toBeNull();
      expect(FORMAT, `Stelle „${a.stelle}“ fehlt im Kammerformat`).toContain(a.stelle!);
      expect(TESTS, `kein Test trägt ANNAHME-${a.kennung}`).toContain(
        `ANNAHME-${a.kennung}`,
      );
    });
  }
});
