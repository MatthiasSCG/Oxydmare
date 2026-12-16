import { expect, test } from "./testbasis";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { oeffneSpiel } from "./hilfen";

test.describe("Auslieferung als eine HTML-Datei (F05-S01)", () => {
  test("F05-S01/AK1: Build erzeugt genau eine Datei ohne externe Verweise", () => {
    expect(readdirSync("dist")).toEqual(["index.html"]);
    const html = readFileSync("dist/index.html", "utf-8");
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).not.toMatch(/<link[^>]+href=/);
  });

  test("F05-S04/AK2: Lizenzhinweis der fremden Bestandteile liegt bei", () => {
    const html = readFileSync("dist/index.html", "utf-8");
    // Die Datei wird auch einzeln weitergegeben, deshalb zuerst die eigene
    // Lizenz (Befund M7 der Prüfung Phase 17, T304).
    expect(html.slice(0, 300)).toContain("Oxydmare steht unter der MIT-Lizenz.");
    expect(html.slice(0, 300)).toMatch(/Copyright \(c\) \d{4} \S/);
    expect(html.slice(0, 2000)).toContain('THE SOFTWARE IS PROVIDED "AS IS"');
    expect(html.slice(0, 4000)).toContain("three 0.187.0 (MIT)");
    expect(html.slice(0, 4000)).toContain("three.js authors");
    // Rahmen von Vite in der Auslieferung (Befund N15, T219), ohne die
    // Lizenzen der in Vite gebündelten Pakete.
    expect(html.slice(0, 8000)).toContain("Vite core license");
    expect(html.slice(0, 20000)).not.toContain("Licenses of bundled dependencies");
  });

  test("F05-S01/AK2, AK3: startet aus file:// ohne Fehler und ohne Netz", async ({
    page,
  }) => {
    const { fehler, fremdeAnfragen } = await oeffneSpiel(page);
    // WebGL-Kontext ist aktiv.
    const webgl = await page.evaluate(() => {
      const c = document.getElementById("leinwand") as HTMLCanvasElement;
      return !!(c.getContext("webgl2") || c.getContext("webgl"));
    });
    expect(webgl).toBe(true);
    await page.waitForTimeout(500);
    expect(fehler).toEqual([]);
    expect(fremdeAnfragen).toEqual([]);
  });

  test("F05-S01/AK4: ein erneuter Build erzeugt dieselbe Datei", () => {
    // Der zweite Build schreibt in einen eigenen Ordner (T157): Ersetzte er
    // dist/, fehlte die Datei den parallel laufenden Tests für einen Moment.
    const pruefsumme = (pfad: string) =>
      createHash("sha256").update(readFileSync(pfad)).digest("hex");
    const ziel = mkdtempSync(join(tmpdir(), "oxydmare-build-"));
    execSync(`npx vite build --outDir "${ziel}" --emptyOutDir`, { stdio: "ignore" });
    expect(pruefsumme(join(ziel, "index.html"))).toBe(pruefsumme("dist/index.html"));
  });
});
