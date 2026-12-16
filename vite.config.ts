import { defineConfig, type Plugin } from "vitest/config";
import { viteSingleFile } from "vite-plugin-singlefile";
import { lizenzKommentar } from "./Werkzeuge/lizenzen.mjs";

/** Schreibt die Lizenztexte fremder Bestandteile in die Auslieferung (F05-S04). */
function lizenzhinweis(): Plugin {
  return {
    name: "oxydmare-lizenzhinweis",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (html) =>
        html.replace(/^<!doctype html>/i, (d) => `${d}\n${lizenzKommentar()}`),
    },
  };
}

// Build zu genau einer HTML-Datei (F05-S01). Alle Skripte und Stile werden
// eingebettet, damit die Datei per Doppelklick ohne Server startet.
export default defineConfig({
  base: "./",
  plugins: [viteSingleFile(), lizenzhinweis()],
  // Der Entwicklungsserver öffnet nie selbst einen Browser und ist nur auf
  // diesem Rechner erreichbar (Befund H3 der Prüfung Phase 13, T220).
  server: { open: false, host: "localhost" },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    // Keine separaten Dateien für kleine Ressourcen.
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    // Standardgrenze je Test lastfest (T179, wie T165 für die Browsertests):
    // Die eingebaute Grenze von 5 s war strenger als die eigenen Grenzen
    // mancher Tests (Leistungsziele: im Schnitt 200 ms je Kammer, bei 30
    // Kammern bis 6 s) und riss im Prüftor unter Last. Was ein Test zusichert,
    // steht in seinen Erwartungen, nicht in dieser Grenze.
    testTimeout: 30_000,
  },
});
