import { defineConfig } from "@playwright/test";

// Browsertests gegen die gebaute Einzeldatei (dist/index.html), geöffnet über
// eine file://-Adresse wie beim Doppelklick.
//
// Nur im Playwright-Container (T111): `npm run test:e2e`. Außerhalb hielte der
// Zeigerfang des Spiels den echten Mauszeiger fest.
// Deshalb kein Start außerhalb des Containers, nur headless, nur das
// mitgelieferte Chromium des Abbilds (kein installierter Edge oder Chrome),
// und der Zeigerfang ist in allen Tests durch eine Attrappe ersetzt
// (tests/browser/testbasis.ts).
// Zusätzlich nur unter Linux: Selbst mit gesetzter Umgebungsvariable startet
// unter Windows kein Browser (Befund M8 der Prüfung Phase 13, T220).
if (process.env.OXYDMARE_CONTAINER !== "1" || process.platform !== "linux") {
  throw new Error(
    "Browsertests laufen nur im Playwright-Container: npm run test:e2e (T111). " +
      "Kein Playwright direkt unter Windows.",
  );
}

export default defineConfig({
  testDir: "tests/browser",
  // Je Test 60 s: Abfragen warten bis zu 20 s auf Wirkungen in Spielzeit
  // (WARTEZEIT in tests/browser/hilfen.ts, T155); mehrere davon in einem
  // Test passen sonst unter Last nicht in die Grenze.
  timeout: 60_000,
  // Auch jede Erwartung ohne eigene Grenze wartet bis zu 20 s (T165), wie
  // WARTEZEIT: Mit vier Arbeitern (T157) reichte die Standardgrenze von 5 s
  // für „Escape pausiert das Spiel“ unter Last nicht.
  expect: { timeout: 20_000 },
  // Vier Arbeiter (T157): Testdateien laufen parallel, die Tests einer Datei
  // nacheinander. Halbiert etwa die Laufzeit des Prüftors; die Wartezeiten
  // sind seit T155 auf Volllast ausgelegt.
  fullyParallel: false,
  workers: 4,
  reporter: [["list"]],
  use: {
    headless: true,
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      // WebGL ohne Grafikkarte (Software-Darstellung).
      args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    },
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
