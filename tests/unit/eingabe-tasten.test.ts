import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { belege, STANDARD_TASTEN } from "../../src/belegung";
import { Eingabe } from "../../src/eingabe";

// Tastenbehandlung der Klasse Eingabe ohne Browser: Fenster und Dokument
// sind nachgebildet, Tastenereignisse tragen nur, was die Klasse liest
// (Befunde N1 und N2 der Prüfung Phase 15, T266).

class Element {}

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), { pointerLockElement: null }),
  );
  for (const name of [
    "HTMLTextAreaElement",
    "HTMLSelectElement",
    "HTMLInputElement",
    "HTMLButtonElement",
  ])
    vi.stubGlobal(name, class extends Element {});
});
afterEach(() => vi.unstubAllGlobals());

/** Löst ein Tastenereignis am Fenster aus; true, wenn die Standardwirkung verhindert wurde. */
function taste(art: "keydown" | "keyup", code: string): boolean {
  const e = Object.assign(new Event(art, { cancelable: true }), { code, repeat: false });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}

const neu = () => new Eingabe(new EventTarget() as unknown as HTMLElement);

describe("Tastenbehandlung (T266)", () => {
  it("N2: eine beim Umbelegen gehaltene Taste bleibt nach dem Loslassen nicht hängen", () => {
    const e = neu();
    taste("keydown", "KeyW");
    expect(e.gedrueckt.has("KeyW")).toBe(true);
    // Umbelegt: „vor“ liegt jetzt auf I, W ist keine Spieltaste mehr.
    const r = belege(STANDARD_TASTEN, "vor", 0, { code: "KeyI", name: "I" });
    if (r.art !== "belegt") throw new Error(r.art);
    e.belegung = r.belegung;
    taste("keyup", "KeyW");
    expect(e.gedrueckt.has("KeyW")).toBe(false);
  });

  it("N1: bei stehendem Spiel gehören Bild ↑, Bild ↓, Pos1 und Ende dem Menü", () => {
    const e = neu();
    e.bedienungHatVorrang = () => true;
    for (const code of ["PageUp", "PageDown", "Home", "End"]) {
      expect(taste("keydown", code)).toBe(false);
      expect(e.gedrueckt.has(code)).toBe(false);
    }
    // Im laufenden Spiel bleibt Bild ↑ Spieltaste.
    e.bedienungHatVorrang = () => false;
    expect(taste("keydown", "PageUp")).toBe(true);
    expect(e.gedrueckt.has("PageUp")).toBe(true);
    // Losgelassen im Menü: nicht mehr gedrückt.
    e.bedienungHatVorrang = () => true;
    taste("keyup", "PageUp");
    expect(e.gedrueckt.has("PageUp")).toBe(false);
  });
});
