import { describe, expect, it } from "vitest";
import {
  FORTSCHRITTSCHLUESSEL,
  ladeFortschritt,
  leererFortschritt,
  nachLoesung,
  speichereFortschritt,
  startindex,
  waehlbar,
} from "../../src/fortschritt";
import { kennungAus } from "../../src/welt/kammerformat";
import { KAMMERN, KENNUNGEN } from "../../src/welt/kammern";

const K = ["paare", "hoehen", "stroeme", "tore"];

function speicher(start?: string) {
  const daten = new Map<string, string>();
  if (start !== undefined) daten.set(FORTSCHRITTSCHLUESSEL, start);
  return {
    getItem: (k: string) => daten.get(k) ?? null,
    setItem: (k: string, v: string) => void daten.set(k, v),
    daten,
  };
}

describe("Fortschritt (F04-S02)", () => {
  it("Kennung aus dem Dateinamen ohne Nummer und Endung", () => {
    expect(kennungAus("kammern/02-hoehen.json")).toBe("hoehen");
    expect(kennungAus("kammern/strom.json")).toBe("strom");
    expect(KENNUNGEN).toHaveLength(KAMMERN.length);
    expect(new Set(KENNUNGEN).size).toBe(KENNUNGEN.length);
  });

  it("AK1, AK2: gespeicherter Fortschritt führt beim nächsten Start in die nächste Kammer", () => {
    const s = speicher();
    const f = nachLoesung(leererFortschritt(), "paare", "hoehen");
    speichereFortschritt(s, f);
    const geladen = ladeFortschritt(s, K);
    expect(geladen).toEqual({ geloest: ["paare"], aktuell: "hoehen" });
    expect(startindex(geladen, K)).toBe(1);
  });

  it("erneutes Lösen zählt eine Kammer nicht doppelt", () => {
    let f = nachLoesung(leererFortschritt(), "paare", "hoehen");
    f = nachLoesung(f, "paare", "hoehen");
    expect(f.geloest).toEqual(["paare"]);
  });

  it("ohne oder mit beschädigtem Speicherstand beginnt das Spiel vorn", () => {
    for (const roh of [undefined, "{kaputt", "42", '{"geloest":"x","aktuell":7}']) {
      const f = ladeFortschritt(speicher(roh), K);
      expect(f).toEqual(leererFortschritt());
      expect(startindex(f, K)).toBe(0);
    }
    expect(ladeFortschritt(null, K)).toEqual(leererFortschritt());
  });

  it("entfernte Kammern werden beim Laden verworfen", () => {
    const s = speicher(
      JSON.stringify({ geloest: ["paare", "alt", "paare"], aktuell: "alt" }),
    );
    expect(ladeFortschritt(s, K)).toEqual({ geloest: ["paare"], aktuell: null });
  });

  it("ein voller Speicher bricht das Spiel nicht ab", () => {
    const voll = {
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => speichereFortschritt(voll, leererFortschritt())).not.toThrow();
  });

  it("F04-S01/AK3: gelöste und die nächste Kammer sind wählbar, spätere verschlossen", () => {
    expect(waehlbar(leererFortschritt(), K)).toEqual([true, false, false, false]);
    const f = nachLoesung(leererFortschritt(), "paare", "hoehen");
    expect(waehlbar(f, K)).toEqual([true, true, false, false]);
    // Nach Wechsel zurück in Kammer 1 bleibt Kammer 2 als nächste wählbar.
    expect(waehlbar({ ...f, aktuell: "paare" }, K)).toEqual([true, true, false, false]);
    // Alle gelöst: alles wählbar.
    expect(waehlbar({ geloest: K, aktuell: "paare" }, K)).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });
});
