import { expect, test, type Page } from "./testbasis";
import { starteDirekt } from "./hilfen";

// Speicherfehler in der Werkstatt (Befund H1 der Prüfung Phase 14, T244):
// Ist der Speicher des Browsers voll oder gesperrt, darf die Werkstatt nicht
// „Gesichert.“ zeigen; die Meldung steht in der Werkstatt und bleibt nach dem
// Verlassen in der Liste der eigenen Kammern stehen. Nachgestellt wird ein
// voller Speicher: Jedes Schreiben wirft wie beim Überschreiten des Kontingents.

const knopf = (aktion: string) => `button[data-aktion=${aktion}]`;
const text = (page: Page) => page.locator("#werkstatt textarea");
const zustand = (page: Page) => page.locator("#werkstatt .werkstatt-zustand");
const VOLL = "Der Speicher des Browsers ist voll";

async function neueKammer(page: Page) {
  const { fehler } = await starteDirekt(page);
  await page.keyboard.press("Escape");
  await page.locator(`#menue ${knopf("eigene")}`).click();
  await page.locator(`#menue ${knopf("eigene-neu")}`).click();
  await expect(page.locator("#werkstatt")).toBeVisible();
  return fehler;
}

/** Ab jetzt wirft jedes Schreiben in den Speicher, wie bei vollem Kontingent. */
const speicherVoll = (page: Page) =>
  page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("voll", "QuotaExceededError");
    };
  });

test.describe("Speicherfehler in der Werkstatt (Befund H1, T244)", () => {
  test("Sichern misslingt: die Werkstatt meldet es statt „Gesichert.“; „Fertig“ fragt nach; die Liste zeigt die Meldung", async ({
    page,
  }) => {
    await neueKammer(page);
    await speicherVoll(page);
    const t = await text(page).inputValue();
    await text(page).fill(
      t.replace('"hindernisse": []', '"hindernisse": [[-1, 0, -1, 1, 1, 1]]'),
    );
    // Nach der Sicherpause von zwei Sekunden.
    await expect(zustand(page)).toContainText(VOLL);
    await expect(zustand(page)).not.toHaveText("Gesichert.");
    await page.locator(`#werkstatt ${knopf("werkstatt-fertig")}`).click();
    await expect(page.locator(`#werkstatt ${knopf("werkstatt-fertig")}`)).toContainText(
      "Nicht gesichert",
    );
    await page.locator(`#werkstatt ${knopf("werkstatt-fertig")}`).click();
    await expect(page.locator("#werkstatt")).toBeHidden();
    await expect(page.locator("#menue .eigene-meldung")).toContainText(VOLL);
  });

  test("Freigeben misslingt bei vollem Speicher: keine Freigabe, Meldung in der Werkstatt", async ({
    page,
  }) => {
    await neueKammer(page);
    await expect(page.locator("#werkstatt .werkstatt-pruefung")).toContainText("Lösbar", {
      timeout: 20000,
    });
    await speicherVoll(page);
    await page.locator(`#werkstatt ${knopf("werkstatt-freigeben")}`).click();
    await expect(zustand(page)).toContainText(VOLL);
    await expect(page.locator("#werkstatt .werkstatt-pruefung")).not.toContainText(
      "Freigegeben",
    );
    await expect(
      page.locator(`#werkstatt ${knopf("werkstatt-freigeben")}`),
    ).toBeEnabled();
  });
});
