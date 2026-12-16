import { expect, test } from "./testbasis";
import { oeffneSpiel, WARTEZEIT } from "./hilfen";

test.describe("Bewegungskomfort und Tastenhilfe (T022)", () => {
  test("F01-S03/AK4: Tastenbelegung auf der Tafel und per Taste H", async ({ page }) => {
    await oeffneSpiel(page);
    await expect(page.locator("#tafel .belegung-tastatur")).toContainText(
      "Leertaste / Umschalt",
    );
    await expect(page.locator("#hilfe")).toBeHidden();
    await page.keyboard.press("KeyH");
    await expect(page.locator("#hilfe")).toBeVisible();
    await expect(page.locator("#hilfe")).toContainText("Blickrichtung drehen");
    await page.keyboard.press("KeyH");
    await expect(page.locator("#hilfe")).toBeHidden();
  });

  test("F05-S03/AK2: Sichtfeld ist einstellbar", async ({ page }) => {
    await oeffneSpiel(page);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, sichtfeld: 85 };
    });
    await expect.poll(() => page.evaluate(() => window.oxydmare.g.kamera.fov)).toBe(85);
  });

  test("F05-S03/AK3: Ruhige Kamera verzichtet auf Lichtpulse beim Aufprall", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, ruhigeKamera: true };
      s.pausiert = false;
      s.perle.pos = { x: 0, y: 0.8, z: 2 };
      s.stoesse({ x: 0, y: 0, z: -12 });
    });
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.aufprallZaehler), {
        timeout: WARTEZEIT,
      })
      .toBeGreaterThan(0);
    expect(await page.evaluate(() => window.oxydmare.anzahlPulse)).toBe(0);
  });
});
