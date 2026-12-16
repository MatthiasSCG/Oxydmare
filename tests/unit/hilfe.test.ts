import { describe, expect, it } from "vitest";
import {
  belege,
  leere,
  STANDARD_PAD,
  STANDARD_TASTEN,
  type Tastenbelegung,
} from "../../src/belegung";
import { gamepadZeilen, kompakt, tastaturZeilen } from "../../src/ui/hilfe";

// Zeilen der Hilfe aus der eigenen Belegung (F01-S10/AK7, T262).

const belegt = (r: ReturnType<typeof belege>): Tastenbelegung => {
  if (r.art !== "belegt") throw new Error(r.art);
  return r.belegung;
};

describe("Hilfe nach Belegung", () => {
  it("Standardbelegung ergibt die bekannten Zeilen", () => {
    const z = Object.fromEntries(tastaturZeilen(STANDARD_TASTEN).map(([t, w]) => [w, t]));
    expect(z["bewegen"]).toBe("W A S D, Pfeil ↑ ↓");
    expect(z["auftauchen / abtauchen"]).toBe("Leertaste / Umschalt, R / F");
    expect(z["Blickrichtung drehen"]).toBe("Q / E, Pfeil ← / →");
    expect(z["Blick heben / senken"]).toBe("T / G, Bild ↑ / ↓");
    // Zeigegerät und feste Tasten bleiben.
    expect(tastaturZeilen(STANDARD_TASTEN)[0]).toEqual([
      "Trackball / Maus bewegen",
      "Perle anstoßen",
    ]);
    expect(tastaturZeilen(STANDARD_TASTEN).at(-1)).toEqual(["H, F1", "diese Hilfe"]);
  });

  it("geänderte und geleerte Tasten", () => {
    let b = belegt(belege(STANDARD_TASTEN, "vor", 0, { code: "KeyI", name: "I" }));
    b = belegt(leere(b, "drehenRechts", 1));
    const z = Object.fromEntries(tastaturZeilen(b).map(([t, w]) => [w, t]));
    expect(z["bewegen"]).toBe("I A S D, Pfeil ↑ ↓");
    expect(z["Blickrichtung drehen"]).toBe("Q / E, Pfeil ← / –");
  });

  it("Vorsilben werden nur nach gleicher Vorsilbe weggelassen", () => {
    expect(kompakt(["Pfeil ↑", "Pfeil ↓"], " ")).toBe("Pfeil ↑ ↓");
    expect(kompakt(["Pfeil ↑", "Bild ↓"], " / ")).toBe("Pfeil ↑ / Bild ↓");
    expect(kompakt(["Ziffernblock 8", "Ziffernblock 2"], " / ")).toBe(
      "Ziffernblock 8 / 2",
    );
    expect(kompakt(["W", "A"], " ")).toBe("W A");
    expect(kompakt([], " ")).toBe("");
  });

  it("Gamepad: Standard, belegte Tasten, getauschte Sticks", () => {
    expect(gamepadZeilen(STANDARD_PAD).slice(0, 3)).toEqual([
      ["Linker Stick", "bewegen"],
      ["Rechter Stick", "Blick drehen, heben, senken"],
      ["RT / LT", "auftauchen / abtauchen"],
    ]);
    expect(gamepadZeilen(STANDARD_PAD)).toContainEqual([
      "Ansicht-Taste (links)",
      "diese Hilfe",
    ]);
    const z = gamepadZeilen({ auf: 0, ab: 5, hilfe: 2, sticksTauschen: true });
    expect(z[0]).toEqual(["Rechter Stick", "bewegen"]);
    expect(z[1]).toEqual(["Linker Stick", "Blick drehen, heben, senken"]);
    expect(z[2]).toEqual(["A / RB", "auftauchen / abtauchen"]);
    expect(z).toContainEqual(["X", "diese Hilfe"]);
  });
});

describe("Befund N4 der Prüfung Phase 15 (T266)", () => {
  it("Lücke in den zweiten Tasten steht als Strich, damit keine Taste die falsche Bewegung zu haben scheint", () => {
    let b = belegt(leere(STANDARD_TASTEN, "vor", 1));
    b = belegt(belege(b, "links", 1, { code: "KeyK", name: "K" }));
    const z = Object.fromEntries(tastaturZeilen(b).map(([t, w]) => [w, t]));
    expect(z["bewegen"]).toBe("W A S D, – K Pfeil ↓");
  });

  it("Pfeile zeigen ihre Richtung selbst; eine Lücke am Ende entfällt", () => {
    const b = belegt(leere(STANDARD_TASTEN, "zurueck", 1));
    const z = Object.fromEntries(tastaturZeilen(b).map(([t, w]) => [w, t]));
    expect(z["bewegen"]).toBe("W A S D, Pfeil ↑");
  });
});
