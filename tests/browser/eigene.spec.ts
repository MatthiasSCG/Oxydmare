import { readFileSync } from "node:fs";
import { expect, test, type Page } from "./testbasis";
import {
  FOLGE,
  INSZENIERUNG_WARTEZEIT,
  loese,
  oeffneSpiel,
  starteDirekt,
} from "./hilfen";

// Eigene Kammern im Spiel (F07-S01, T200): Liste im Pausenmenü, eigener
// Ablauf neben der Kammerfolge, Umbenennen, Löschen, zweites Fenster.
// Die Werkstatt zum Bauen folgt in T202; hier liegen die Kammern direkt im
// Speicher, wie sie die Werkstatt ablegt.

const EIGENE = "oxydmare.eigene.v1";
const FORTSCHRITT = "oxydmare.fortschritt.v1";
const knopf = (aktion: string) => `#menue button[data-aktion=${aktion}]`;
const zeile = (id: string) => `#menue .eigene-zeile[data-id="${id}"]`;

const kammertext = (name: string) =>
  JSON.stringify(
    {
      name,
      raum: [-6, 0, -6, 6, 6, 6],
      start: [0, 2, 3],
      hindernisse: [],
      muscheln: [{ auf: [-3, 0, -3] }, { auf: [3, 0, -3] }],
    },
    null,
    2,
  );
const eintrag = (id: string, name: string, freigegeben: boolean) => ({
  id,
  name,
  text: kammertext(name),
  freigegeben,
  geloest: false,
  geaendert: "2026-11-26T15:00:00Z",
});
const BESTAND = {
  stand: 1,
  kammern: [
    eintrag("grotte", "Meine Grotte", true),
    eintrag("entwurf", "Entwurf", false),
  ],
};

const gespeichert = (page: Page, s: string) =>
  page.evaluate((s) => JSON.parse(localStorage.getItem(s) ?? "null") as unknown, s);

/** Legt eigene Kammern ab, lädt neu und öffnet das Menü auf „Eigene Kammern“. */
async function mitEigenen(page: Page, bestand: object = BESTAND) {
  await oeffneSpiel(page);
  await page.evaluate(([s, w]) => localStorage.setItem(s, w), [
    EIGENE,
    JSON.stringify(bestand),
  ] as const);
  // starteDirekt lädt die Seite selbst neu; ein zusätzliches Neuladen würde die
  // beim ersten Laden gezeigten Meldungen verschlucken.
  const { fehler } = await starteDirekt(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#menue")).toBeVisible();
  await page.locator(knopf("eigene")).click();
  await expect(page.locator(".menue-eigene")).toBeVisible();
  return fehler;
}

test.describe("Eigene Kammern (F07-S01, T200)", () => {
  test("AK1: Liste mit Namen; nur freigegebene sind spielbar, der Fokus liegt auf der ersten", async ({
    page,
  }) => {
    const fehler = await mitEigenen(page);
    await expect(page.locator(zeile("grotte"))).toContainText("Meine Grotte");
    await expect(
      page.locator(`${zeile("entwurf")} [data-aktion=eigene-spielen]`),
    ).toBeDisabled();
    await expect(page.locator(zeile("entwurf"))).toContainText("in Arbeit");
    await expect(
      page.locator(`${zeile("grotte")} [data-aktion=eigene-spielen]`),
    ).toBeFocused();
    expect(fehler).toEqual([]);
  });

  test("AK2, AK3: spielen, lösen, zurück zur Liste; Fortschritt des Spiels unberührt", async ({
    page,
  }) => {
    const fehler = await mitEigenen(page);
    await page.locator(`${zeile("grotte")} [data-aktion=eigene-spielen]`).click();
    await expect(page.locator("#menue")).toBeHidden();
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe("Meine Grotte");
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(false);
    await loese(page);
    await expect(page.locator("#tafel")).toBeVisible({ timeout: INSZENIERUNG_WARTEZEIT });
    // Gelöst gespeichert, Fortschritt des Spiels unverändert leer.
    await expect
      .poll(
        async () =>
          ((await gespeichert(page, EIGENE)) as typeof BESTAND).kammern[0]!.geloest,
      )
      .toBe(true);
    expect(await gespeichert(page, FORTSCHRITT)).toBeNull();
    // Weiter führt zur Liste, im Hintergrund liegt wieder die erste Kammer des Spiels.
    await page.locator("#tafel").click();
    await expect(page.locator(".menue-eigene")).toBeVisible();
    await expect(page.locator(zeile("grotte"))).toContainText("gelöst");
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe(FOLGE[0]!.name);
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(true);
    // Weiterspielen setzt das Spiel in seiner Kammer fort.
    await page.locator(knopf("eigene-zurueck")).click();
    await page.locator(knopf("weiter")).click();
    await expect(page.locator("#menue")).toBeHidden();
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe(FOLGE[0]!.name);
    expect(fehler).toEqual([]);
  });

  test("Pause und Neubeginn in einer eigenen Kammer bleiben in ihr", async ({ page }) => {
    await mitEigenen(page);
    await page.locator(`${zeile("grotte")} [data-aktion=eigene-spielen]`).click();
    await page.evaluate(() => document.exitPointerLock());
    await page.keyboard.press("Escape");
    await expect(page.locator("#menue")).toBeVisible();
    await page.locator(knopf("neu")).click();
    await expect(page.locator("#menue")).toBeHidden();
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe("Meine Grotte");
  });

  test("AK5: umbenennen mit der Tastatur; der Name im Kammertext folgt", async ({
    page,
  }) => {
    await mitEigenen(page);
    await page.locator(`${zeile("grotte")} [data-aktion=eigene-umbenennen]`).click();
    const feld = page.locator(`${zeile("grotte")} input`);
    await expect(feld).toBeFocused();
    await feld.fill("  Tiefe Grotte ");
    await page.keyboard.press("Enter");
    await expect(page.locator(zeile("grotte"))).toContainText("Tiefe Grotte");
    const b = (await gespeichert(page, EIGENE)) as typeof BESTAND;
    expect(b.kammern[0]!.name).toBe("Tiefe Grotte");
    expect((JSON.parse(b.kammern[0]!.text) as { name: string }).name).toBe(
      "Tiefe Grotte",
    );
    expect(b.stand).toBe(2);
    // Leerer Name wird abgewiesen, Escape bricht ab.
    await page.locator(`${zeile("grotte")} [data-aktion=eigene-umbenennen]`).click();
    await feld.fill("   ");
    await page.keyboard.press("Enter");
    await expect(page.locator(".eigene-meldung")).toContainText("1 bis 40 Zeichen");
    await page.keyboard.press("Escape");
    await expect(
      page.locator(`${zeile("grotte")} [data-aktion=eigene-umbenennen]`),
    ).toBeFocused();
    await expect(page.locator("#menue")).toBeVisible();
  });

  test("AK5: löschen fragt einmal nach", async ({ page }) => {
    await mitEigenen(page);
    const loeschen = page.locator(`${zeile("entwurf")} [data-aktion=eigene-loeschen]`);
    await loeschen.click();
    await expect(loeschen).toHaveText("Wirklich löschen?");
    expect(((await gespeichert(page, EIGENE)) as typeof BESTAND).kammern).toHaveLength(2);
    await loeschen.click();
    await expect(page.locator(zeile("entwurf"))).toHaveCount(0);
    expect(((await gespeichert(page, EIGENE)) as typeof BESTAND).kammern).toHaveLength(1);
    // Die Nachfrage verfällt beim Verlassen der Seite.
    const grotte = page.locator(`${zeile("grotte")} [data-aktion=eigene-loeschen]`);
    await grotte.click();
    await page.locator(knopf("eigene-zurueck")).click();
    await page.locator(knopf("eigene")).click();
    await expect(grotte).toHaveText("Löschen");
  });

  test("AK4: Änderung aus einem anderen Fenster lädt die Liste neu, ein veralteter Stand überschreibt nichts", async ({
    page,
  }) => {
    await mitEigenen(page);
    // Ein anderes Fenster löscht den Entwurf und meldet das wie der Browser.
    await page.evaluate(
      ([s, w]) => {
        localStorage.setItem(s, w);
        window.dispatchEvent(new StorageEvent("storage", { key: s }));
      },
      [EIGENE, JSON.stringify({ stand: 5, kammern: [BESTAND.kammern[0]] })] as const,
    );
    await expect(page.locator(".eigene-meldung")).toContainText("anderen Fenster");
    await expect(page.locator(zeile("entwurf"))).toHaveCount(0);
    // Ohne Meldung des Browsers: Speichern mit veraltetem Stand gibt einen Konflikt.
    await page.evaluate(([s, w]) => localStorage.setItem(s, w), [
      EIGENE,
      JSON.stringify({ stand: 9, kammern: BESTAND.kammern }),
    ] as const);
    await page.locator(`${zeile("grotte")} [data-aktion=eigene-loeschen]`).click();
    await page.locator(`${zeile("grotte")} [data-aktion=eigene-loeschen]`).click();
    await expect(page.locator(".eigene-meldung")).toContainText("anderen Fenster");
    expect(((await gespeichert(page, EIGENE)) as { stand: number }).stand).toBe(9);
    await expect(page.locator(zeile("entwurf"))).toHaveCount(1);
  });

  test("AK3: „Fortschritt zurücksetzen“ des Spiels lässt eigene Kammern unberührt", async ({
    page,
  }) => {
    await mitEigenen(page);
    await page.locator(knopf("eigene-zurueck")).click();
    await page.locator(knopf("kammerauswahl")).click();
    await page.locator(knopf("zuruecksetzen")).click();
    await page.locator(knopf("zuruecksetzen")).click();
    expect(await gespeichert(page, EIGENE)).toEqual(BESTAND);
  });

  test("AK4: beschädigter Eintrag wird gemeldet, die übrigen bleiben", async ({
    page,
  }) => {
    const fehler = await mitEigenen(page, {
      stand: 1,
      kammern: [BESTAND.kammern[0], { id: "KAPUTT", name: 1 }],
    });
    await expect(page.locator(".eigene-meldung")).toContainText("beiseitegelegt");
    await expect(page.locator(zeile("grotte"))).toHaveCount(1);
    expect(fehler).toEqual([]);
  });

  test("F07-S06/AK1, AK2: als Datei sichern und wieder laden", async ({ page }) => {
    const fehler = await mitEigenen(page);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator(`${zeile("grotte")} [data-aktion=eigene-sichern]`).click(),
    ]);
    expect(download.suggestedFilename()).toBe("meine-grotte.json");
    const pfad = await download.path();
    expect(readFileSync(pfad, "utf-8")).toBe(BESTAND.kammern[0]!.text);
    // Wieder laden: neue Kammer mit eindeutiger Kennung, in Arbeit.
    await page.locator("#menue input[data-aktion=eigene-datei]").setInputFiles(pfad);
    await expect(page.locator(zeile("meine-grotte"))).toContainText("in Arbeit");
    await expect(page.locator(".eigene-meldung")).toContainText("ist geladen");
    expect(((await gespeichert(page, EIGENE)) as typeof BESTAND).kammern).toHaveLength(3);
    expect(fehler).toEqual([]);
  });

  test("F07-S06/AK2, AK4: fremde Dateien werden geprüft, Namen nur als Text gezeigt", async ({
    page,
  }) => {
    const fehler = await mitEigenen(page);
    const feld = page.locator("#menue input[data-aktion=eigene-datei]");
    await feld.setInputFiles({
      name: "kaputt.json",
      mimeType: "application/json",
      buffer: Buffer.from("{ kein JSON"),
    });
    await expect(page.locator(".eigene-meldung")).toContainText("nicht geladen");
    await feld.setInputFiles({
      name: "riesig.json",
      mimeType: "application/json",
      buffer: Buffer.alloc(17 * 1024, 32),
    });
    await expect(page.locator(".eigene-meldung")).toContainText("zu groß");
    const boese = JSON.parse(kammertext("x")) as Record<string, unknown>;
    boese.name = '<img src=x onerror="window.boese=1">';
    await feld.setInputFiles({
      name: "boese.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(boese)),
    });
    await expect(page.locator(".eigene-meldung")).toContainText("ist geladen");
    await expect(page.locator("#menue img")).toHaveCount(0);
    await expect(page.locator("#menue .menue-eigenliste")).toContainText("<img src=x");
    expect(
      await page.evaluate(() => (window as unknown as { boese?: number }).boese),
    ).toBeUndefined();
    expect(((await gespeichert(page, EIGENE)) as typeof BESTAND).kammern).toHaveLength(3);
    expect(fehler).toEqual([]);
  });
});
