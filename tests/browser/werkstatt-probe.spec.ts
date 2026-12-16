import { expect, test, type Page } from "./testbasis";
import {
  gamepadAttrappe,
  INSZENIERUNG_WARTEZEIT,
  loese,
  PAD,
  padAnschliessen,
  padDruecken,
  pausiert,
  starteDirekt,
} from "./hilfen";

// Übergänge der Probe nach der Tabelle im Editorkonzept, Zellen aus den
// Befunden M1 und M2 der Prüfung Phase 13 (T218).

const knopf = (aktion: string) => `button[data-aktion=${aktion}]`;
const werkstatt = (page: Page) => page.locator("#werkstatt");

async function neueKammer(page: Page) {
  await starteDirekt(page);
  await page.keyboard.press("Escape");
  await page.locator(`#menue ${knopf("eigene")}`).click();
  await page.locator(`#menue ${knopf("eigene-neu")}`).click();
  await expect(werkstatt(page)).toBeVisible();
}

const fokusAufRaum = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

async function probeLoesen(page: Page) {
  await fokusAufRaum(page);
  await page.keyboard.press("KeyP");
  await expect(werkstatt(page)).toBeHidden();
  await loese(page);
  await expect(page.locator("#tafel")).toBeVisible({ timeout: INSZENIERUNG_WARTEZEIT });
}

test.describe("Übergänge der Probe (F07-S02/AK3, Befunde M1, M2)", () => {
  test("M1: Lösung, P zurück ins Bauen, P startet die Probe sofort", async ({ page }) => {
    await neueKammer(page);
    await probeLoesen(page);
    await page.keyboard.press("KeyP");
    await expect(werkstatt(page)).toBeVisible();
    await fokusAufRaum(page);
    await page.keyboard.press("KeyP");
    await expect(werkstatt(page)).toBeHidden();
    await expect.poll(() => pausiert(page)).toBe(false);
  });

  test("M2: Lösung in der Probe, Escape führt zurück ins Bauen; H blendet keine Hilfe ein", async ({
    page,
  }) => {
    await neueKammer(page);
    await probeLoesen(page);
    await page.keyboard.press("KeyH");
    await expect(page.locator("#hilfe")).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(werkstatt(page)).toBeVisible();
  });

  test("M2: Pause aus der Probe, N ohne Wirkung, Escape spielt die Probe weiter", async ({
    page,
  }) => {
    await neueKammer(page);
    await fokusAufRaum(page);
    await page.keyboard.press("KeyP");
    await expect(werkstatt(page)).toBeHidden();
    // Escape bei gefangenem Zeiger gibt ihn frei (Attrappe wie im Browser),
    // die Freigabe pausiert und öffnet das Menü.
    await page.keyboard.press("Escape");
    await expect(page.locator("#menue")).toBeVisible();
    const vorher = await page.evaluate(() => window.oxydmare.beruehrungen);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.perle.pos = { x: s.perle.pos.x + 1, y: s.perle.pos.y, z: s.perle.pos.z };
    });
    const pos = await page.evaluate(() => ({ ...window.oxydmare.perle.pos }));
    await page.keyboard.press("KeyN");
    // N hätte die Perle an den Start gesetzt.
    expect(await page.evaluate(() => ({ ...window.oxydmare.perle.pos }))).toEqual(pos);
    expect(await page.evaluate(() => window.oxydmare.beruehrungen)).toBe(vorher);
    await page.keyboard.press("Escape");
    await expect(page.locator("#menue")).toBeHidden();
    await expect.poll(() => pausiert(page)).toBe(false);
    await expect(werkstatt(page)).toBeHidden();
  });

  test("M2 mit Gamepad: nach der Lösung in der Probe keine Hilfe, A zurück ins Bauen", async ({
    page,
  }) => {
    await gamepadAttrappe(page);
    await neueKammer(page);
    await padAnschliessen(page);
    await probeLoesen(page);
    await padDruecken(page, PAD.ansicht);
    await expect(page.locator("#hilfe")).toBeHidden();
    await padDruecken(page, PAD.a);
    await expect(werkstatt(page)).toBeVisible();
  });
});
