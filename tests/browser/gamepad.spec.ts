import { expect, test, type Page } from "./testbasis";
import {
  anhalten,
  bilder,
  gamepadAttrappe,
  gefangen,
  haltenBis,
  oeffneSpiel,
  PAD,
  padDruecken,
  padSetzen,
  pausiert,
  pos,
  starteMitGamepad,
  WARTEZEIT,
  type Achse,
  type PadStand,
} from "./hilfen";

// Steuern mit Gamepad (F01-S09, T214). Das Gamepad ist eine Attrappe für
// navigator.getGamepads; ein echtes Gerät gibt es im Container nicht.

/** Versatz zur Grundneigung der Kamera in Grad (T253). */
const versatz = (page: Page) => page.evaluate(() => window.oxydmare.neigungVersatz);

/** Höhe der Kamera über der Perle: die sichtbare Wirkung von Heben und Senken. */
const kameraHoehe = (page: Page) =>
  page.evaluate(() => window.oxydmare.g.kamera.position.y - window.oxydmare.perle.pos.y);

/** Hält einen Stand der Attrappe, bis sich die Perle in der Richtung bewegt hat. */
const padHalten = (page: Page, s: PadStand, achse: Achse, richtung: 1 | -1) =>
  haltenBis(
    page,
    () => padSetzen(page, s),
    () => padSetzen(page, {}),
    achse,
    richtung,
  );

test.describe("Gamepad-Schnittstelle in der lokalen Datei (Risiko R4)", () => {
  test("die lokal geöffnete Datei ist ein sicherer Kontext und bietet getGamepads", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    const r = await page.evaluate(() => {
      let liste: string;
      try {
        liste = Array.isArray(navigator.getGamepads())
          ? "Liste"
          : typeof navigator.getGamepads();
      } catch (e) {
        liste = String(e);
      }
      return {
        sicher: window.isSecureContext,
        vorhanden: typeof navigator.getGamepads,
        liste,
        protokoll: location.protocol,
      };
    });
    expect(r).toEqual({
      sicher: true,
      vorhanden: "function",
      liste: "Liste",
      protokoll: "file:",
    });
  });
});

test.describe("Steuern mit Gamepad (F01-S09)", () => {
  test.beforeEach(async ({ page }) => {
    await gamepadAttrappe(page);
  });

  test("F01-S09/AK6: A auf der Starttafel startet ohne Zeigerfang, der Zeiger ist ausgeblendet", async ({
    page,
  }) => {
    const { fehler } = await starteMitGamepad(page);
    await expect(page.locator("#tafel")).toBeHidden();
    await expect(page.locator("body")).toHaveAttribute("data-gamepad-spiel", "");
    // Auch nach einigen Bildern keine Pause mit Hinweis des Browsers.
    await bilder(page, 10);
    expect(await pausiert(page)).toBe(false);
    expect(await gefangen(page)).toBe(false);
    await expect(page.locator("#menue")).toBeHidden();
    expect(fehler).toEqual([]);
  });

  test("F01-S09/AK1: linker Stick bewegt vor, zurück und seitlich zur Blickrichtung", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await padHalten(page, { achsen: [0, -1, 0, 0] }, "z", -1);
    await anhalten(page);
    await padHalten(page, { achsen: [0, 1, 0, 0] }, "z", 1);
    await anhalten(page);
    await padHalten(page, { achsen: [1, 0, 0, 0] }, "x", 1);
    await anhalten(page);
    // Blickrichtung um 90° nach links gedreht: „vor“ führt nach −x.
    await page.evaluate(() => (window.oxydmare.gier = Math.PI / 2));
    await padHalten(page, { achsen: [0, -1, 0, 0] }, "x", -1);
  });

  test("F01-S09/AK2: RT taucht auf, LT ab, der rechte Stick dreht die Blickrichtung", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await padHalten(page, { tasten: { [PAD.rt]: 1 } }, "y", 1);
    await anhalten(page);
    await padHalten(page, { tasten: { [PAD.lt]: 1 } }, "y", -1);
    const vorher = await page.evaluate(() => window.oxydmare.gier);
    await padSetzen(page, { achsen: [0, 0, 1, 0] });
    // Nach rechts drehen verkleinert den Gierwinkel, wie Taste E.
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.gier), { timeout: WARTEZEIT })
      .toBeLessThan(vorher - 0.3);
    await padSetzen(page, {});
  });

  test("F01-S09/AK2: rechter Stick vor hebt den Blick, zurück senkt ihn, losgelassen bleibt er (T253)", async ({
    page,
  }) => {
    const { fehler } = await starteMitGamepad(page);
    const h0 = await kameraHoehe(page);
    // Vor: Blick heben, die Kamera sinkt unter die Grundneigung.
    await padSetzen(page, { achsen: [0, 0, 0, -1] });
    await expect.poll(() => versatz(page), { timeout: WARTEZEIT }).toBeLessThan(-10);
    await expect
      .poll(() => kameraHoehe(page), { timeout: WARTEZEIT })
      .toBeLessThan(h0 - 0.5);
    // Losgelassen: Die Neigung bleibt stehen.
    await padSetzen(page, {});
    await bilder(page, 2);
    const v = await versatz(page);
    await bilder(page, 20);
    expect(await versatz(page)).toBe(v);
    // Zurück: Blick senken, die Kamera steigt über die Grundneigung.
    await padSetzen(page, { achsen: [0, 0, 0, 1] });
    await expect.poll(() => versatz(page), { timeout: WARTEZEIT }).toBeGreaterThan(10);
    await expect
      .poll(() => kameraHoehe(page), { timeout: WARTEZEIT })
      .toBeGreaterThan(h0 + 0.5);
    // Lange gehalten bleibt die Neigung in ihrer Grenze (80°).
    await expect
      .poll(
        () =>
          page.evaluate(
            () => window.oxydmare.werte.kameraNeigung + window.oxydmare.neigungVersatz,
          ),
        {
          timeout: WARTEZEIT,
        },
      )
      .toBe(80);
    await padSetzen(page, {});
    expect(fehler).toEqual([]);
  });

  test("F01-S09/AK11: Umkehrschalter: Stick vor senkt den Blick (T253)", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, gamepadBlickUmkehren: true };
    });
    await padSetzen(page, { achsen: [0, 0, 0, -1] });
    await expect.poll(() => versatz(page), { timeout: WARTEZEIT }).toBeGreaterThan(10);
    await padSetzen(page, {});
  });

  test("Neigung: Neubeginn stellt die Grundneigung her, in der Pause wirkt der Stick nicht (T253)", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await padSetzen(page, { achsen: [0, 0, 0, -1] });
    await expect.poll(() => versatz(page), { timeout: WARTEZEIT }).toBeLessThan(-10);
    await padSetzen(page, {});
    // Pause mit der Menü-Taste: Der Stick verstellt nichts.
    await padDruecken(page, PAD.menue);
    await expect.poll(() => pausiert(page)).toBe(true);
    const v = await versatz(page);
    await padSetzen(page, { achsen: [0, 0, 0, 1] });
    await bilder(page, 20);
    expect(await versatz(page)).toBe(v);
    await padSetzen(page, {});
    // Weiterspielen mit B, dann Neubeginn mit N: Grundneigung.
    await padDruecken(page, PAD.b);
    await expect.poll(() => pausiert(page)).toBe(false);
    expect(await versatz(page)).toBe(v);
    await page.keyboard.press("KeyN");
    await expect.poll(() => versatz(page)).toBe(0);
  });

  test("F01-S09/AK3: leichte Drift in der Ruhestellung bewegt die Perle nicht", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await padSetzen(page, {
      achsen: [0.1, -0.1, 0.12, 0.05],
      tasten: { [PAD.rt]: 0.04 },
    });
    const a = await pos(page);
    const gier = await page.evaluate(() => window.oxydmare.gier);
    await bilder(page, 40);
    const b = await pos(page);
    expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(1e-6);
    expect(await page.evaluate(() => window.oxydmare.gier)).toBe(gier);
    expect(await versatz(page)).toBe(0);
  });

  test("F01-S09/AK5: Gamepad und Tastatur wirken zugleich", async ({ page }) => {
    await starteMitGamepad(page);
    // Stick nach rechts und Taste W: Die Perle bewegt sich schräg.
    const a = await pos(page);
    await padSetzen(page, { achsen: [1, 0, 0, 0] });
    await page.keyboard.down("KeyW");
    await expect
      .poll(
        async () => {
          const b = await pos(page);
          return Math.min(b.x - a.x, a.z - b.z);
        },
        { timeout: WARTEZEIT },
      )
      .toBeGreaterThan(0.3);
    await page.keyboard.up("KeyW");
    await padSetzen(page, {});
  });

  test("Menü-Taste pausiert, der Zeiger erscheint wieder; Weiterspielen mit der Maus fängt ihn", async ({
    page,
  }) => {
    await starteMitGamepad(page);
    await padDruecken(page, PAD.menue);
    await expect.poll(() => pausiert(page)).toBe(true);
    await expect(page.locator("#menue")).toBeVisible();
    await expect(page.locator("body")).not.toHaveAttribute("data-gamepad-spiel", "");
    await page.locator("#menue button[data-aktion=weiter]").click();
    await expect.poll(() => gefangen(page)).toBe(true);
    await expect(page.locator("body")).not.toHaveAttribute("data-gamepad-spiel", "");
  });

  test("Fokusverlust pausiert auch beim Spiel mit dem Gamepad", async ({ page }) => {
    await starteMitGamepad(page);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect.poll(() => pausiert(page)).toBe(true);
    await expect(page.locator("#menue")).toBeVisible();
  });

  test("ohne Gamepad mit Standardbelegung bleibt die Perle in Ruhe", async ({ page }) => {
    await oeffneSpiel(page);
    await page.keyboard.press("Enter");
    await anhalten(page);
    await padSetzen(page, { achsen: [0, -1, 0, 0], mapping: "" });
    const a = await pos(page);
    await bilder(page, 30);
    const b = await pos(page);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(1e-6);
    expect(await page.evaluate(() => window.oxydmareGamepad.fremd)).toBe(true);
  });
});
