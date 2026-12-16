import { expect, test, type Page } from "./testbasis";
import { FOLGE, oeffneSpiel, starteDirekt } from "./hilfen";

// Kammer des Spiels als Vorlage (F07-S07, T237): nur gelöste Kammern, eine
// eigene Kammer mit „Abwandlung“ im Namen, die Kammer des Spiels und der
// Fortschritt bleiben unverändert (Risiko RE6).

const FORTSCHRITT = "oxydmare.fortschritt.v1";
const knopf = (aktion: string) => `#menue button[data-aktion=${aktion}]`;
/** Wahlknöpfe der sichtbaren Vorlagenseite. */
const vorlage = "#menue .menue-vorlagen:not([hidden]) button[data-aktion=vorlage]";

async function oeffneVorlagen(page: Page, geloest: string[]) {
  const { fehler } = await oeffneSpiel(page);
  await page.evaluate(([s, w]) => localStorage.setItem(s, w), [
    FORTSCHRITT,
    JSON.stringify({ geloest, aktuell: geloest[0] ?? null }),
  ] as const);
  await page.reload();
  await starteDirekt(page);
  await page.keyboard.press("Escape");
  await page.locator(knopf("eigene")).click();
  await page.locator(knopf("eigene-vorlage")).click();
  await expect(page.locator(".menue-vorlagen")).toBeVisible();
  return fehler;
}

test.describe("Vorlage aus dem Spiel (F07-S07)", () => {
  test("AK3: ohne gelöste Kammer keine Vorlage, nur ein Hinweis; Zurück führt zu den eigenen Kammern", async ({
    page,
  }) => {
    await oeffneVorlagen(page, []);
    await expect(page.locator(".menue-vorlagen .eigene-leer")).toContainText(
      "Noch keine Kammer",
    );
    await expect(page.locator(knopf("vorlage"))).toHaveCount(0);
    await page.locator(knopf("vorlagen-zurueck")).click();
    await expect(page.locator(".menue-eigene")).toBeVisible();
  });

  test("AK1, AK3: nur gelöste Kammern stehen zur Wahl, mit ihrer Nummer; die Wahl öffnet die Abwandlung in der Werkstatt", async ({
    page,
  }) => {
    const fehler = await oeffneVorlagen(page, [FOLGE[2]!.kennung, FOLGE[0]!.kennung]);
    const wahl = page.locator(vorlage);
    await expect(wahl).toHaveCount(2);
    await expect(wahl.nth(0)).toContainText(FOLGE[0]!.name);
    await expect(wahl.nth(1)).toContainText(FOLGE[2]!.name);
    // Tastatur: Der Fokus steht auf der ersten Vorlage.
    await expect(wahl.nth(0)).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.locator("#werkstatt")).toBeVisible();
    const name = `${FOLGE[2]!.name} (Abwandlung)`;
    expect(JSON.parse(await page.locator("#werkstatt textarea").inputValue()).name).toBe(
      name,
    );
    await expect(page.locator("#werkstatt .werkstatt-meldung")).toBeEmpty();
    await expect(page.locator("#werkstatt .werkstatt-pruefung")).toContainText("Lösbar", {
      timeout: 20000,
    });
    expect(fehler).toEqual([]);
  });

  test("AK2: Kammer des Spiels und Fortschritt bleiben unverändert, auch nach Änderungen an der Abwandlung", async ({
    page,
  }) => {
    await oeffneVorlagen(page, [FOLGE[0]!.kennung]);
    const vorher = await page.evaluate(() => JSON.stringify(window.oxydmareKammern[0]));
    const fortschritt = await page.evaluate((s) => localStorage.getItem(s), FORTSCHRITT);
    await page.locator(vorlage).click();
    const t = page.locator("#werkstatt textarea");
    await t.fill(
      (await t.inputValue()).replace(/"start": \[[^\]]*\]/, '"start": [0, 1, 0]'),
    );
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page.locator("#werkstatt")).toBeHidden();
    expect(await page.evaluate(() => JSON.stringify(window.oxydmareKammern[0]))).toBe(
      vorher,
    );
    expect(await page.evaluate((s) => localStorage.getItem(s), FORTSCHRITT)).toBe(
      fortschritt,
    );
    await expect(page.locator(".menue-eigene")).toContainText(
      `${FOLGE[0]!.name} (Abwandlung)`,
    );
  });
});
