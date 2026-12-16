import { describe, expect, it } from "vitest";
import {
  AKTIONEN,
  anzeigename,
  aktivIn,
  belege,
  BELEGUNG_SCHLUESSEL,
  gesperrt,
  istSpieltaste,
  ladeBelegung,
  leere,
  namen,
  padAusRoh,
  padBelege,
  padErlaubt,
  speichereBelegung,
  STANDARD_PAD,
  STANDARD_TASTEN,
  tastenAusRoh,
  tastenname,
  type Tastenbelegung,
} from "../../src/belegung";
import { padmeldung, tastenmeldung } from "../../src/ui/belegungsseiten";

// Belegung von Tastatur und Gamepad (F01-S10, T260, T261).

const taste = (code: string, name = code) => ({ code, name });

/** Speicher wie localStorage, auf Wunsch voll. */
function speicher(start: Record<string, string> = {}, voll = false) {
  const daten = new Map(Object.entries(start));
  return {
    daten,
    getItem: (k: string) => daten.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (voll) throw new Error("QuotaExceededError");
      daten.set(k, v);
    },
    removeItem: (k: string) => void daten.delete(k),
  };
}

const belegt = (r: ReturnType<typeof belege>): Tastenbelegung => {
  if (r.art !== "belegt") throw new Error(`erwartet belegt, war ${r.art}`);
  return r.belegung;
};

describe("Standardbelegung der Tastatur", () => {
  it("jede Bewegung hat eine Taste, keine Taste ist doppelt, keine gesperrt", () => {
    const codes = AKTIONEN.flatMap((a) =>
      STANDARD_TASTEN[a].flatMap((x) => (x ? [x.code] : [])),
    );
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.some(gesperrt)).toBe(false);
    for (const a of AKTIONEN) expect(namen(STANDARD_TASTEN, a).length).toBeGreaterThan(0);
    // Prüfung beim Laden lässt den Standard unverändert durch.
    expect(tastenAusRoh(JSON.parse(JSON.stringify(STANDARD_TASTEN)))).toEqual(
      STANDARD_TASTEN,
    );
  });

  it("Umschalt links und rechts sind eine Taste", () => {
    expect(aktivIn(STANDARD_TASTEN, "ab", new Set(["ShiftLeft"]))).toBe(true);
    expect(aktivIn(STANDARD_TASTEN, "ab", new Set(["ShiftRight"]))).toBe(true);
    expect(istSpieltaste(STANDARD_TASTEN, "ShiftRight")).toBe(true);
    expect(istSpieltaste(STANDARD_TASTEN, "KeyH")).toBe(false);
  });
});

describe("Belegen (F01-S10/AK2 bis AK4)", () => {
  it("freie Taste auf einen Platz: alte Taste ist danach ohne Wirkung", () => {
    const b = belegt(belege(STANDARD_TASTEN, "vor", 0, taste("KeyI", "I")));
    expect(b.vor[0]).toEqual({ code: "KeyI", name: "I" });
    expect(aktivIn(b, "vor", new Set(["KeyI"]))).toBe(true);
    expect(aktivIn(b, "vor", new Set(["KeyW"]))).toBe(false);
    expect(istSpieltaste(b, "KeyW")).toBe(false);
    // Unverändert geblieben: der Standard selbst.
    expect(STANDARD_TASTEN.vor[0]?.code).toBe("KeyW");
  });

  it("schon belegte Taste: die Plätze tauschen", () => {
    const r = belege(STANDARD_TASTEN, "vor", 0, taste("KeyS", "S"));
    expect(r).toMatchObject({
      art: "belegt",
      getauscht: { aktion: "zurueck", platz: 0 },
    });
    const b = belegt(r);
    expect(b.vor[0]?.code).toBe("KeyS");
    expect(b.zurueck[0]?.code).toBe("KeyW");
  });

  it("Tausch innerhalb einer Bewegung", () => {
    const b = belegt(belege(STANDARD_TASTEN, "vor", 0, taste("ArrowUp", "Pfeil ↑")));
    expect(b.vor.map((x) => x?.code)).toEqual(["ArrowUp", "KeyW"]);
  });

  it("dieselbe Taste auf ihren Platz ändert nichts außer der Aufschrift", () => {
    const b = belegt(belege(STANDARD_TASTEN, "vor", 0, taste("KeyW", "w")));
    expect(b.vor[0]).toEqual({ code: "KeyW", name: "w" });
    expect(b.zurueck).toEqual(STANDARD_TASTEN.zurueck);
  });

  it("Tausch auf einen leeren Platz, der die andere Bewegung leer ließe, wird abgelehnt", () => {
    // links hat nur A; A auf den leeren zweiten Platz von rechts legen hieße,
    // links bekäme den leeren Platz zurück.
    expect(belege(STANDARD_TASTEN, "rechts", 1, taste("KeyA", "A"))).toEqual({
      art: "letzte",
      aktion: "links",
    });
    // Mit zweiter Taste für links geht es.
    const b = belegt(belege(STANDARD_TASTEN, "links", 1, taste("KeyZ", "Z")));
    const c = belegt(belege(b, "rechts", 1, taste("KeyA", "A")));
    expect(c.links.map((x) => x?.code ?? null)).toEqual([null, "KeyZ"]);
    expect(c.rechts.map((x) => x?.code)).toEqual(["KeyD", "KeyA"]);
  });

  it("Umschalt rechts belegt die eine Umschalttaste und tauscht mit „ab“", () => {
    const r = belege(STANDARD_TASTEN, "auf", 0, taste("ShiftRight", "Umschalt"));
    const b = belegt(r);
    expect(b.auf[0]?.code).toBe("Shift");
    expect(b.ab[0]?.code).toBe("Space");
  });

  it("feste Tasten lassen sich nicht belegen (AK4)", () => {
    for (const code of [
      "Escape",
      "Enter",
      "NumpadEnter",
      "Tab",
      "KeyH",
      "KeyN",
      "KeyP",
      "KeyJ",
      "F1",
      "F5",
      "F12",
      "ControlLeft",
      "AltRight",
      "MetaLeft",
      "ContextMenu",
      "Delete",
      "Backspace",
      "",
    ])
      expect(belege(STANDARD_TASTEN, "vor", 1, taste(code))).toEqual({ art: "gesperrt" });
    expect(gesperrt("KeyF")).toBe(false);
    expect(gesperrt("Digit1")).toBe(false);
  });

  it("jede Taste mit fester Aufgabe einzeln, dazu F1 bis F12 (Befund N7, T267)", () => {
    const fest = [
      "Escape",
      "Enter",
      "NumpadEnter",
      "Tab",
      "KeyH",
      "KeyN",
      "KeyP",
      "KeyJ",
      "Delete",
      "Backspace",
      "ControlLeft",
      "ControlRight",
      "AltLeft",
      "AltRight",
      "MetaLeft",
      "MetaRight",
      "OSLeft",
      "OSRight",
      "ContextMenu",
      "CapsLock",
      "NumLock",
      "ScrollLock",
      "Pause",
      "PrintScreen",
      "Unidentified",
      "",
      ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
    ];
    for (const code of fest) {
      expect(gesperrt(code)).toBe(true);
      for (const a of AKTIONEN)
        expect(belege(STANDARD_TASTEN, a, 1, taste(code))).toEqual({ art: "gesperrt" });
    }
  });

  it("Leeren: zweiter Platz geht, die letzte Taste bleibt", () => {
    const b = belegt(leere(STANDARD_TASTEN, "vor", 1));
    expect(b.vor).toEqual([STANDARD_TASTEN.vor[0], null]);
    expect(leere(b, "vor", 0)).toEqual({ art: "letzte", aktion: "vor" });
    expect(leere(STANDARD_TASTEN, "links", 0)).toEqual({
      art: "letzte",
      aktion: "links",
    });
    // Leerer Platz bleibt leer, ohne Fehler.
    expect(belegt(leere(STANDARD_TASTEN, "links", 1))).toBe(STANDARD_TASTEN);
  });

  it("lange Aufschriften werden gekürzt", () => {
    const b = belegt(belege(STANDARD_TASTEN, "vor", 1, taste("KeyI", "x".repeat(80))));
    expect(b.vor[1]!.name.length).toBeLessThanOrEqual(24);
  });

  it("viele Belegungen nacheinander: nie doppelt, nie eine Bewegung ohne Taste", () => {
    let b = STANDARD_TASTEN;
    const codes = [
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "Space",
      "KeyI",
      "KeyK",
      "ArrowUp",
      "Digit1",
    ];
    let n = 1;
    for (let i = 0; i < 2000; i++) {
      n = (n * 16807) % 2147483647;
      const a = AKTIONEN[n % AKTIONEN.length]!;
      const platz = ((n >> 4) % 2) as 0 | 1;
      const code = codes[(n >> 8) % codes.length]!;
      const r =
        (n >> 12) % 5 === 0 ? leere(b, a, platz) : belege(b, a, platz, taste(code));
      if (r.art === "belegt") b = r.belegung;
      const alle = AKTIONEN.flatMap((x) => b[x].flatMap((y) => (y ? [y.code] : [])));
      expect(new Set(alle).size).toBe(alle.length);
      for (const x of AKTIONEN) expect(namen(b, x).length).toBeGreaterThan(0);
    }
  });
});

describe("Aufschrift einer Taste", () => {
  it("Zeichen der Tastatur, Sondertasten mit festen Namen", () => {
    // Deutsche Tastatur: Auf der Lage von „Y“ steht „Z“.
    expect(tastenname("KeyY", "z")).toBe("Z");
    expect(tastenname("Semicolon", "ö")).toBe("Ö");
    expect(tastenname("Space", " ")).toBe("Leertaste");
    expect(tastenname("ShiftLeft", "Shift")).toBe("Umschalt");
    expect(tastenname("ArrowLeft", "ArrowLeft")).toBe("Pfeil ←");
    expect(tastenname("PageDown", "PageDown")).toBe("Bild ↓");
    expect(tastenname("Numpad8", "8")).toBe("Ziffernblock 8");
    // Tote Taste (^) meldet „Dead“: Name aus dem Katalog (Befund N5, T263).
    expect(tastenname("Backquote", "Dead")).toBe("^");
    expect(tastenname("KeyQ", "")).toBe("Q");
    expect(tastenname("Digit7", "/")).toBe("/");
  });
});

describe("Gamepad (F01-S10/AK5)", () => {
  it("Standard: RT auf, LT ab, Ansicht Hilfe, Sticks nicht getauscht", () => {
    expect(STANDARD_PAD).toEqual({ auf: 7, ab: 6, hilfe: 8, sticksTauschen: false });
    expect(padAusRoh({ ...STANDARD_PAD })).toEqual(STANDARD_PAD);
  });

  it("Menü-Taste nie, Hilfe nicht auf A, B oder Steuerkreuz", () => {
    expect(padErlaubt("auf", 9)).toBe(false);
    expect(padErlaubt("auf", 0)).toBe(true);
    expect(padErlaubt("ab", 14)).toBe(true);
    for (const k of [0, 1, 9, 12, 13, 14, 15]) expect(padErlaubt("hilfe", k)).toBe(false);
    for (const k of [2, 3, 4, 5, 6, 7, 8, 10, 11])
      expect(padErlaubt("hilfe", k)).toBe(true);
    for (const k of [-1, 16, 1.5, Number.NaN]) expect(padErlaubt("auf", k)).toBe(false);
  });

  it("jede Taste 0 bis 15 für auftauchen und abtauchen: alle außer der Menü-Taste (Befund N7, T267)", () => {
    for (const a of ["auf", "ab"] as const)
      for (let k = 0; k < 16; k++) expect(padErlaubt(a, k)).toBe(k !== 9);
  });

  it("Belegen mit Tausch", () => {
    expect(padBelege(STANDARD_PAD, "auf", 0)).toEqual({
      art: "belegt",
      belegung: { ...STANDARD_PAD, auf: 0 },
      getauscht: null,
    });
    expect(padBelege(STANDARD_PAD, "auf", 6)).toEqual({
      art: "belegt",
      belegung: { ...STANDARD_PAD, auf: 6, ab: 7 },
      getauscht: "ab",
    });
    expect(padBelege(STANDARD_PAD, "hilfe", 7)).toMatchObject({
      belegung: { auf: 8, hilfe: 7 },
      getauscht: "auf",
    });
    expect(padBelege(STANDARD_PAD, "hilfe", 0)).toEqual({ art: "gesperrt" });
    expect(padBelege(STANDARD_PAD, "ab", 9)).toEqual({ art: "gesperrt" });
  });

  it("Tausch, der die Hilfe auf A legen würde, wird abgelehnt", () => {
    const b = { ...STANDARD_PAD, auf: 0 };
    expect(padBelege(b, "auf", 8)).toEqual({
      art: "tauschGesperrt",
      andere: "hilfe",
      knopf: 0,
    });
  });
});

describe("Laden und Speichern (F01-S10/AK7)", () => {
  it("ohne Eintrag gilt der Standard, ohne Abweichung wird nichts gespeichert", () => {
    const s = speicher();
    expect(ladeBelegung(s)).toEqual({ tasten: STANDARD_TASTEN, gamepad: STANDARD_PAD });
    speichereBelegung(s, { tasten: STANDARD_TASTEN, gamepad: STANDARD_PAD });
    expect(s.daten.has(BELEGUNG_SCHLUESSEL)).toBe(false);
  });

  it("Speichern und Laden im Kreis, nur abweichende Teile", () => {
    const s = speicher();
    const tasten = belegt(belege(STANDARD_TASTEN, "vor", 0, taste("KeyI", "I")));
    speichereBelegung(s, { tasten, gamepad: STANDARD_PAD });
    expect(Object.keys(JSON.parse(s.daten.get(BELEGUNG_SCHLUESSEL)!))).toEqual([
      "tasten",
    ]);
    expect(ladeBelegung(s)).toEqual({ tasten, gamepad: STANDARD_PAD });
    const gamepad = { ...STANDARD_PAD, sticksTauschen: true };
    speichereBelegung(s, { tasten: STANDARD_TASTEN, gamepad });
    expect(ladeBelegung(s)).toEqual({ tasten: STANDARD_TASTEN, gamepad });
    // Zurück zum Standard entfernt den Eintrag.
    speichereBelegung(s, { tasten: STANDARD_TASTEN, gamepad: STANDARD_PAD });
    expect(s.daten.has(BELEGUNG_SCHLUESSEL)).toBe(false);
  });

  it("kaputte Einträge: der betroffene Teil erhält den Standard", () => {
    const gut = { ...STANDARD_PAD, sticksTauschen: true };
    const faelle: unknown[] = [
      "kein json",
      null,
      [],
      { tasten: 5, gamepad: gut },
      { tasten: { vor: [{ code: "KeyW", name: "W" }, null] }, gamepad: gut },
      {
        tasten: { ...STANDARD_TASTEN, links: [{ code: "KeyW", name: "W" }, null] },
        gamepad: gut,
      },
      { tasten: { ...STANDARD_TASTEN, links: [null, null] }, gamepad: gut },
      {
        tasten: { ...STANDARD_TASTEN, links: [{ code: "Escape", name: "Esc" }, null] },
        gamepad: gut,
      },
      {
        tasten: { ...STANDARD_TASTEN, links: [{ code: "KeyZ", name: "  " }, null] },
        gamepad: gut,
      },
      {
        tasten: { ...STANDARD_TASTEN, links: [{ code: 3, name: "Z" }, null] },
        gamepad: gut,
      },
      {
        tasten: { ...STANDARD_TASTEN, links: [{ code: "KeyZ", name: "Z" }] },
        gamepad: gut,
      },
    ];
    for (const f of faelle) {
      const s = speicher({
        [BELEGUNG_SCHLUESSEL]: typeof f === "string" ? f : JSON.stringify(f),
      });
      expect(ladeBelegung(s).tasten).toEqual(STANDARD_TASTEN);
    }
    for (const g of [
      { ...STANDARD_PAD, auf: 9 },
      { ...STANDARD_PAD, auf: 6 },
      { ...STANDARD_PAD, hilfe: 0 },
      { ...STANDARD_PAD, sticksTauschen: "ja" },
      { ...STANDARD_PAD, ab: "6" },
      { auf: 7, ab: 6, hilfe: 8 },
    ]) {
      const s = speicher({ [BELEGUNG_SCHLUESSEL]: JSON.stringify({ gamepad: g }) });
      expect(ladeBelegung(s).gamepad).toEqual(STANDARD_PAD);
    }
    // Kaputtes Gamepad lässt eine gute Tastaturbelegung stehen.
    const tasten = belegt(belege(STANDARD_TASTEN, "vor", 0, taste("KeyI", "I")));
    const s = speicher({
      [BELEGUNG_SCHLUESSEL]: JSON.stringify({ tasten, gamepad: { auf: 9 } }),
    });
    expect(ladeBelegung(s)).toEqual({ tasten, gamepad: STANDARD_PAD });
  });

  it("voller oder fehlender Speicher bleibt ohne Fehler", () => {
    const tasten = belegt(belege(STANDARD_TASTEN, "vor", 0, taste("KeyI", "I")));
    expect(() =>
      speichereBelegung(speicher({}, true), { tasten, gamepad: STANDARD_PAD }),
    ).not.toThrow();
    expect(() =>
      speichereBelegung(null, { tasten, gamepad: STANDARD_PAD }),
    ).not.toThrow();
    expect(ladeBelegung(null)).toEqual({
      tasten: STANDARD_TASTEN,
      gamepad: STANDARD_PAD,
    });
    const kaputt = {
      getItem: () => {
        throw new Error("gesperrt");
      },
    };
    expect(ladeBelegung(kaputt)).toEqual({
      tasten: STANDARD_TASTEN,
      gamepad: STANDARD_PAD,
    });
  });
});

describe("Befunde der Prüfung Phase 15 (T266)", () => {
  /** Rohdaten der Standardbelegung mit einem geänderten Platz. */
  const roh = (aktion: string, platz: 0 | 1, wert: unknown) => {
    const r = JSON.parse(JSON.stringify(STANDARD_TASTEN)) as Record<string, unknown[]>;
    r[aktion]![platz] = wert;
    return r;
  };

  it("M5: gespeicherter Code, den keine Taste meldet, macht den Teil ungültig", () => {
    // „vor“ hätte sonst keine wirksame Taste, die Hilfe zeigte aber „W“.
    expect(tastenAusRoh(roh("vor", 0, { code: "Nichts", name: "W" }))).toBeNull();
    expect(
      tastenAusRoh(roh("vor", 0, { code: "Key" + "W".repeat(500), name: "W" })),
    ).toBeNull();
    expect(tastenAusRoh(roh("vor", 0, { code: "<b>", name: "W" }))).toBeNull();
    // Echte Codes außerhalb der Buchstaben bleiben gültig.
    for (const code of ["IntlBackslash", "BracketLeft", "Numpad7", "Home", "Lang1"])
      expect(tastenAusRoh(roh("vor", 0, { code, name: "x" }))).not.toBeNull();
    expect(belege(STANDARD_TASTEN, "vor", 0, taste("Nichts"))).toEqual({
      art: "gesperrt",
    });
    expect(belege(STANDARD_TASTEN, "vor", 0, taste("IntlBackslash")).art).toBe("belegt");
    expect(gesperrt("Nichts")).toBe(true);
  });

  it("N3: Meldungen mit Randwerten (M46)", () => {
    const g = belege(STANDARD_TASTEN, "vor", 0, taste("KeyH"));
    expect(tastenmeldung(g, "", false)).toBe(
      "Diese Taste hat eine feste Aufgabe und lässt sich nicht belegen.",
    );
    // Gewählter Platz leer: verschoben, nicht getauscht.
    const v = belege(STANDARD_TASTEN, "links", 1, taste("KeyR", "R"));
    expect(tastenmeldung(v, "R", true)).toBe(
      "R war bei „auftauchen“ belegt und liegt jetzt hier; dort ist der Platz frei.",
    );
    const t = belege(STANDARD_TASTEN, "vor", 0, taste("KeyS", "S"));
    expect(tastenmeldung(t, "S", false)).toContain("getauscht");
    expect(
      tastenmeldung(belege(STANDARD_TASTEN, "vor", 0, taste("KeyI")), "I", false),
    ).toBe("");
    // Gamepad: Taste außerhalb der Xbox-Anordnung.
    for (const k of [16, 17, -1, 2.5])
      expect(padmeldung(padBelege(STANDARD_PAD, "auf", k), k, "auf")).toBe(
        "Diese Taste gehört nicht zur Xbox-Anordnung und lässt sich nicht belegen.",
      );
    // Tausch, der die Hilfe auf A legte: der wahre Grund.
    const b = { ...STANDARD_PAD, auf: 0 };
    expect(padmeldung(padBelege(b, "auf", 8), 8, "auf")).toBe(
      "Ansicht-Taste (links) gehört zu „Hilfe zeigen“. Ein Tausch legte „Hilfe zeigen“ auf A, und A bedient die Menüs.",
    );
    expect(padmeldung(padBelege(STANDARD_PAD, "hilfe", 0), 0, "hilfe")).toBe(
      "A bedient die Menüs und lässt sich nicht für „Hilfe zeigen“ belegen.",
    );
    expect(padmeldung(padBelege(STANDARD_PAD, "auf", 6), 6, "auf")).toContain(
      "getauscht",
    );
  });

  it("N5: Sondertasten zeigen den Namen aus dem Textkatalog, nicht den gespeicherten", () => {
    expect(anzeigename({ code: "Space", name: "Space bar" })).toBe("Leertaste");
    expect(anzeigename({ code: "Shift", name: "Shift" })).toBe("Umschalt");
    expect(anzeigename({ code: "Numpad8", name: "8" })).toBe("Ziffernblock 8");
    expect(anzeigename({ code: "KeyZ", name: "Z" })).toBe("Z");
    expect(tastenname("Equal", "Dead")).toBe("´");
    expect(tastenname("BracketLeft", "Dead")).toBe("BracketLeft");
  });
});
