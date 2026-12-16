import { expect, test } from "./testbasis";
import { oeffneSpiel, pausiert, starteDirekt, WARTEZEIT } from "./hilfen";

const menue = "#menue";
const knopf = (aktion: string) => `#menue button[data-aktion=${aktion}]`;
const regler = (k: string) => `#menue input[name=${k}]`;

async function stelle(page: import("@playwright/test").Page, k: string, wert: number) {
  await page.locator(regler(k)).evaluate((e, w) => {
    const r = e as HTMLInputElement;
    r.value = String(w);
    r.dispatchEvent(new Event("input", { bubbles: true }));
  }, wert);
}

test.describe("Pausenmenü (T047)", () => {
  test.beforeEach(async ({ page }) => {
    await oeffneSpiel(page);
    await page.evaluate(() => localStorage.removeItem("oxydmare.einstellungen.v1"));
  });

  test("F04-S03/AK1, AK2: Escape öffnet das Menü, Weiterspielen schließt es", async ({
    page,
  }) => {
    await page.keyboard.press("Enter");
    await page.evaluate(() => document.exitPointerLock());
    await page.keyboard.press("Escape");
    await expect(page.locator(menue)).toBeVisible();
    for (const a of ["weiter", "neu", "einstellungen"]) {
      await expect(page.locator(knopf(a))).toBeVisible();
    }
    await page.locator(knopf("weiter")).click();
    await expect(page.locator(menue)).toBeHidden();
    expect(await pausiert(page)).toBe(false);
  });

  test("F04-S03/AK3: Verliert das Fenster den Fokus, pausiert das Spiel", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect.poll(() => pausiert(page)).toBe(true);
    await expect(page.locator(menue)).toBeVisible();
  });

  test("F04-S03/AK2: Kammer neu beginnen schließt die Muscheln und spielt weiter", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.muschelspiel!.beruehre(0);
      s.pausiert = true;
      window.oxydmareSteuerung.pause();
    });
    await page.locator(knopf("neu")).click();
    expect(await pausiert(page)).toBe(false);
    expect(
      await page.evaluate(() =>
        window.oxydmare.muschelspiel!.muscheln.every((m) => m.zustand === "zu"),
      ),
    ).toBe(true);
  });

  test("F01-S08/AK1 bis AK3, F03-S03/AK3: Einstellungen wirken sofort und bleiben", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    await page.locator(knopf("einstellungen")).click();
    await stelle(page, "empfindlichkeit", 0.06);
    await stelle(page, "lautstaerke", 0.4);
    await page.locator(regler("achseUmkehren")).check();
    await page.locator(regler("klangAus")).check();
    const w = await page.evaluate(() => window.oxydmare.werte);
    expect(w.empfindlichkeit).toBe(0.06);
    expect(w.lautstaerke).toBe(0.4);
    expect(w.achseUmkehren).toBe(true);
    expect(w.klangAus).toBe(true);
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-bereit", "true");
    const nachher = await page.evaluate(() => window.oxydmare.werte);
    expect(nachher.empfindlichkeit).toBe(0.06);
    expect(nachher.achseUmkehren).toBe(true);
    // Standardwerte setzen nur die Spielereinstellungen zurück.
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    await page.locator(knopf("einstellungen")).click();
    await page.locator(knopf("standard")).click();
    expect(await page.evaluate(() => window.oxydmare.werte.empfindlichkeit)).toBe(0.03);
  });

  test("Menü und Einstellungsfeld bleiben im Gleichklang", async ({ page }) => {
    await starteDirekt(page);
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    await page.locator(knopf("einstellungen")).click();
    await stelle(page, "sichtfeld", 80);
    await page.keyboard.press("Control+Alt+KeyJ");
    await expect(page.locator("#einstellungsfeld input[name=sichtfeld]")).toHaveValue(
      "80",
    );
  });

  test("Lösung während das Menü offen ist: Lösungstafel ersetzt das Menü", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => {
      window.oxydmareSteuerung.pause();
      window.oxydmareSteuerung.kammerGeloest();
    });
    await expect(page.locator(menue)).toBeHidden();
    await expect(page.locator("#tafel h1")).toHaveText("Kammer gelöst");
  });
});

test.describe("Zurückhaltende Oberfläche (T049)", () => {
  test("F03-S04/AK1: Fortschrittsanzeige tritt zurück und erscheint bei Änderung wieder", async ({
    page,
  }) => {
    await starteDirekt(page);
    const anzeige = page.locator("#fortschritt");
    await expect(anzeige).not.toHaveClass(/ruhend/);
    await expect(anzeige).toHaveClass(/ruhend/, { timeout: WARTEZEIT });
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    await expect(anzeige).not.toHaveClass(/ruhend/);
  });

  test("F03-S04/AK2: Tafel, Menü und Anzeigen nutzen dieselben Gestaltungswerte", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    const stile = await page.evaluate(() => {
      const s = (sel: string) => getComputedStyle(document.querySelector(sel)!);
      return {
        menueFlaeche: s("#menue").backgroundColor,
        tafelFlaeche: s("#tafel").backgroundColor,
        // Ein nicht fokussierter Knopf; der fokussierte ist hervorgehoben.
        knopfRand: s("#menue button[data-aktion=neu]").borderTopColor,
        anzeigeFarbe: s("#fortschritt").color,
        menueTitel: s("#menue h1").color,
      };
    });
    expect(stile.menueFlaeche).toBe(stile.tafelFlaeche);
    expect(stile.anzeigeFarbe).toBe(stile.menueTitel);
    expect(stile.knopfRand).toContain("201, 162, 74");
  });
});

test.describe("Befunde der Prüfung Phase 3 zum Menü", () => {
  test("M1: Menü allein mit der Tastatur bedienbar", async ({ page }) => {
    await starteDirekt(page);
    await page.evaluate(() => window.oxydmare.muschelspiel!.beruehre(0));
    await page.keyboard.press("Escape");
    await expect.poll(() => pausiert(page)).toBe(true);
    await expect(page.locator(menue)).toBeVisible();
    // Fokus liegt auf „Weiterspielen“; Tab führt zu „Kammer neu beginnen“.
    await expect(page.locator(knopf("weiter"))).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator(knopf("neu"))).toBeFocused();
    await page.keyboard.press("Enter");
    expect(await pausiert(page)).toBe(false);
    expect(
      await page.evaluate(() =>
        window.oxydmare.muschelspiel!.muscheln.every((m) => m.zustand === "zu"),
      ),
    ).toBe(true);
    // Einstellungen per Tastatur: Regler mit Pfeiltaste verstellen. Escape
    // gibt im echten Browser den gefangenen Zeiger frei; hier wie vom Browser.
    await page.evaluate(() => document.exitPointerLock());
    await expect(page.locator(menue)).toBeVisible();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.locator(knopf("einstellungen"))).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(regler("lautstaerke"))).toBeVisible();
    await page.locator(regler("lautstaerke")).focus();
    await page.keyboard.press("ArrowRight");
    expect(await page.evaluate(() => window.oxydmare.werte.lautstaerke)).toBeCloseTo(
      0.85,
    );
    expect(await pausiert(page)).toBe(true);
    // Schalter mit der Leertaste
    await page.locator(regler("klangAus")).focus();
    await page.keyboard.press("Space");
    expect(await page.evaluate(() => window.oxydmare.werte.klangAus)).toBe(true);
  });

  test("M2: Änderungen im Einstellungsfeld gehen bei Menüänderungen nicht verloren", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    await page.locator(knopf("einstellungen")).click();
    await page.keyboard.press("Control+Alt+KeyJ");
    await page.locator("#einstellungsfeld input[name=widerstand]").evaluate((e) => {
      const r = e as HTMLInputElement;
      r.value = "2";
      r.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.locator("#einstellungsfeld input[name=lautstaerke]").evaluate((e) => {
      const r = e as HTMLInputElement;
      r.value = "0.3";
      r.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // Das offene Menü zeigt den im Feld geänderten Spielerwert.
    await expect(page.locator(regler("lautstaerke"))).toHaveValue("0.3");
    await stelle(page, "sichtfeld", 70);
    const w = await page.evaluate(() => window.oxydmare.werte);
    expect(w.widerstand).toBe(2);
    expect(w.sichtfeld).toBe(70);
  });

  test("N2: Fortschritt bleibt in der Pause sichtbar und liegt über dem Menü", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    await page.waitForTimeout(4500);
    await expect(page.locator("#fortschritt")).not.toHaveClass(/ruhend/);
    const ebenen = await page.evaluate(() => ({
      anzeige: Number(getComputedStyle(document.querySelector("#fortschritt")!).zIndex),
      menue: Number(getComputedStyle(document.querySelector("#menue")!).zIndex),
    }));
    expect(ebenen.anzeige).toBeGreaterThan(ebenen.menue);
  });

  test("N8: verborgene Seite pausiert das Spiel", async ({ page }) => {
    await starteDirekt(page);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => pausiert(page)).toBe(true);
  });
});
