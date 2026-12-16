import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFINITIONEN } from "../../src/einstellungen";
import { DEUTSCH } from "../../src/texte";

// Module, die Spieltexte anzeigen. Das Einstellungsfeld ist ein
// Entwicklerwerkzeug und ausgenommen.
// Alle Oberflächenmodule werden automatisch erfasst, damit neue Module nicht
// vergessen werden (Lernlog L008).
const SPIELMODULE = [
  ...readdirSync("src/ui")
    .filter((d) => d.endsWith(".ts") && d !== "einstellungsfeld.ts")
    .map((d) => `src/ui/${d}`),
  "src/steuerung.ts",
  "src/main.ts",
  // Werkstatt für eigene Kammern (F07, T201).
  ...readdirSync("src/werkstatt")
    .filter((d) => d.endsWith(".ts"))
    .map((d) => `src/werkstatt/${d}`),
];

describe("Spieltexte zentral (F03-S04/AK3)", () => {
  it("jede Einstellung hat Name und Hilfetext", () => {
    for (const k of Object.keys(DEFINITIONEN)) {
      const t = DEUTSCH.einstellungen[k as keyof typeof DEUTSCH.einstellungen];
      expect(t?.name, k).toBeTruthy();
      expect(t?.hilfe, k).toBeTruthy();
    }
  });

  it("Spielmodule enthalten keine eigenen Sätze", () => {
    for (const datei of SPIELMODULE) {
      const code = readFileSync(datei, "utf-8")
        // Kommentare entfernen
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      // Zeichenketten mit mindestens zwei Wörtern aus Kleinbuchstaben gelten als Satz.
      const saetze = [...code.matchAll(/"([^"\n]*)"|`([^`\n]*)`/g)]
        .map((m) => m[1] ?? m[2] ?? "")
        .filter((s) => /[a-zäöüß]{2,} [a-zäöüß]{2,}/i.test(s) && !s.includes("${"))
        // Listen von CSS-Klassen (Wörter mit Bindestrich) sind keine Sätze.
        .filter((s) => !/^[a-z0-9]+(-[a-z0-9]+)+( [a-z0-9]+(-[a-z0-9]+)*)*$/.test(s));
      expect(saetze, datei).toEqual([]);
    }
  });
});
