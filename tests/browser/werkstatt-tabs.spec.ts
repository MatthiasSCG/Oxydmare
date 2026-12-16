import { expect, test, type Page } from "./testbasis";
import { starteDirekt } from "./hilfen";

// Zwei Werkstätten in zwei Fenstern (F07-S01/AK4, Befund M3 der Prüfung
// Phase 13, T221). Das andere Fenster wird wie im bestehenden Test der Liste
// nachgebildet: Es schreibt in den Speicher, der Browser meldet das mit einem
// „storage“-Ereignis.

const EIGENE = "oxydmare.eigene.v1";
const knopf = (aktion: string) => `button[data-aktion=${aktion}]`;
const text = (page: Page) => page.locator("#werkstatt textarea");
const zustand = (page: Page) => page.locator("#werkstatt .werkstatt-zustand");
const gespeichert = (page: Page) =>
  page.evaluate(
    (s) =>
      JSON.parse(localStorage.getItem(s) ?? "null") as {
        stand: number;
        kammern: { id: string; text: string }[];
      },
    EIGENE,
  );

async function neueKammer(page: Page) {
  await starteDirekt(page);
  await page.keyboard.press("Escape");
  await page.locator(`#menue ${knopf("eigene")}`).click();
  await page.locator(`#menue ${knopf("eigene-neu")}`).click();
  await expect(page.locator("#werkstatt")).toBeVisible();
}

/** Das andere Fenster ändert den Text der Kammer und meldet es wie der Browser. */
async function anderesFensterAendert(page: Page, neuerName: string) {
  await page.evaluate(
    ([s, name]) => {
      const b = JSON.parse(localStorage.getItem(s)!) as {
        stand: number;
        kammern: { text: string; name: string }[];
      };
      const k = b.kammern[0]!;
      k.text = k.text.replace(/"name": "[^"]*"/, `"name": "${name}"`);
      k.name = name;
      localStorage.setItem(s, JSON.stringify({ ...b, stand: b.stand + 1 }));
      window.dispatchEvent(new StorageEvent("storage", { key: s }));
    },
    [EIGENE, neuerName] as const,
  );
}

test.describe("Zwei Werkstätten in zwei Fenstern (F07-S01/AK4, Befund M3)", () => {
  test("eine Änderung im anderen Fenster wird gemeldet und nicht überschrieben", async ({
    page,
  }) => {
    await neueKammer(page);
    await anderesFensterAendert(page, "Aus Fenster B");
    await expect(zustand(page)).toContainText("in einem anderen Fenster geändert");
    // Weitertippen hier sichert nichts, auch nicht nach der Sicherpause.
    const t = await text(page).inputValue();
    await text(page).fill(
      t.replace('"hindernisse": []', '"hindernisse": [[-1, 0, -1, 1, 1, 1]]'),
    );
    await expect(zustand(page)).toContainText("in einem anderen Fenster geändert");
    // Ausnahme von der Regel „auf Wirkung warten“ (Lernlog L006): Geprüft wird,
    // dass etwas ausbleibt, das eine Zeitpause von 2 s auslösen würde.
    await page.waitForTimeout(2500);
    const b = await gespeichert(page);
    expect(b.kammern[0]!.text).toContain("Aus Fenster B");
    expect(b.kammern[0]!.text).not.toContain("[-1, 0, -1, 1, 1, 1]");
    // Freigeben ist gesperrt; Fertig fragt einmal nach und verlässt ohne zu sichern.
    await expect(
      page.locator(`#werkstatt ${knopf("werkstatt-freigeben")}`),
    ).toBeDisabled();
    await page.locator(`#werkstatt ${knopf("werkstatt-fertig")}`).click();
    await expect(page.locator("#werkstatt")).toBeVisible();
    await page.locator(`#werkstatt ${knopf("werkstatt-fertig")}`).click();
    await expect(page.locator("#werkstatt")).toBeHidden();
    expect((await gespeichert(page)).kammern[0]!.text).toContain("Aus Fenster B");
  });

  test("neu geöffnet zeigt die Werkstatt den Stand des anderen Fensters und sichert wieder", async ({
    page,
  }) => {
    await neueKammer(page);
    await anderesFensterAendert(page, "Aus Fenster B");
    // Fertig fragt einmal nach, weil hier nichts mehr gesichert wird.
    await page.locator(`#werkstatt ${knopf("werkstatt-fertig")}`).click();
    await page.locator(`#werkstatt ${knopf("werkstatt-fertig")}`).click();
    await expect(page.locator("#werkstatt")).toBeHidden();
    await page
      .locator(`#menue ${knopf("eigene-bearbeiten")}`)
      .first()
      .click();
    await expect(text(page)).toHaveValue(/"name": "Aus Fenster B"/);
    await expect(zustand(page)).not.toContainText("anderen Fenster");
    const t = await text(page).inputValue();
    await text(page).fill(
      t.replace('"hindernisse": []', '"hindernisse": [[-1, 0, -1, 1, 1, 1]]'),
    );
    await expect
      .poll(async () => (await gespeichert(page)).kammern[0]!.text, { timeout: 10000 })
      .toContain("[-1, 0, -1, 1, 1, 1]");
  });

  test("eine Änderung an einer anderen Kammer stört die offene Werkstatt nicht", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.evaluate((s) => {
      const b = JSON.parse(localStorage.getItem(s)!) as {
        stand: number;
        kammern: unknown[];
      };
      const fremd = {
        id: "andere",
        name: "Andere",
        text: '{"name": "Andere"}',
        freigegeben: false,
        geloest: false,
        geaendert: "2026-11-28T12:00:00Z",
      };
      localStorage.setItem(
        s,
        JSON.stringify({ stand: b.stand + 1, kammern: [...b.kammern, fremd] }),
      );
      window.dispatchEvent(new StorageEvent("storage", { key: s }));
    }, EIGENE);
    await expect(zustand(page)).not.toContainText("anderen Fenster");
    const t = await text(page).inputValue();
    await text(page).fill(
      t.replace('"hindernisse": []', '"hindernisse": [[-1, 0, -1, 1, 1, 1]]'),
    );
    await expect
      .poll(async () => (await gespeichert(page)).kammern[0]!.text, { timeout: 10000 })
      .toContain("[-1, 0, -1, 1, 1, 1]");
  });
});
