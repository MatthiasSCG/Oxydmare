import { expect, test, type Page } from "./testbasis";
import {
  gamepadAttrappe,
  oeffneSpiel,
  PAD,
  padAnschliessen,
  padDruecken,
  padSetzen,
  pausiert,
  starteMitGamepad,
  stosse,
  zustand,
} from "./hilfen";

// Belegung, Trennen und Vibration des Gamepads (F01-S09/AK7, AK8, AK9, T216).

const ruetteln = (page: Page) =>
  page.evaluate(
    () =>
      ((window as unknown as { __ruetteln?: { art: string }[] }).__ruetteln ?? []).length,
  );

test.describe("Belegung, Trennen und Vibration (F01-S09)", () => {
  test.beforeEach(async ({ page }) => {
    await gamepadAttrappe(page);
  });

  test("F01-S09/AK8: mit erkanntem Gamepad zeigen Tafel, Menü und Hilfe seine Belegung", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    const tafel = page.locator("#tafel");
    await expect(tafel.locator(".belegung-tastatur")).toBeVisible();
    await expect(tafel.locator(".belegung-gamepad")).toBeHidden();
    await padAnschliessen(page);
    await expect(tafel.locator(".belegung-gamepad")).toBeVisible();
    await expect(tafel.locator(".belegung-tastatur")).toBeHidden();
    await expect(tafel.locator(".belegung-gamepad")).toContainText("Linker Stick");
    // Sichtprüfung (Definition of Done): Bild im Testergebnis.
    await page.screenshot({ path: "test-results/gamepad-tafel.png" });
    await padDruecken(page, PAD.a);
    await padDruecken(page, PAD.ansicht);
    await expect(page.locator("#hilfe .belegung-gamepad")).toBeVisible();
    await padDruecken(page, PAD.menue);
    await expect(page.locator("#menue .belegung-gamepad")).toBeVisible();
    await expect(page.locator("#menue .belegung-gamepad")).toContainText("RT / LT");
    // Getrennt: wieder die Tastatur.
    await padSetzen(page, { verbunden: false });
    await expect(page.locator("#menue .belegung-tastatur")).toBeVisible();
    await expect(page.locator("#menue .belegung-gamepad")).toBeHidden();
  });

  test("F01-S09/AK7: Trennen im Spiel pausiert mit Hinweis; wieder verbunden geht es mit A weiter", async ({
    page,
  }) => {
    const { fehler } = await starteMitGamepad(page);
    await padSetzen(page, { verbunden: false });
    await expect.poll(() => pausiert(page)).toBe(true);
    await expect(page.locator("#menue .menue-hinweis")).toContainText(
      "Gamepad ist getrennt",
    );
    await padAnschliessen(page);
    await padDruecken(page, PAD.a);
    await expect.poll(() => pausiert(page)).toBe(false);
    expect(fehler).toEqual([]);
  });

  test("Trennen in der Pause ändert nichts; Trennen ohne Spiel ebenso", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    await padAnschliessen(page);
    await padSetzen(page, { verbunden: false });
    await expect(page.locator("#tafel")).toBeVisible();
    await expect(page.locator("#menue")).toBeHidden();
    await padAnschliessen(page);
    await padDruecken(page, PAD.a);
    await padDruecken(page, PAD.menue);
    await expect(page.locator("#menue")).toBeVisible();
    await padSetzen(page, { verbunden: false });
    await expect(page.locator("body")).not.toHaveAttribute("data-gamepad", "");
    await expect(page.locator("#menue .menue-hinweis")).toBeHidden();
  });

  test("Gamepad ohne Standardbelegung: Hinweis im Menü", async ({ page }) => {
    await oeffneSpiel(page);
    await padSetzen(page, { mapping: "" });
    await expect.poll(() => page.evaluate(() => window.oxydmareGamepad.fremd)).toBe(true);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await expect(page.locator("#menue .menue-hinweis")).toContainText(
      "Belegung ist unbekannt",
    );
  });

  test("F01-S09/AK9: Muschel öffnen rüttelt, mit ausgeschalteter Vibration nicht", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await padSetzen(page, { vibration: true });
    await stosse(page, 0);
    expect(await zustand(page, 0)).toBe("offen");
    await expect.poll(() => ruetteln(page)).toBe(1);
    // Vibration im Menü ausschalten (Schalter mit der Maus), weiterspielen.
    await padDruecken(page, PAD.menue, { vibration: true });
    await page.locator("#menue button[data-aktion=einstellungen]").click();
    await page.locator("#menue input[name=vibration]").click();
    expect(await page.evaluate(() => window.oxydmare.werte.vibration)).toBe(false);
    await padDruecken(page, PAD.menue, { vibration: true });
    await expect.poll(() => pausiert(page)).toBe(false);
    await stosse(page, 1);
    // Die zweite Muschel öffnet oder schließt; gerüttelt wird nicht mehr.
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    expect(await ruetteln(page)).toBe(1);
  });

  test("Spiel mit Maus und Tastatur: angeschlossenes Gamepad rüttelt nicht", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    await padSetzen(page, { vibration: true });
    await page.keyboard.press("Enter");
    await stosse(page, 0);
    expect(await zustand(page, 0)).toBe("offen");
    expect(await ruetteln(page)).toBe(0);
  });
});
