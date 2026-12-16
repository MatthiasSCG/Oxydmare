import { expect, test, type Page } from "./testbasis";
import {
  bilder,
  gamepadAttrappe,
  oeffneSpiel,
  padAnschliessen,
  pausiert,
  starteDirekt,
  WARTEZEIT,
} from "./hilfen";

// Blick heben und senken mit der Tastatur (F01-S03/AK5) und Hinweis auf das
// Gamepad auf der Starttafel (F01-S09/AK8), T259.

/** Versatz zur Grundneigung der Kamera in Grad. */
const versatz = (page: Page) => page.evaluate(() => window.oxydmare.neigungVersatz);
const neigung = (page: Page) =>
  page.evaluate(
    () => window.oxydmare.werte.kameraNeigung + window.oxydmare.neigungVersatz,
  );
/** Höhe der Kamera über der Perle: die sichtbare Wirkung. */
const kameraHoehe = (page: Page) =>
  page.evaluate(() => window.oxydmare.g.kamera.position.y - window.oxydmare.perle.pos.y);

test.describe("Blick mit der Tastatur (F01-S03/AK5)", () => {
  for (const [heben, senken] of [
    ["KeyT", "KeyG"],
    ["PageUp", "PageDown"],
  ] as const) {
    test(`${heben} hebt den Blick, ${senken} senkt ihn, losgelassen bleibt er`, async ({
      page,
    }) => {
      const { fehler } = await starteDirekt(page);
      await bilder(page, 5);
      const h0 = await kameraHoehe(page);
      await page.keyboard.down(heben);
      await expect.poll(() => versatz(page), { timeout: WARTEZEIT }).toBeLessThan(-10);
      await page.keyboard.up(heben);
      await expect
        .poll(() => kameraHoehe(page), { timeout: WARTEZEIT })
        .toBeLessThan(h0 - 0.5);
      // Losgelassen bleibt die Neigung stehen.
      await bilder(page, 2);
      const v = await versatz(page);
      await bilder(page, 20);
      expect(await versatz(page)).toBe(v);
      // Senken bis an die Grenze von 80°.
      await page.keyboard.down(senken);
      await expect.poll(() => neigung(page), { timeout: WARTEZEIT }).toBe(80);
      await page.keyboard.up(senken);
      await expect
        .poll(() => kameraHoehe(page), { timeout: WARTEZEIT })
        .toBeGreaterThan(h0 + 0.5);
      expect(fehler).toEqual([]);
    });
  }

  test("Dauerdruck hält die untere Grenze, der Umkehrschalter wirkt nicht auf Tasten", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, gamepadBlickUmkehren: true };
    });
    await page.keyboard.down("KeyT");
    await expect.poll(() => neigung(page), { timeout: WARTEZEIT }).toBe(-25);
    await bilder(page, 30);
    expect(await neigung(page)).toBe(-25);
    await page.keyboard.up("KeyT");
  });

  test("in der Pause ohne Wirkung, Neubeginn stellt die Grundneigung her", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.keyboard.down("KeyT");
    await expect.poll(() => versatz(page), { timeout: WARTEZEIT }).toBeLessThan(-10);
    await page.keyboard.up("KeyT");
    await page.keyboard.press("Escape");
    await expect.poll(() => pausiert(page)).toBe(true);
    const v = await versatz(page);
    // Fokus auf dem Knopf „Weiterspielen“: G bleibt Spieltaste, wirkt aber
    // nur ohne Pause.
    await page.keyboard.down("KeyG");
    await bilder(page, 20);
    await page.keyboard.up("KeyG");
    expect(await versatz(page)).toBe(v);
    // N beginnt die Kammer auch aus der Pause neu.
    await page.keyboard.press("KeyN");
    await expect.poll(() => versatz(page)).toBe(0);
  });

  test("Hilfe nennt die Tasten", async ({ page }) => {
    await oeffneSpiel(page);
    await expect(page.locator("#tafel .belegung-tastatur")).toContainText(
      "Blick heben / senken",
    );
  });
});

test.describe("Gamepad auf der Starttafel (F01-S09/AK8)", () => {
  test("ohne Gamepad steht der Hinweis unter der Tastaturbelegung, mit Gamepad nicht", async ({
    page,
  }) => {
    await gamepadAttrappe(page);
    await oeffneSpiel(page);
    const hinweis = page.locator("#tafel .tafel-gamepad-hinweis");
    await expect(hinweis).toBeVisible();
    await expect(hinweis).toContainText("Gamepad");
    await page.screenshot({ path: "test-results/starttafel-gamepad-hinweis.png" });
    await padAnschliessen(page);
    await expect(hinweis).toBeHidden();
    await expect(page.locator("#tafel .belegung-gamepad")).toBeVisible();
  });
});
