import { expect, test, type Page } from "./testbasis";
import {
  bilder,
  FOLGE,
  INSZENIERUNG_WARTEZEIT,
  loese,
  oeffneSpiel,
  starteDirekt,
} from "./hilfen";

// Spielende (F04-S05, T139): Nach der letzten Kammer folgt ein eigenes
// Abschlussbild statt der Lösungstafel, mit Kammerwahl und Neubeginn; der
// Fortschritt bleibt erhalten. Die letzte Kammer (Lichtgrund, sechs Paare)
// braucht unter Last deutlich länger als die Standardgrenze (T144).

const SCHLUESSEL = "oxydmare.fortschritt.v1";
const LETZTE = FOLGE[FOLGE.length - 1]!;
const knopf = (aktion: string) => `#abschluss button[data-aktion=${aktion}]`;
const fokus = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.aktion);

/** Alle Kammern außer der letzten gelöst, weiter geht es mit der letzten; dann lösen. */
async function loeseLetzteKammer(page: Page, ruhig = false) {
  await oeffneSpiel(page);
  await page.evaluate(([s, f]) => localStorage.setItem(s, f), [
    SCHLUESSEL,
    JSON.stringify({
      geloest: FOLGE.slice(0, -1).map((k) => k.kennung),
      aktuell: LETZTE.kennung,
    }),
  ] as const);
  await page.reload();
  const ergebnis = await starteDirekt(page);
  if (ruhig)
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, ruhigeKamera: true };
    });
  expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe(LETZTE.name);
  await loese(page);
  await expect(page.locator("#abschluss")).toBeVisible({
    timeout: INSZENIERUNG_WARTEZEIT,
  });
  return ergebnis;
}

test.describe("Spielende (F04-S05)", () => {
  test.setTimeout(90_000);

  test("AK1 bis AK3: Abschlussbild statt Tafel, Von vorn mit der Tastatur, Fortschritt bleibt", async ({
    page,
  }) => {
    const { fehler } = await loeseLetzteKammer(page);
    // AK1: eigenes Abschlussbild, nicht die Lösungstafel.
    await expect(page.locator("#tafel")).toBeHidden();
    await expect(page.locator("#abschluss h1")).toHaveText("Die Tiefe atmet");
    await expect(page.locator("#abschluss .abschluss-text")).toContainText(
      `Alle ${FOLGE.length} Kammern in 5 Kapiteln`,
    );
    // Die Kamera umkreist die Perle langsam.
    const gierVorher = await page.evaluate(() => window.oxydmare.gier);
    await bilder(page, 30);
    expect(await page.evaluate(() => window.oxydmare.gier)).not.toBeCloseTo(
      gierVorher,
      3,
    );
    // AK3: Fokus auf dem ersten Knopf; Eingabetaste ohne Fokus spielt nicht weiter.
    expect(await fokus(page)).toBe("abschluss-kammern");
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.keyboard.press("Enter");
    await bilder(page, 5);
    await expect(page.locator("#abschluss")).toBeVisible();
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(true);
    // Mit Tab zum zweiten Knopf, Eingabetaste: Kammer 1.
    await page.locator(knopf("abschluss-kammern")).focus();
    await page.keyboard.press("Tab");
    expect(await fokus(page)).toBe("abschluss-vorn");
    await page.keyboard.press("Enter");
    await expect(page.locator("#abschluss")).toBeHidden();
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe(FOLGE[0]!.name);
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(false);
    // AK2: Der Fortschritt bleibt vollständig erhalten.
    const gespeichert = (await page.evaluate(
      (s) => JSON.parse(localStorage.getItem(s) ?? "null"),
      SCHLUESSEL,
    )) as { geloest: string[] };
    expect([...gespeichert.geloest].sort()).toEqual(FOLGE.map((k) => k.kennung).sort());
    expect(fehler).toEqual([]);
  });

  test("AK2: Kammer wählen öffnet die Auswahl, die gewählte Kammer gilt", async ({
    page,
  }) => {
    const { fehler } = await loeseLetzteKammer(page);
    await page.keyboard.press("Enter");
    await expect(page.locator("#abschluss")).toBeHidden();
    await expect(page.locator(".menue-kammern")).toBeVisible();
    // Jede Kammer ist wählbar, auch eine aus der Mitte der Folge.
    const nr = 12;
    await page.locator(`#menue button[data-aktion=kammer][data-nr="${nr}"]`).click();
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe(FOLGE[nr]!.name);
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(false);
    expect(fehler).toEqual([]);
  });

  test("AK3: bei ruhiger Kamera steht die Kamera still und nichts schimmert", async ({
    page,
  }) => {
    const { fehler } = await loeseLetzteKammer(page, true);
    await expect(page.locator("#abschluss")).toHaveAttribute("data-ruhig", "");
    const gierVorher = await page.evaluate(() => window.oxydmare.gier);
    await bilder(page, 30);
    expect(await page.evaluate(() => window.oxydmare.gier)).toBeCloseTo(gierVorher, 6);
    const animation = await page.evaluate(
      () => getComputedStyle(document.querySelector("#abschluss h1")!).animationName,
    );
    expect(animation).toBe("none");
    expect(fehler).toEqual([]);
  });

  test("Befund M1 (Phase 9): aus dem Menü weiterspielen führt zurück ins Abschlussbild", async ({
    page,
  }) => {
    const { fehler } = await loeseLetzteKammer(page);
    // Kammer wählen, dann ohne Wahl zurück und „Weiterspielen“.
    await page.keyboard.press("Enter");
    await expect(page.locator(".menue-kammern")).toBeVisible();
    await page.locator("#menue button[data-aktion=kammern-zurueck]").click();
    await page.locator("#menue button[data-aktion=weiter]").click();
    await expect(page.locator("#menue")).toBeHidden();
    await expect(page.locator("#abschluss")).toBeVisible();
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(true);
    // Ebenso „Kammer neu beginnen“ in der gelösten letzten Kammer.
    await page.keyboard.press("Enter");
    await page.locator("#menue button[data-aktion=kammern-zurueck]").click();
    await page.locator("#menue button[data-aktion=neu]").click();
    await expect(page.locator("#abschluss")).toBeVisible();
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe(LETZTE.name);
    // Eine gewählte Kammer hebt das Spielende auf: Danach geht es normal weiter.
    await page.locator(knopf("abschluss-vorn")).click();
    await expect(page.locator("#abschluss")).toBeHidden();
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe(FOLGE[0]!.name);
    expect(fehler).toEqual([]);
  });
});
