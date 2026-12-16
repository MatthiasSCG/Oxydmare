import { expect, test } from "./testbasis";
import { oeffneSpiel, WARTEZEIT } from "./hilfen";

// Das Spielobjekt liegt unter window.oxydmare (Testzugang, auch in der Spielfassung).

test.describe("Testkammer im Browser (T018)", () => {
  test("F01-S06/AK1, AK4: Perle prallt an der Schwelle ab, mit Lichtpuls", async ({
    page,
  }) => {
    const { fehler } = await oeffneSpiel(page);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.pausiert = false;
      s.neustart();
      // Schwelle liegt bei z = -1,2 bis -1,8 und ist 1,6 hoch. Start knapp davor,
      // weil der Wasserwiderstand die Perle nach etwa 10 Einheiten abbremst.
      s.perle.pos.y = 0.8;
      s.perle.pos.z = 2;
      s.stoesse({ x: 0, y: 0, z: -12 });
    });
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.aufprallZaehler))
      .toBeGreaterThan(0);
    expect(await page.evaluate(() => window.oxydmare.anzahlPulse)).toBeGreaterThan(0);
    // Die Perle ist vor der Schwelle geblieben.
    expect(await page.evaluate(() => window.oxydmare.perle.pos.z)).toBeGreaterThan(-1.2);
    expect(fehler).toEqual([]);
  });
});

test.describe("Kamera im Browser (T020)", () => {
  test("F01-S05/AK2: Kamera bleibt in der Kammer, wenn die Perle an der Wand steht", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.pausiert = false;
      // Rückwand bei z = 16; die Kamera stünde ohne Ausweichen bei z ≈ 22.
      s.perle.pos = { x: 0, y: 2, z: 15 };
      s.gier = 0;
    });
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.g.kamera.position.z))
      .toBeGreaterThan(14);
    await page.waitForTimeout(500);
    const z = await page.evaluate(() => window.oxydmare.g.kamera.position.z);
    expect(z).toBeLessThanOrEqual(16 - 0.35 + 1e-6);
  });

  test("F01-S05/AK4: Taste E dreht die Blickrichtung, die Kamera schwenkt mit", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    await page.keyboard.press("Enter");
    const vorher = await page.evaluate(() => window.oxydmare.g.kamera.position.x);
    await page.keyboard.down("KeyE");
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.g.kamera.position.x), {
        timeout: WARTEZEIT,
      })
      .toBeLessThan(vorher - 1);
    await page.keyboard.up("KeyE");
  });
});
