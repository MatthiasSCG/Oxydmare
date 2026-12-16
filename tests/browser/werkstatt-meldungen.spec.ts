import { expect, test, type Page } from "./testbasis";
import { starteDirekt } from "./hilfen";

// Meldungen in Alltagssprache und Hervorhebung im Raum (F07-S03/AK1, T204).

const knopf = (aktion: string) => `button[data-aktion=${aktion}]`;
const text = (page: Page) => page.locator("#werkstatt textarea");
const meldung = (page: Page) => page.locator("#werkstatt .werkstatt-meldung");
const markiert = (page: Page) => page.evaluate(() => window.oxydmare.markierung.ort);

async function neueKammer(page: Page) {
  const { fehler } = await starteDirekt(page);
  await page.keyboard.press("Escape");
  await page.locator(`#menue ${knopf("eigene")}`).click();
  await page.locator(`#menue ${knopf("eigene-neu")}`).click();
  await expect(page.locator("#werkstatt")).toBeVisible();
  return fehler;
}

async function ersetze(page: Page, alt: string, neu: string) {
  const t = await text(page).inputValue();
  expect(t).toContain(alt);
  await text(page).fill(t.replace(alt, neu));
}

test.describe("Meldungen der Prüfung beim Bauen (F07-S03/AK1, T204)", () => {
  test("Hindernis mit vertauschten Ecken: Meldung nennt es, die Stelle leuchtet; behoben erlischt sie", async ({
    page,
  }) => {
    const fehler = await neueKammer(page);
    await ersetze(page, '"hindernisse": []', '"hindernisse": [[1, 3, -1, -1, 1, -3]]');
    await expect(meldung(page)).toContainText("Fehler: Hindernis Nr. 1");
    await expect(meldung(page)).toContainText("die ersten drei Zahlen");
    await expect(meldung(page)).toContainText("leuchtet im Raum auf");
    await expect(meldung(page)).not.toContainText("hindernisse[0]");
    await expect
      .poll(() => markiert(page))
      .toEqual({ min: { x: -1, y: 1, z: -3 }, max: { x: 1, y: 3, z: -1 } });
    // Sichtprüfung (Definition of Done): Bild im Testergebnis.
    await page.screenshot({ path: "test-results/werkstatt-markierung.png" });
    await ersetze(page, "[1, 3, -1, -1, 1, -3]", "[-1, 1, -3, 1, 3, -1]");
    await expect(meldung(page)).toHaveText("");
    await expect.poll(() => markiert(page)).toBeNull();
    expect(fehler).toEqual([]);
  });

  test("Startpunkt außerhalb: Meldung in Alltagssprache, Startpunkt leuchtet", async ({
    page,
  }) => {
    await neueKammer(page);
    await ersetze(page, '"start": [0, 2, 3]', '"start": [0, 2, 9]');
    await expect(meldung(page)).toContainText("Der Startpunkt liegt nicht im Raum");
    await expect.poll(() => markiert(page)).not.toBeNull();
  });

  test("Unvollständiger Text hebt keine Stelle hervor; Verlassen der Werkstatt löscht die Hervorhebung", async ({
    page,
  }) => {
    await neueKammer(page);
    await ersetze(page, '"hindernisse": []', '"hindernisse": [[3, 3, 3, 1, 1, 1]]');
    await expect.poll(() => markiert(page)).not.toBeNull();
    // Syntaxfehler: die Zeilenmeldung, keine Hervorhebung.
    await ersetze(page, '"hindernisse"', '"hindernisse');
    await expect(meldung(page)).toContainText("Zeile");
    await expect.poll(() => markiert(page)).toBeNull();
    // Wieder fehlerhaft, dann „Fertig“ (zweimal, weil ungesicherte Änderungen nachfragen).
    await ersetze(page, '"hindernisse', '"hindernisse"');
    await expect.poll(() => markiert(page)).not.toBeNull();
    await page.locator(`#werkstatt ${knopf("werkstatt-fertig")}`).click();
    if (await page.locator("#werkstatt").isVisible())
      await page.locator(`#werkstatt ${knopf("werkstatt-fertig")}`).click();
    await expect(page.locator("#werkstatt")).toBeHidden();
    await expect.poll(() => markiert(page)).toBeNull();
  });

  test("Probe blendet die Hervorhebung aus, zurück beim Bauen erscheint sie wieder", async ({
    page,
  }) => {
    await neueKammer(page);
    // Gültiger Text, den die Prüfung beanstandet: Der Startpunkt ist zugebaut,
    // die Stelle leuchtet. Seit T245 startet die Probe nur mit fehlerfreiem
    // Text; vorher nutzte dieser Test einen Formatfehler.
    await ersetze(page, '"hindernisse": []', '"hindernisse": [[-1, 1, 2, 1, 3, 4]]');
    await expect.poll(() => markiert(page), { timeout: 20000 }).not.toBeNull();
    const vorher = await markiert(page);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("KeyP");
    await expect(page.locator("#werkstatt")).toBeHidden();
    expect(await markiert(page)).toBeNull();
    await page.keyboard.press("KeyP");
    await expect(page.locator("#werkstatt")).toBeVisible();
    expect(await markiert(page)).toEqual(vorher);
  });
});
