import { expect, test, type Page } from "./testbasis";
import { FOLGE, loese, oeffneSpiel, starteDirekt } from "./hilfen";

// Erste und zweite Kammer der Folge, gelesen aus den Kammerdateien (T113).
const ERSTE = FOLGE[0]!;
const ZWEITE = FOLGE[1]!;

const knopf = (aktion: string) => `#menue button[data-aktion=${aktion}]`;
const kammerknopf = (nr: number) => `#menue button[data-aktion=kammer][data-nr="${nr}"]`;
const SCHLUESSEL = "oxydmare.fortschritt.v1";
const gespeichert = (page: Page) =>
  page.evaluate(
    (s) => JSON.parse(localStorage.getItem(s) ?? "null") as unknown,
    SCHLUESSEL,
  );
const kammername = (page: Page) => page.evaluate(() => window.oxydmare.kammer.name);

/** Legt einen Fortschritt ab und lädt das Spiel neu. */
async function mitFortschritt(page: Page, f: object) {
  await oeffneSpiel(page);
  await page.evaluate(([s, w]) => localStorage.setItem(s, w), [
    SCHLUESSEL,
    JSON.stringify(f),
  ] as const);
  await page.reload();
  await starteDirekt(page);
}

async function oeffneKammerauswahl(page: Page) {
  await page.keyboard.press("Escape");
  await expect(page.locator("#menue")).toBeVisible();
  await page.locator(knopf("kammerauswahl")).click();
  await expect(page.locator(".menue-kammern")).toBeVisible();
}

test.describe("Kammerauswahl und Fortschritt (T059)", () => {
  test("F04-S03/AK2, F04-S01/AK3: Auswahl zeigt den Stand, spätere Kammern sind verschlossen", async ({
    page,
  }) => {
    const { fehler } = await starteDirekt(page);
    await oeffneKammerauswahl(page);
    await expect(page.locator(kammerknopf(0))).toContainText("hier");
    await expect(page.locator(kammerknopf(0))).toBeFocused();
    await expect(page.locator(kammerknopf(1))).toBeDisabled();
    await expect(page.locator(kammerknopf(1))).toContainText("verschlossen");
    await page.locator(knopf("kammern-zurueck")).click();
    await expect(page.locator(knopf("weiter"))).toBeVisible();
    expect(fehler).toEqual([]);
  });

  test("F04-S02/AK1, AK2: nach dem Lösen gespeichert, nach Neuladen geht es dort weiter", async ({
    page,
  }) => {
    await starteDirekt(page);
    await loese(page);
    // Gespeichert im Moment der Lösung, noch vor der Lösungstafel.
    expect(await gespeichert(page)).toEqual({
      geloest: [ERSTE.kennung],
      aktuell: ZWEITE.kennung,
    });
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-bereit", "true");
    expect(await kammername(page)).toBe(ZWEITE.name);
    await expect(page.locator("#tafel .tafel-hinweis")).toContainText(
      "Weiter in Kammer 2 von",
    );
  });

  test("F04-S01/AK3: eine gelöste Kammer lässt sich erneut spielen", async ({ page }) => {
    await mitFortschritt(page, { geloest: [ERSTE.kennung], aktuell: ZWEITE.kennung });
    expect(await kammername(page)).toBe(ZWEITE.name);
    await oeffneKammerauswahl(page);
    await expect(page.locator(kammerknopf(0))).toContainText("gelöst");
    await page.locator(kammerknopf(0)).click();
    await expect(page.locator("#menue")).toBeHidden();
    expect(await kammername(page)).toBe(ERSTE.name);
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(false);
    // Die gelöste Kammer zählt weiter als gelöst, weiter geht es nun hier.
    expect(await gespeichert(page)).toEqual({
      geloest: [ERSTE.kennung],
      aktuell: ERSTE.kennung,
    });
  });

  test("Kammerauswahl allein mit der Tastatur: wählen, verschlossene überspringen, zurücksetzen (Befund N5, Phase 4)", async ({
    page,
  }) => {
    await mitFortschritt(page, { geloest: [ERSTE.kennung], aktuell: ZWEITE.kennung });
    await page.keyboard.press("Escape");
    await expect(page.locator(knopf("weiter"))).toBeFocused();
    // Weiterspielen, Neu beginnen, Einstellungen, Kammerauswahl
    for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
    await expect(page.locator(knopf("kammerauswahl"))).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(kammerknopf(1))).toBeFocused();
    // Tab überspringt die verschlossene Kammer 3.
    await page.keyboard.press("Tab");
    await expect(page.locator(knopf("zuruecksetzen"))).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator(kammerknopf(0))).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#menue")).toBeHidden();
    expect(await kammername(page)).toBe(ERSTE.name);

    // Erneut ins Menü (wie beim Freigeben des Zeigers durch Escape im Browser).
    await page.evaluate(() => document.exitPointerLock());
    await page.keyboard.press("Escape");
    await expect(page.locator("#menue")).toBeVisible();
    await page.locator(knopf("kammerauswahl")).focus();
    await page.keyboard.press("Enter");
    await page.locator(knopf("zuruecksetzen")).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    expect(await gespeichert(page)).toEqual({ geloest: [], aktuell: ERSTE.kennung });
    await page.locator(knopf("kammern-zurueck")).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(knopf("weiter"))).toBeFocused();
  });

  test("F04-S04/AK1, AK2: Auswahl gliedert nach Kapiteln und zeigt den Stand je Kapitel", async ({
    page,
  }) => {
    await mitFortschritt(page, { geloest: [ERSTE.kennung], aktuell: ZWEITE.kennung });
    await oeffneKammerauswahl(page);
    const kopf = page.locator("#menue .menue-kapitel");
    const kapitelzahl = new Set(FOLGE.map((k) => k.kapitel)).size;
    const imErsten = FOLGE.filter((k) => k.kapitel === ERSTE.kapitel).length;
    await expect(kopf).toHaveCount(kapitelzahl);
    await expect(kopf.first()).toHaveText(
      `Kapitel 1: Muschelgrund, 1 von ${imErsten} gelöst`,
    );
    // Die Überschrift steht vor der ersten Kammer.
    expect(
      await page.evaluate(
        () => document.querySelector(".menue-kammerliste")!.firstElementChild!.className,
      ),
    ).toBe("menue-kapitel");
  });

  test("F04-S04/AK1, AK3: zwei Kapitel mit je eigener Überschrift, Tastatur über die Kapitelgrenze (Befund M5, Phase 6)", async ({
    page,
  }) => {
    await starteDirekt(page);
    await oeffneKammerauswahl(page);
    await page.evaluate(() => {
      const menue = (
        window as unknown as {
          oxydmareMenue: { setzeKammern(e: unknown[]): void };
        }
      ).oxydmareMenue;
      const k1 = { nr: 1, name: "Muschelgrund" };
      const k2 = { nr: 2, name: "Strömungsfelder" };
      menue.setzeKammern([
        { name: "A", geloest: true, waehlbar: true, aktuell: false, kapitel: k1 },
        { name: "B", geloest: true, waehlbar: true, aktuell: true, kapitel: k1 },
        { name: "C", geloest: false, waehlbar: true, aktuell: false, kapitel: k2 },
        { name: "D", geloest: false, waehlbar: false, aktuell: false, kapitel: k2 },
      ]);
    });
    const reihenfolge = await page.evaluate(() =>
      [...document.querySelector(".menue-kammerliste")!.children].map((e) =>
        e.tagName === "H2" ? e.textContent : (e as HTMLElement).dataset.nr,
      ),
    );
    expect(reihenfolge).toEqual([
      "Kapitel 1: Muschelgrund, 2 von 2 gelöst",
      "0",
      "1",
      "Kapitel 2: Strömungsfelder, 0 von 2 gelöst",
      "2",
      "3",
    ]);
    // Tab vom letzten Knopf des ersten Kapitels führt zum ersten des zweiten;
    // die gesperrte Kammer D wird übersprungen.
    await page.locator(kammerknopf(1)).focus();
    await page.keyboard.press("Tab");
    await expect(page.locator(kammerknopf(2))).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator(knopf("zuruecksetzen"))).toBeFocused();
  });

  test("Auswahl während der Lösungsinszenierung: gewählte Kammer gilt, keine Lösungstafel danach", async ({
    page,
  }) => {
    await starteDirekt(page);
    await loese(page);
    await oeffneKammerauswahl(page);
    // Jetzt ist die gelöste Kammer 1 gespeichert, Kammer 2 also wählbar.
    await expect(page.locator(kammerknopf(1))).toBeEnabled();
    await page.locator(kammerknopf(1)).click();
    expect(await kammername(page)).toBe(ZWEITE.name);
    // Die Inszenierung der vorigen Kammer meldet sich nicht nachträglich.
    // Gewartet wird, bis ihre Dauer (3 s Spielzeit) sicher verstrichen ist:
    // mindestens 3 s und mindestens 35 Bilder, weil ein Bild höchstens 0,1 s
    // Spielzeit vorrückt (Lernlog L006).
    await page.evaluate(async () => {
      const beginn = performance.now();
      let n = 0;
      while (n < 35 || performance.now() - beginn < 3000) {
        await new Promise((r) => requestAnimationFrame(r));
        n++;
      }
    });
    await expect(page.locator("#tafel")).toBeHidden();
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(false);
    expect(await gespeichert(page)).toEqual({
      geloest: [ERSTE.kennung],
      aktuell: ZWEITE.kennung,
    });
  });

  test("F04-S02/AK1: ein Spielstand aus Phase 6 bleibt gültig, die neuen Kammern sind wählbar (Befund M4, Phase 7)", async ({
    page,
  }) => {
    // So sah ein gespeicherter Stand vor der Umstellung auf drei Kapitel aus:
    // gelöst die damals ersten beiden Kammern, zuletzt in der Torkammer.
    await mitFortschritt(page, { geloest: ["vier-paare", "stroemung"], aktuell: "tor" });
    expect(await kammername(page)).toBe("Kammer des Tors");
    await oeffneKammerauswahl(page);
    const nr = (kennung: string) => FOLGE.findIndex((k) => k.kennung === kennung);
    await expect(page.locator(kammerknopf(nr("tor")))).toContainText("hier");
    await expect(page.locator(kammerknopf(nr("vier-paare")))).toContainText("gelöst");
    await expect(page.locator(kammerknopf(nr("stroemung")))).toContainText("gelöst");
    // Die erste noch offene Kammer der neuen Folge ist wählbar.
    await expect(page.locator(kammerknopf(nr("spalten")))).toBeEnabled();
  });

  test("F04-S02/AK3: Zurücksetzen fragt nach und beginnt dann von vorn", async ({
    page,
  }) => {
    await mitFortschritt(page, { geloest: [ERSTE.kennung], aktuell: ZWEITE.kennung });
    await oeffneKammerauswahl(page);
    await page.locator(knopf("zuruecksetzen")).click();
    // Erster Klick fragt nur nach.
    await expect(page.locator(knopf("zuruecksetzen"))).toContainText("Wirklich");
    expect(await gespeichert(page)).toEqual({
      geloest: [ERSTE.kennung],
      aktuell: ZWEITE.kennung,
    });
    await page.locator(knopf("zuruecksetzen")).click();
    expect(await gespeichert(page)).toEqual({ geloest: [], aktuell: ERSTE.kennung });
    expect(await kammername(page)).toBe(ERSTE.name);
    await expect(page.locator(kammerknopf(1))).toBeDisabled();
    await expect(page.locator(knopf("zuruecksetzen"))).not.toContainText("Wirklich");
  });
});
