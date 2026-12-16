// Speicher für eigene Kammern (F07-S01/AK3, AK4; T199).
// Prüfliste „fremde Eingabe“ (M42): beschädigte gespeicherte Daten,
// voller und gesperrter Speicher, Gleichzeitigkeit zweier Tabs.
import { describe, expect, it } from "vitest";
import {
  EIGENE_SCHLUESSEL,
  ERSATZ_PRAEFIX,
  jetzt,
  ladeEigene,
  neueId,
  speichereEigene,
  type EigeneKammer,
} from "../../src/werkstatt/eigenekammern";
import { FORTSCHRITTSCHLUESSEL } from "../../src/fortschritt";
import { SPEICHERSCHLUESSEL } from "../../src/einstellungen";

/** Speicher wie im Browser, wahlweise voll oder gesperrt. */
function speicher(
  start: Record<string, string> = {},
  art: "ok" | "voll" | "gesperrt" = "ok",
) {
  const daten = new Map(Object.entries(start));
  return {
    daten,
    getItem: (k: string) => {
      if (art === "gesperrt") throw new Error("SecurityError");
      return daten.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (art !== "ok") throw new Error("QuotaExceededError");
      daten.set(k, v);
    },
  };
}

const kammer = (id: string, extra: Partial<EigeneKammer> = {}): EigeneKammer => ({
  id,
  name: `Kammer ${id}`,
  text: "{}",
  freigegeben: false,
  geloest: false,
  geaendert: "2026-11-26T15:00:00Z",
  ...extra,
});

const beiseite = (s: ReturnType<typeof speicher>) =>
  [...s.daten.keys()].filter((k) => k.startsWith(ERSATZ_PRAEFIX));

describe("Eigene Kammern speichern und laden (F07-S01/AK4)", () => {
  it("leerer Speicher: leere Liste, speichern und wieder laden", () => {
    const s = speicher();
    const b = ladeEigene(s);
    expect(b).toMatchObject({
      kammern: [],
      stand: 0,
      schreibgeschuetzt: false,
      meldungen: [],
    });
    const e = speichereEigene(s, {
      ...b,
      kammern: [kammer("a"), kammer("b", { geloest: true })],
    });
    expect(e).toEqual({ art: "gespeichert", stand: 1 });
    const neu = ladeEigene(s);
    expect(neu.kammern.map((k) => k.id)).toEqual(["a", "b"]);
    expect(neu.kammern[1]!.geloest).toBe(true);
    expect(neu.stand).toBe(1);
  });

  it("AK3: Fortschritt und Einstellungen des Spiels bleiben unberührt", () => {
    const s = speicher({ [FORTSCHRITTSCHLUESSEL]: "F", [SPEICHERSCHLUESSEL]: "E" });
    speichereEigene(s, { ...ladeEigene(s), kammern: [kammer("a")] });
    expect(s.daten.get(FORTSCHRITTSCHLUESSEL)).toBe("F");
    expect(s.daten.get(SPEICHERSCHLUESSEL)).toBe("E");
    expect(EIGENE_SCHLUESSEL.startsWith("oxydmare.")).toBe(true);
  });

  it("ein beschädigter Eintrag lässt die übrigen unberührt und wird beiseitegelegt", () => {
    const roh = {
      stand: 4,
      kammern: [kammer("a"), { id: "B!", name: 3 }, kammer("c"), kammer("a")],
    };
    const s = speicher({ [EIGENE_SCHLUESSEL]: JSON.stringify(roh) });
    const b = ladeEigene(s);
    expect(b.kammern.map((k) => k.id)).toEqual(["a", "c"]);
    expect(b.meldungen).toHaveLength(1);
    expect(b.meldungen[0]).toContain("2 eigene Kammern");
    expect(b.schreibgeschuetzt).toBe(false);
    const ab = beiseite(s);
    expect(ab).toHaveLength(1);
    expect(JSON.parse(s.daten.get(ab[0]!)!)).toEqual([roh.kammern[1], roh.kammern[3]]);
    // Beim nächsten Öffnen nichts Neues beiseite, keine Meldung mehr.
    const wieder = ladeEigene(s);
    expect(wieder.meldungen).toEqual([]);
    expect(beiseite(s)).toHaveLength(1);
    expect(wieder.kammern.map((k) => k.id)).toEqual(["a", "c"]);
  });

  it("Befund M4: lesbares JSON ohne Liste oder mit krummem Stand blockiert das Speichern nicht", () => {
    for (const kaputt of [
      '{"stand": 3}',
      '{"stand": 1.5, "kammern": []}',
      "null",
      "[]",
    ]) {
      const s = speicher({ [EIGENE_SCHLUESSEL]: kaputt });
      const b = ladeEigene(s);
      expect(beiseite(s), kaputt).toHaveLength(1);
      // Gespeichert statt Konflikt, und kein zweites Beiseitelegen.
      expect(speichereEigene(s, { ...b, kammern: [kammer("n")] }).art, kaputt).toBe(
        "gespeichert",
      );
      expect(ladeEigene(s).kammern.map((k) => k.id)).toEqual(["n"]);
      expect(beiseite(s), kaputt).toHaveLength(1);
    }
  });

  it("unlesbarer Gesamtstand wird beiseitegelegt, nie überschrieben", () => {
    const kaputt = '{"stand": 3, "kammern": [ {"id": "a"';
    const s = speicher({ [EIGENE_SCHLUESSEL]: kaputt });
    const b = ladeEigene(s);
    expect(b.kammern).toEqual([]);
    expect(b.meldungen).toHaveLength(1);
    const ab = beiseite(s);
    expect(s.daten.get(ab[0]!)).toBe(kaputt);
    // Erst danach darf neu gespeichert werden.
    expect(speichereEigene(s, { ...b, kammern: [kammer("n")] }).art).toBe("gespeichert");
    expect(s.daten.get(ab[0]!)).toBe(kaputt);
    expect(ladeEigene(s).kammern.map((k) => k.id)).toEqual(["n"]);
  });

  it("lässt sich ein unlesbarer Stand nicht beiseitelegen, wird nichts gespeichert", () => {
    const kaputt = "kein JSON";
    const s = speicher({ [EIGENE_SCHLUESSEL]: kaputt }, "voll");
    const b = ladeEigene(s);
    expect(b.schreibgeschuetzt).toBe(true);
    expect(speichereEigene(s, { ...b, kammern: [kammer("n")] }).art).toBe("fehler");
    expect(s.daten.get(EIGENE_SCHLUESSEL)).toBe(kaputt);
  });

  it("voller Speicher: Schreibfehler wird gemeldet", () => {
    const s = speicher({}, "voll");
    const e = speichereEigene(s, { ...ladeEigene(s), kammern: [kammer("a")] });
    expect(e.art).toBe("fehler");
    if (e.art === "fehler") expect(e.meldung).toMatch(/voll/);
  });

  it("gesperrter Speicher: Meldung, schreibgeschützt, kein Absturz", () => {
    const s = speicher({}, "gesperrt");
    const b = ladeEigene(s);
    expect(b.schreibgeschuetzt).toBe(true);
    expect(b.meldungen).toHaveLength(1);
    expect(speichereEigene(s, b).art).toBe("fehler");
    expect(ladeEigene(null).schreibgeschuetzt).toBe(true);
  });

  it("zwei Tabs: wer mit einem veralteten Stand speichert, überschreibt nichts", () => {
    const s = speicher();
    const tab1 = ladeEigene(s);
    const tab2 = ladeEigene(s);
    expect(speichereEigene(s, { ...tab1, kammern: [kammer("eins")] }).art).toBe(
      "gespeichert",
    );
    const e = speichereEigene(s, { ...tab2, kammern: [kammer("zwei")] });
    expect(e.art).toBe("konflikt");
    expect(ladeEigene(s).kammern.map((k) => k.id)).toEqual(["eins"]);
  });

  it("nur bekannte Felder werden übernommen; zu großer Text oder Name gilt als beschädigt", () => {
    const roh = {
      stand: 1,
      kammern: [
        { ...kammer("a"), fremd: "<script>" },
        kammer("b", { text: "x".repeat(17 * 1024) }),
        kammer("c", { name: "n".repeat(41) }),
        kammer("d", { geaendert: "gestern" }),
      ],
    };
    const b = ladeEigene(speicher({ [EIGENE_SCHLUESSEL]: JSON.stringify(roh) }));
    expect(b.kammern).toEqual([kammer("a")]);
  });
});

describe("Kennung und Zeitstempel", () => {
  it("Kennung aus dem Namen, eindeutig, nur erlaubte Zeichen", () => {
    expect(neueId("Meine Höhle", [])).toBe("meine-hoehle");
    expect(neueId("Meine Höhle", ["meine-hoehle", "meine-hoehle-2"])).toBe(
      "meine-hoehle-3",
    );
    expect(neueId("!!!", [])).toBe("kammer");
    expect(neueId("x".repeat(80), [])).toHaveLength(30);
  });

  it("Zeitstempel in UTC auf die Sekunde", () => {
    expect(jetzt()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  });
});
