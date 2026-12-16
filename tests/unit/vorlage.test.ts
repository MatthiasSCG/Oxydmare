// Kammer des Spiels als Vorlage (F07-S07, T237). Randwerte nach M46 und
// M47: Name genau an der Grenze und darüber, leerer Fortschritt, alle 30
// Kammern als Vorlage.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { T } from "../../src/texte";
import { gedachteDatei, GRENZEN, leseKammertext } from "../../src/werkstatt/kammertext";
import { abwandlungsname, vorlagen, vorlageText } from "../../src/werkstatt/vorlage";

const ZUSATZ = T.werkstatt.vorlage.zusatz;
const KAMMERN = readdirSync("kammern")
  .filter((d) => /^\d/.test(d))
  .sort()
  .map((d) => JSON.parse(readFileSync(`kammern/${d}`, "utf-8")) as { name: string });

describe("abwandlungsname (F07-S07/AK1)", () => {
  it("hängt den Zusatz an", () => {
    expect(abwandlungsname("Riffspalt")).toBe(`Riffspalt${ZUSATZ}`);
  });
  it("genau an der Grenze ungekürzt, ein Zeichen darüber gekürzt", () => {
    const platz = GRENZEN.nameZeichen - [...ZUSATZ].length;
    const genau = "a".repeat(platz);
    expect(abwandlungsname(genau)).toBe(`${genau}${ZUSATZ}`);
    expect([...abwandlungsname(`${genau}b`)].length).toBe(GRENZEN.nameZeichen);
    expect(abwandlungsname(`${genau}b`)).toBe(`${genau}${ZUSATZ}`);
  });
  it("Umlaute zählen als ein Zeichen; ein Leerzeichen am Schnitt entfällt", () => {
    const platz = GRENZEN.nameZeichen - [...ZUSATZ].length;
    const name = `${"ü".repeat(platz - 1)} Rest`;
    expect(abwandlungsname(name)).toBe(`${"ü".repeat(platz - 1)}${ZUSATZ}`);
  });
  it("leerer Name ergibt nur den Zusatz ohne Leerzeichen am Anfang", () => {
    expect(abwandlungsname("")).toBe(ZUSATZ.trimStart());
  });
});

describe("vorlageText (F07-S07/AK1, AK2)", () => {
  it("jede der 30 Kammern ergibt eine gültige eigene Kammer mit neuem Namen", () => {
    expect(KAMMERN).toHaveLength(30);
    for (const k of KAMMERN) {
      const e = leseKammertext(vorlageText(k, k.name), gedachteDatei("vorlage"));
      expect(e.art, k.name).toBe("kammer");
      if (e.art === "kammer") expect(e.kammer.name).toBe(abwandlungsname(k.name));
    }
  });
  it("die Rohdaten der Kammer des Spiels bleiben unverändert (AK2)", () => {
    const k = structuredClone(KAMMERN[0]!);
    const vorher = JSON.stringify(k);
    vorlageText(k, k.name);
    expect(JSON.stringify(k)).toBe(vorher);
  });
});

describe("vorlagen (F07-S07/AK3)", () => {
  const namen = ["A", "B", "C"];
  const kennungen = ["a", "b", "c"];
  it("nur gelöste Kammern, mit ihrer Nummer in der Folge", () => {
    expect(vorlagen(namen, kennungen, ["c", "a"])).toEqual([
      { nr: 0, name: "A" },
      { nr: 2, name: "C" },
    ]);
  });
  it("nichts gelöst: leere Auswahl; unbekannte Kennungen zählen nicht", () => {
    expect(vorlagen(namen, kennungen, [])).toEqual([]);
    expect(vorlagen(namen, kennungen, ["x"])).toEqual([]);
  });
});
