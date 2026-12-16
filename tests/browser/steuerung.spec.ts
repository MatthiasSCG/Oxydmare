import { expect, test } from "./testbasis";
import {
  anhalten,
  gefangen,
  maustaste,
  oeffneSpiel,
  pausiert,
  pos,
  taste,
  WARTEZEIT,
} from "./hilfen";

test.describe("Steuerung im Browser (T019)", () => {
  test("Start zeigt die Tafel, das Spiel ruht bis zum Start", async ({ page }) => {
    await oeffneSpiel(page);
    await expect(page.locator("#tafel")).toBeVisible();
    expect(await pausiert(page)).toBe(true);
  });

  test("F01-S03/AK1, AK3: allein mit der Tastatur starten und steuern", async ({
    page,
  }) => {
    const { fehler } = await oeffneSpiel(page);
    await page.keyboard.press("Enter");
    await expect(page.locator("#tafel")).toBeHidden();
    expect(await pausiert(page)).toBe(false);
    await taste(page, "KeyW", "z", -1);
    await anhalten(page);
    await taste(page, "KeyD", "x", 1);
    // Blickrichtung um 90° nach links gedreht: „vor“ führt nach −x.
    await page.evaluate(() => (window.oxydmare.gier = Math.PI / 2));
    await anhalten(page);
    await taste(page, "KeyW", "x", -1);
    expect(fehler).toEqual([]);
  });

  test("F01-S04/AK1: Leertaste taucht auf, Umschalt taucht ab", async ({ page }) => {
    await oeffneSpiel(page);
    await page.keyboard.press("Enter");
    await taste(page, "Space", "y", 1);
    await anhalten(page);
    await taste(page, "Shift", "y", -1);
  });

  test("F01-S02/AK1, AK2: Klick fängt den Zeiger, Bewegung stößt die Perle an", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    await page.mouse.click(640, 360);
    await expect.poll(() => gefangen(page)).toBe(true);
    expect(await pausiert(page)).toBe(false);
    const a = await pos(page);
    // Zeiger nach oben = Kugel nach vorn rollen
    for (let i = 0; i < 10; i++) await page.mouse.move(640, 360 - 20 * (i + 1));
    await expect
      .poll(async () => a.z - (await pos(page)).z, { timeout: WARTEZEIT })
      .toBeGreaterThan(0.2);
  });

  test("F01-S04/AK2: linke Maustaste taucht auf, rechte taucht ab", async ({ page }) => {
    await oeffneSpiel(page);
    await page.mouse.click(640, 360);
    await expect.poll(() => gefangen(page)).toBe(true);
    await anhalten(page);
    await maustaste(page, "left", "y", 1);
    await anhalten(page);
    await maustaste(page, "right", "y", -1);
  });

  test("F01-S02/AK3: Freigabe des Zeigers pausiert das Spiel", async ({ page }) => {
    await oeffneSpiel(page);
    await page.mouse.click(640, 360);
    await expect.poll(() => gefangen(page)).toBe(true);
    // Escape gibt im Browser den Zeiger frei; hier wie vom Browser ausgelöst.
    await page.evaluate(() => document.exitPointerLock());
    await expect.poll(() => pausiert(page)).toBe(true);
    // Seit Phase 3 öffnet die Pause das Menü (F04-S03/AK1).
    await expect(page.locator("#menue")).toBeVisible();
    await expect(page.locator("#menue h1")).toHaveText("Pause");
    // Weiterspielen über das Menü
    await page.locator("#menue button[data-aktion=weiter]").click();
    await expect.poll(() => pausiert(page)).toBe(false);
  });

  test("ohne Zeigerfang spielbar, Escape pausiert dann ebenfalls", async ({ page }) => {
    await oeffneSpiel(page);
    // Browser verweigert den Zeigerfang, Spiel läuft allein mit der Tastatur weiter.
    await page.evaluate(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () => Promise.resolve();
    });
    await page.keyboard.press("Enter");
    expect(await pausiert(page)).toBe(false);
    expect(await gefangen(page)).toBe(false);
    await page.keyboard.press("Escape");
    await expect.poll(() => pausiert(page)).toBe(true);
    await expect(page.locator("#menue h1")).toHaveText("Pause");
  });

  test("Mausrad dreht die Blickrichtung", async ({ page }) => {
    await oeffneSpiel(page);
    await page.mouse.click(640, 360);
    await expect.poll(() => gefangen(page)).toBe(true);
    const vorher = await page.evaluate(() => window.oxydmare.gier);
    await page.mouse.wheel(0, 300);
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.gier))
      .toBeLessThan(vorher - 0.5);
  });

  test("Nach Einstellungsfeld und Fortsetzen pausiert die Freigabe des Zeigers wieder (Befund M1)", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    // Starttafel, Strg + Alt + J öffnet das Feld, Klick auf die Tafel setzt fort.
    await page.keyboard.press("Control+Alt+KeyJ");
    await expect(page.locator("#einstellungsfeld")).toBeVisible();
    await page.mouse.click(300, 360);
    await expect(page.locator("#einstellungsfeld")).toBeHidden();
    await expect.poll(() => gefangen(page)).toBe(true);
    await page.evaluate(() => document.exitPointerLock());
    await expect.poll(() => pausiert(page)).toBe(true);
  });

  test("Abgelehnter Zeigerfang: erst Pause mit Hinweis, beim zweiten Mal Tastatur (Befund M2)", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    await page.evaluate(() => {
      HTMLCanvasElement.prototype.requestPointerLock = () =>
        Promise.reject(new Error("abgelehnt"));
    });
    await page.keyboard.press("Enter");
    await expect.poll(() => pausiert(page)).toBe(true);
    await expect(page.locator("#menue .menue-hinweis")).toContainText(
      "noch nicht übergeben",
    );
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    expect(await pausiert(page)).toBe(false);
  });
});
