import { describe, expect, it } from "vitest";
import {
  drehungAus,
  hebungAus,
  rastenAus,
  richtungen,
  schubAus,
  stossAus,
} from "../../src/eingabe";
import { RUHE } from "../../src/gamepad";
import { laenge, plus } from "../../src/physik/vektor";

const keine = { auf: false, ab: false };
const tasten = (...codes: string[]) => new Set(codes);
const nahe = (a: number, b: number) => expect(a).toBeCloseTo(b, 9);

describe("Richtungen relativ zur Blickrichtung", () => {
  it("Gier 0 blickt nach −z, rechts ist +x", () => {
    const r = richtungen(0);
    nahe(r.vorne.z, -1);
    nahe(r.rechts.x, 1);
  });

  it("Gier 90° nach links gedreht: vorne ist −x", () => {
    const r = richtungen(Math.PI / 2);
    nahe(r.vorne.x, -1);
    nahe(r.rechts.z, -1);
  });
});

describe("Steuern mit Tastatur (F01-S03)", () => {
  it("F01-S03/AK1: W/S vor und zurück, A/D seitlich, bezogen auf die Blickrichtung", () => {
    nahe(schubAus(tasten("KeyW"), keine, 0).z, -1);
    nahe(schubAus(tasten("KeyS"), keine, 0).z, 1);
    nahe(schubAus(tasten("KeyD"), keine, 0).x, 1);
    nahe(schubAus(tasten("KeyA"), keine, 0).x, -1);
    // Nach Drehung um 90° nach links führt „vor“ nach −x.
    nahe(schubAus(tasten("KeyW"), keine, Math.PI / 2).x, -1);
    nahe(schubAus(tasten("ArrowUp"), keine, 0).z, -1);
  });

  it("schräg ist nicht schneller als gerade", () => {
    expect(laenge(schubAus(tasten("KeyW", "KeyD"), keine, 0))).toBeCloseTo(1, 9);
  });

  it("Gegenrichtungen heben sich auf", () => {
    expect(laenge(schubAus(tasten("KeyW", "KeyS"), keine, 0))).toBe(0);
  });

  it("Q/E und Pfeil links/rechts drehen die Blickrichtung", () => {
    expect(drehungAus(tasten("KeyE"))).toBe(1);
    expect(drehungAus(tasten("ArrowLeft"))).toBe(-1);
    expect(drehungAus(tasten("KeyQ", "KeyE"))).toBe(0);
  });

  it("F01-S03/AK5: T und Bild ↑ heben den Blick, G und Bild ↓ senken ihn (T259)", () => {
    expect(hebungAus(RUHE, false, tasten("KeyT"))).toBe(1);
    expect(hebungAus(RUHE, false, tasten("PageUp"))).toBe(1);
    expect(hebungAus(RUHE, false, tasten("KeyG"))).toBe(-1);
    expect(hebungAus(RUHE, false, tasten("PageDown"))).toBe(-1);
    expect(hebungAus(RUHE, false, tasten("KeyT", "KeyG"))).toBe(0);
    expect(hebungAus(RUHE, false, tasten("KeyT", "PageUp"))).toBe(1);
    expect(hebungAus(RUHE, false, tasten())).toBe(0);
  });

  it("Tasten kehren sich mit dem Schalter des Sticks nicht um, Summe begrenzt", () => {
    expect(hebungAus(RUHE, true, tasten("KeyT"))).toBe(1);
    // Stick vor hebt, mit Umkehr senkt er; die Taste T hebt immer.
    expect(hebungAus({ ...RUHE, heben: 1 }, true, tasten("KeyT"))).toBe(0);
    expect(hebungAus({ ...RUHE, heben: 1 }, false, tasten("KeyT"))).toBe(1);
    expect(hebungAus({ ...RUHE, heben: -0.5 }, false, tasten("KeyG"))).toBe(-1);
    expect(Object.is(hebungAus({ ...RUHE, heben: 1 }, true, tasten("KeyT")), -0)).toBe(
      false,
    );
  });
});

describe("Auf- und Abtauchen (F01-S04)", () => {
  it("F01-S04/AK1: Leertaste taucht auf, Umschalt taucht ab", () => {
    expect(schubAus(tasten("Space"), keine, 0).y).toBe(1);
    expect(schubAus(tasten("ShiftLeft"), keine, 0).y).toBe(-1);
    expect(schubAus(tasten("KeyR"), keine, 0).y).toBe(1);
    expect(schubAus(tasten("KeyF"), keine, 0).y).toBe(-1);
  });

  it("F01-S04/AK2: linke Taste des Zeigegeräts taucht auf, rechte ab", () => {
    expect(schubAus(tasten(), { auf: true, ab: false }, 0).y).toBe(1);
    expect(schubAus(tasten(), { auf: false, ab: true }, 0).y).toBe(-1);
  });
});

describe("Steuern mit Trackball oder Maus (F01-S02)", () => {
  it("F01-S02/AK1: Kugel nach vorn bewegt die Perle nach vorn, bezogen auf die Blickrichtung", () => {
    nahe(stossAus(0, -100, 0, 0.01, false).z, -1);
    nahe(stossAus(100, 0, 0, 0.01, false).x, 1);
    nahe(stossAus(0, -100, Math.PI / 2, 0.01, false).x, -1);
  });

  it("Stoß wächst mit der Zeigerbewegung und der Empfindlichkeit", () => {
    expect(laenge(stossAus(0, -200, 0, 0.01, false))).toBeCloseTo(2, 9);
    expect(laenge(stossAus(0, -100, 0, 0.02, false))).toBeCloseTo(2, 9);
  });

  it("F01-S08/AK2: Vor/zurück lässt sich umkehren", () => {
    nahe(stossAus(0, -100, 0, 0.01, true).z, 1);
  });

  it("F01-S03/AK2: Tastatur und Zeigegerät wirken gleichzeitig und addieren sich", () => {
    const schub = schubAus(tasten("KeyD"), keine, 0);
    const stoss = stossAus(0, -100, 0, 0.01, false);
    const summe = plus(schub, stoss);
    nahe(summe.x, 1);
    nahe(summe.z, -1);
  });

  it("Mausrad: Rastungen unabhängig von der Geräteeinheit", () => {
    expect(rastenAus(100, 0)).toBe(1);
    expect(rastenAus(-3, 1)).toBe(-1);
    expect(rastenAus(1, 2)).toBe(1);
  });
});
