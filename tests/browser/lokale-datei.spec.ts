import { expect, test, testMitEchtemZeigerfang } from "./testbasis";
import { oeffneSpiel } from "./hilfen";

// Risiko R4: Browserfunktionen in einer per Doppelklick geöffneten Datei.
// Geprüft wird, was das Spiel braucht: Zeigerfang (F01-S02/AK2),
// Zwischenablage (F01-S07/AK3) und lokale Speicherung (F01-S07/AK4).

test.describe("Browserfunktionen in lokal geöffneter Datei (R4)", () => {
  test("file:// gilt als sicherer Kontext", async ({ page }) => {
    await oeffneSpiel(page);
    expect(page.url()).toMatch(/^file:\/\//);
    expect(await page.evaluate(() => window.isSecureContext)).toBe(true);
  });

  // Echter Zeigerfang des Browsers, nicht die Attrappe (Befund M2, Phase 7);
  // nur im Container (T111).
  testMitEchtemZeigerfang(
    "Zeigerfang nach Klick möglich (echter Browserfang)",
    async ({ page }) => {
      await oeffneSpiel(page);
      await page.evaluate(() => {
        const w = window as unknown as { zeigerfang: string };
        w.zeigerfang = "offen";
        document.addEventListener("pointerlockchange", () => {
          w.zeigerfang = document.pointerLockElement ? "gefangen" : "frei";
        });
        document.addEventListener("pointerlockerror", () => (w.zeigerfang = "fehler"));
        // Auf das Dokument hören: Über der Leinwand liegt die Starttafel.
        document.addEventListener("click", () => {
          const ziel = document.getElementById("leinwand")!;
          Promise.resolve(ziel.requestPointerLock()).catch(
            (f: unknown) => (w.zeigerfang = "abgelehnt: " + String(f)),
          );
        });
      });
      await page.mouse.click(640, 360);
      await expect
        .poll(() =>
          page.evaluate(() => (window as unknown as { zeigerfang: string }).zeigerfang),
        )
        .toBe("gefangen");
      // Bewegungsdaten kommen auch bei gefangenem Zeiger an.
      const bewegung = page.evaluate(
        () =>
          new Promise<number>((ok) =>
            document.addEventListener("mousemove", (e) => ok(e.movementX), {
              once: true,
            }),
          ),
      );
      await page.mouse.move(700, 360);
      expect(typeof (await bewegung)).toBe("number");
    },
  );

  test("lokale Speicherung übersteht ein Neuladen", async ({ page }) => {
    await oeffneSpiel(page);
    await page.evaluate(() => localStorage.setItem("oxydmare.r4", "42"));
    await page.reload();
    expect(await page.evaluate(() => localStorage.getItem("oxydmare.r4"))).toBe("42");
    await page.evaluate(() => localStorage.removeItem("oxydmare.r4"));
  });

  test("Text lässt sich nach Klick in die Zwischenablage kopieren", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await oeffneSpiel(page);
    await page.evaluate(() => {
      const w = window as unknown as { kopiert: string };
      w.kopiert = "offen";
      document.addEventListener("click", () => {
        navigator.clipboard
          .writeText("Oxydmare R4")
          .then(() => (w.kopiert = "ok"))
          .catch((f: unknown) => (w.kopiert = "fehler: " + String(f)));
      });
    });
    await page.mouse.click(640, 360);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { kopiert: string }).kopiert))
      .toBe("ok");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Oxydmare R4");
  });
});
