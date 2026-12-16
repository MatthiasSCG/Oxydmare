import { expect, test, type Page } from "./testbasis";
import {
  fokus,
  gamepadAttrappe,
  gefangen,
  INSZENIERUNG_WARTEZEIT,
  loese,
  PAD,
  padAnschliessen,
  padDruecken,
  padSetzen,
  pausiert,
  pos,
  starteDirekt,
  starteMitGamepad,
  WARTEZEIT,
} from "./hilfen";

// Menüs und Tafeln mit dem Gamepad (F01-S09/AK4, T215). Für jeden
// Bedienzustand die Wege hinein und hinaus (Lernlog L016): Starttafel,
// Spiel, Pause mit allen Seiten, Lösungstafel, Abschlussbild, Hilfe,
// Werkstatt beim Bauen und in der Probe.

const knopf = (aktion: string) => `#menue button[data-aktion=${aktion}]`;
const druecken = (page: Page, t: number) => padDruecken(page, t);

/** Drückt die Richtung, bis das Element mit der Kennung den Fokus hat. */
async function waehle(page: Page, richtung: number, ziel: string) {
  for (let i = 0; i < 15 && (await fokus(page)) !== ziel; i++)
    await druecken(page, richtung);
  expect(await fokus(page)).toBe(ziel);
}

test.describe("Menüs und Tafeln mit dem Gamepad (F01-S09/AK4)", () => {
  test.beforeEach(async ({ page }) => {
    await gamepadAttrappe(page);
  });

  test("Pause: Auswahl bewegen, Einstellungen mit Regler und Schalter, B zurück, B weiter", async ({
    page,
  }) => {
    const { fehler } = await starteMitGamepad(page);
    await druecken(page, PAD.menue);
    await expect(page.locator("#menue")).toBeVisible();
    expect(await fokus(page)).toBe("weiter");
    // Fokus sichtbar umrandet, solange das Gamepad bedient.
    await druecken(page, PAD.runter);
    await expect(page.locator("body")).toHaveAttribute("data-gamepad-bedienung", "");
    // Sichtprüfung des Fokusrahmens (Definition of Done): Bild im Testergebnis.
    await page.locator("#menue").screenshot({ path: "test-results/gamepad-fokus.png" });
    expect(await fokus(page)).toBe("neu");
    await waehle(page, PAD.runter, "einstellungen");
    await druecken(page, PAD.a);
    await expect(page.locator(".menue-einstellungen")).toBeVisible();
    // Erster Regler: Lautstärke. Erst darauf, dann zweimal rechts.
    await druecken(page, PAD.runter);
    const name = await page.evaluate(
      () => (document.activeElement as HTMLInputElement).name,
    );
    expect(name).toBe("lautstaerke");
    const vorher = await page.evaluate(() => window.oxydmare.werte.lautstaerke);
    await druecken(page, PAD.links);
    await druecken(page, PAD.links);
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.werte.lautstaerke))
      .toBeCloseTo(vorher - 0.1, 5);
    // Gespeichert wie beim Ziehen mit der Maus.
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("oxydmare.einstellungen.v1") ?? "{}")
            .lautstaerke,
      ),
    ).toBeCloseTo(vorher - 0.1, 5);
    // Schalter „Klang aus“ mit A umschalten.
    for (let i = 0; i < 10; i++) {
      const n = await page.evaluate(
        () => (document.activeElement as HTMLInputElement).name,
      );
      if (n === "klangAus") break;
      await druecken(page, PAD.runter);
    }
    await druecken(page, PAD.a);
    expect(await page.evaluate(() => window.oxydmare.werte.klangAus)).toBe(true);
    await druecken(page, PAD.a);
    expect(await page.evaluate(() => window.oxydmare.werte.klangAus)).toBe(false);
    // B: zurück zur Hauptseite, B noch einmal: weiterspielen ohne Zeigerfang.
    await druecken(page, PAD.b);
    await expect(page.locator(".menue-einstellungen")).toBeHidden();
    expect(await fokus(page)).toBe("weiter");
    await druecken(page, PAD.b);
    await expect.poll(() => pausiert(page)).toBe(false);
    expect(await gefangen(page)).toBe(false);
    expect(fehler).toEqual([]);
  });

  test("F01-S09/AK11: Umkehrschalter im Pausenmenü, die Seite passt auf den Bildschirm (T253)", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await druecken(page, PAD.menue);
    await waehle(page, PAD.runter, "einstellungen");
    await druecken(page, PAD.a);
    await expect(page.locator(".menue-einstellungen")).toBeVisible();
    // Alle Bedienelemente der Seite liegen ganz im Bild (1280 × 720): Das
    // Menü ist mittig ohne Rollbalken, was oben übersteht, wäre unerreichbar.
    const aussen = await page.evaluate(() =>
      [
        ...document.querySelectorAll<HTMLElement>(
          "#menue .menue-seite:not([hidden]) :is(input, button)",
        ),
      ]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.top < 0 || r.bottom > innerHeight;
        })
        .map((e) => (e as HTMLInputElement).name || e.dataset.aktion),
    );
    expect(aussen).toEqual([]);
    await page.locator("#menue .menue-einstellungen").screenshot({
      path: "test-results/gamepad-einstellungen.png",
    });
    // Mit dem Gamepad erreichen und umschalten; gespeichert wie jede Einstellung.
    for (let i = 0; i < 15; i++) {
      const n = await page.evaluate(
        () => (document.activeElement as HTMLInputElement).name,
      );
      if (n === "gamepadBlickUmkehren") break;
      await druecken(page, PAD.runter);
    }
    await druecken(page, PAD.a);
    expect(await page.evaluate(() => window.oxydmare.werte.gamepadBlickUmkehren)).toBe(
      true,
    );
    expect(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("oxydmare.einstellungen.v1") ?? "{}")
            .gamepadBlickUmkehren,
      ),
    ).toBe(true);
  });

  test("Menü-Taste im Menü spielt weiter; Maus hebt die Fokus-Kennzeichnung auf", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await druecken(page, PAD.menue);
    await druecken(page, PAD.runter);
    await expect(page.locator("body")).toHaveAttribute("data-gamepad-bedienung", "");
    await page.mouse.move(5, 5);
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator("body")).not.toHaveAttribute("data-gamepad-bedienung", "");
    await druecken(page, PAD.menue);
    await expect.poll(() => pausiert(page)).toBe(false);
    await expect(page.locator("#menue")).toBeHidden();
  });

  test("Kammerauswahl: aktuelle Kammer mit A wählen, Spiel läuft mit dem Gamepad", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await druecken(page, PAD.menue);
    await waehle(page, PAD.runter, "kammerauswahl");
    await druecken(page, PAD.a);
    await expect(page.locator(".menue-kammern")).toBeVisible();
    expect(await fokus(page)).toBe("kammer");
    // Richtungen bleiben in der Auswahl; gesperrte Kammern sind nicht wählbar.
    await druecken(page, PAD.rechts);
    await druecken(page, PAD.runter);
    const gesperrt = await page.evaluate(
      () => (document.activeElement as HTMLButtonElement).disabled,
    );
    expect(gesperrt).toBe(false);
    await waehle(page, PAD.hoch, "kammer");
    await page.evaluate(() =>
      document.querySelector<HTMLButtonElement>("#menue button.aktuell")!.focus(),
    );
    await druecken(page, PAD.a);
    await expect.poll(() => pausiert(page)).toBe(false);
    expect(await gefangen(page)).toBe(false);
    await expect(page.locator("body")).toHaveAttribute("data-gamepad-spiel", "");
  });

  test("Lösungstafel: A führt in die nächste Kammer", async ({ page }) => {
    await starteDirekt(page);
    await padAnschliessen(page);
    const erste = await page.evaluate(() => window.oxydmare.kammer.name);
    await loese(page);
    await expect(page.locator("#tafel")).toBeVisible({ timeout: INSZENIERUNG_WARTEZEIT });
    await druecken(page, PAD.a);
    await expect.poll(() => pausiert(page)).toBe(false);
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).not.toBe(erste);
    expect(await gefangen(page)).toBe(false);
  });

  test("Abschlussbild: Richtungen wechseln die Knöpfe, A wählt die Kammerauswahl", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await page.evaluate(() => window.oxydmareSteuerung.spielende());
    await expect(page.locator("#abschluss")).toBeVisible();
    expect(await fokus(page)).toBe("abschluss-kammern");
    // Menü-Taste und B bleiben im Abschlussbild ohne Wirkung.
    await druecken(page, PAD.menue);
    await druecken(page, PAD.b);
    await expect(page.locator("#abschluss")).toBeVisible();
    await druecken(page, PAD.rechts);
    expect(await fokus(page)).toBe("abschluss-vorn");
    await druecken(page, PAD.links);
    expect(await fokus(page)).toBe("abschluss-kammern");
    await druecken(page, PAD.a);
    await expect(page.locator(".menue-kammern")).toBeVisible();
    await expect(page.locator("#abschluss")).toBeHidden();
  });

  test("Eigene Kammern: Seite mit A öffnen, Knöpfe erreichen, B zurück", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await druecken(page, PAD.menue);
    await waehle(page, PAD.runter, "eigene");
    await druecken(page, PAD.a);
    await expect(page.locator(".menue-eigene")).toBeVisible();
    expect(await fokus(page)).toBe("eigene-neu");
    await druecken(page, PAD.rechts);
    // Seit T237 steht „Vorlage aus dem Spiel“ zwischen „Neue Kammer“ und „Datei laden“.
    expect(await fokus(page)).toBe("eigene-vorlage");
    await druecken(page, PAD.rechts);
    expect(await fokus(page)).toBe("eigene-laden");
    await druecken(page, PAD.b);
    await expect(page.locator(".menue-eigene")).toBeHidden();
    expect(await fokus(page)).toBe("weiter");
  });

  test("Ansicht-Taste schaltet die Hilfe im Spiel und in der Pause", async ({ page }) => {
    await starteMitGamepad(page);
    await druecken(page, PAD.ansicht);
    await expect(page.locator("#hilfe")).toBeVisible();
    expect(await pausiert(page)).toBe(false);
    await druecken(page, PAD.ansicht);
    await expect(page.locator("#hilfe")).toBeHidden();
    await druecken(page, PAD.menue);
    await druecken(page, PAD.ansicht);
    await expect(page.locator("#hilfe")).toBeVisible();
  });

  test("Werkstatt: beim Bauen ohne Wirkung, in der Probe Spiel mit Rückweg über das Menü", async ({
    page,
  }) => {
    await starteDirekt(page);
    await padAnschliessen(page);
    await page.keyboard.press("Escape");
    await page.locator(knopf("eigene")).click();
    await page.locator(knopf("eigene-neu")).click();
    await expect(page.locator("#werkstatt")).toBeVisible();
    // Beim Bauen: A, Menü-Taste und Stick bewirken nichts.
    for (const t of [PAD.a, PAD.menue, PAD.b, PAD.ansicht]) await druecken(page, t);
    await expect(page.locator("#werkstatt")).toBeVisible();
    await expect(page.locator("#menue")).toBeHidden();
    await expect(page.locator("#hilfe")).toBeHidden();
    expect(await pausiert(page)).toBe(true);
    // Probe mit P, Stick bewegt die Perle.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("KeyP");
    await expect(page.locator("#werkstatt")).toBeHidden();
    const a = await pos(page);
    await padSetzen(page, { achsen: [0, -1, 0, 0] });
    await expect
      .poll(async () => a.z - (await pos(page)).z, { timeout: WARTEZEIT })
      .toBeGreaterThan(0.3);
    await padSetzen(page, {});
    // Menü-Taste: Pause mit Rückweg; A auf „Zurück in die Werkstatt“.
    await druecken(page, PAD.menue);
    await expect(page.locator(knopf("werkstatt-zurueck"))).toBeVisible();
    await druecken(page, PAD.runter);
    expect(await fokus(page)).toBe("werkstatt-zurueck");
    await druecken(page, PAD.a);
    await expect(page.locator("#werkstatt")).toBeVisible();
    await expect(page.locator("#menue")).toBeHidden();
    await expect(page.locator("body")).not.toHaveAttribute("data-gamepad-spiel", "");
  });
});
