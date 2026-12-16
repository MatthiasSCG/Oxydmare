import { expect, test, type Page } from "./testbasis";
import { oeffneSpiel, WARTEZEIT } from "./hilfen";

const feld = (page: Page) => page.locator("#einstellungsfeld");
const regler = (page: Page, k: string) =>
  page.locator(`#einstellungsfeld input[name=${k}]`);

/** Setzt einen Regler wie per Hand und löst das Eingabeereignis aus. */
async function stelle(page: Page, k: string, wert: number) {
  await regler(page, k).evaluate((e, w) => {
    const r = e as HTMLInputElement;
    r.value = String(w);
    r.dispatchEvent(new Event("input", { bubbles: true }));
  }, wert);
}

test.describe("Einstellungsfeld (F01-S07, F01-S08)", () => {
  test.beforeEach(async ({ page }) => {
    await oeffneSpiel(page);
    await page.evaluate(() => localStorage.removeItem("oxydmare.einstellungen.v1"));
  });

  test("F05-S06/AK1, AK2: J allein öffnet nichts, die Hilfe nennt das Feld nicht; Strg + Alt + J zeigt es mit Bildrate", async ({
    page,
  }) => {
    // Spielfassung: kein Entwicklerwerkzeug sichtbar.
    await page.keyboard.press("KeyJ");
    await expect(feld(page)).toBeHidden();
    await page.keyboard.press("KeyH");
    await expect(page.locator("#hilfe")).toBeVisible();
    await expect(page.locator("#hilfe")).not.toContainText("Einstellungen");
    await expect(page.locator("#tafel")).not.toContainText("Einstellungen");
    await page.keyboard.press("KeyH");
    // Für die Abstimmung: die versteckte Kombination, samt Bildrate.
    await page.keyboard.press("Control+Alt+KeyJ");
    await expect(feld(page)).toBeVisible();
    await expect
      .poll(() => page.locator("#einstellungsfeld .bildrate").textContent(), {
        timeout: WARTEZEIT,
      })
      .toMatch(/\d/);
    // Strg + Alt + H löst nicht die Hilfe aus, Strg oder Alt allein auch
    // nicht (T171, Befund N2); Strg + Alt + Umschalt + J schließt das Feld nicht.
    // Je Taste einzeln geprüft, weil die Hilfe bei jedem Auslösen umschaltet
    // (T176, Befund M1 der Nachprüfung).
    for (const taste of ["Control+Alt+KeyH", "Control+KeyH", "Alt+KeyH", "Meta+KeyH"]) {
      await page.keyboard.press(taste);
      await expect(page.locator("#hilfe"), taste).toBeHidden();
    }
    await page.keyboard.press("Control+Alt+Shift+KeyJ");
    await expect(feld(page)).toBeVisible();
  });

  test("F01-S07/AK1: Strg + Alt + J blendet das Feld ein und aus", async ({ page }) => {
    await expect(feld(page)).toBeHidden();
    await page.keyboard.press("Control+Alt+KeyJ");
    await expect(feld(page)).toBeVisible();
    for (const k of ["empfindlichkeit", "beschleunigung", "widerstand", "abprall"]) {
      await expect(regler(page, k)).toBeVisible();
    }
    await expect(regler(page, "kameraNachlauf")).toBeVisible();
    await page.keyboard.press("Control+Alt+KeyJ");
    await expect(feld(page)).toBeHidden();
  });

  test("F01-S07/AK2: Änderung wirkt sofort im laufenden Spiel", async ({ page }) => {
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+Alt+KeyJ");
    await expect(feld(page)).toBeVisible();
    // Das Spiel läuft weiter, während das Feld offen ist.
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(false);
    await stelle(page, "widerstand", 3);
    expect(await page.evaluate(() => window.oxydmare.werte.widerstand)).toBe(3);
    await expect(page.locator("#einstellungsfeld output.geaendert")).toHaveCount(1);
  });

  test("F01-S07/AK4, F01-S08/AK3: Werte überstehen ein Neuladen, Standard setzt zurück", async ({
    page,
  }) => {
    await page.keyboard.press("Control+Alt+KeyJ");
    await stelle(page, "abprall", 0.8);
    await regler(page, "achseUmkehren").check();
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-bereit", "true");
    expect(await page.evaluate(() => window.oxydmare.werte.abprall)).toBe(0.8);
    expect(await page.evaluate(() => window.oxydmare.werte.achseUmkehren)).toBe(true);
    await page.keyboard.press("Control+Alt+KeyJ");
    await expect(regler(page, "abprall")).toHaveValue("0.8");
    await page.locator("#einstellungsfeld button[data-aktion=standard]").click();
    expect(await page.evaluate(() => window.oxydmare.werte.abprall)).toBe(0.45);
    await page.reload();
    expect(await page.evaluate(() => window.oxydmare.werte.achseUmkehren)).toBe(false);
  });

  test("F01-S07/AK3: Werte lassen sich mit einem Klick als Text kopieren", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.keyboard.press("Control+Alt+KeyJ");
    await stelle(page, "widerstand", 2);
    await page.locator("#einstellungsfeld button[data-aktion=kopieren]").click();
    // Kein Verweis auf eine interne Datei (Befund M1 der Prüfung Phase 17, T304).
    await expect(page.locator("#einstellungsfeld .meldung")).toHaveText(
      "Werte kopiert. Sie lassen sich jetzt als Text einfügen.",
    );
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain("Oxydmare-Einstellungen, Version");
    expect(text).toMatch(/^widerstand = 2 .*\(geändert\)$/m);
  });

  test("F01-S07/AK3: Ausweg, wenn der Browser das Kopieren verweigert", async ({
    page,
  }) => {
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("verweigert"));
    });
    await page.keyboard.press("Control+Alt+KeyJ");
    await page.locator("#einstellungsfeld button[data-aktion=kopieren]").click();
    await expect(page.locator("#einstellungsfeld .ausweich")).toBeVisible();
    await expect(page.locator("#einstellungsfeld .ausweich")).toHaveValue(
      /Oxydmare-Einstellungen/,
    );
    await expect(page.locator("#einstellungsfeld .meldung")).toContainText("Strg+C");
  });
});
