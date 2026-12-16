import { expect, test, type Page } from "./testbasis";
import { bilder, starteDirekt, WARTEZEIT } from "./hilfen";

// Kammer mit einer Wand bei z = 0, deren Türöffnung ein Tor verschließt.
// Der Schalter liegt vor der Wand, die Muscheln dahinter.
async function ladeTorkammer(page: Page) {
  await page.evaluate(() => {
    const q = (a: number, b: number, c: number, d: number, e: number, f: number) => ({
      min: { x: a, y: b, z: c },
      max: { x: d, y: e, z: f },
    });
    const s = window.oxydmare;
    s.ladeKammer({
      name: "Torprobe",
      raum: q(-6, 0, -10, 6, 6, 10),
      start: { x: 0, y: 1, z: 6 },
      hindernisse: [
        q(-6, 0, -0.3, -1, 6, 0.3),
        q(1, 0, -0.3, 6, 6, 0.3),
        q(-1, 3, -0.3, 1, 6, 0.3),
      ],
      muscheln: [
        { pos: { x: -3, y: 0.3, z: -6 }, normale: { x: 0, y: 1, z: 0 } },
        { pos: { x: 3, y: 0.3, z: -6 }, normale: { x: 0, y: 1, z: 0 } },
      ],
      tore: [{ bereich: q(-1, 0, -0.3, 1, 3, 0.3) }],
      schalter: [{ pos: { x: 3, y: 0.3, z: 5 }, normale: { x: 0, y: 1, z: 0 }, tor: 0 }],
    });
    s.pausiert = false;
  });
}

/** Legt die Perle knapp über den Schalter und lässt sie darauf sinken. */
const aufSchalter = (page: Page) =>
  page.evaluate(() => {
    const s = window.oxydmare;
    s.perle.pos = { x: 3, y: 1.4, z: 5 };
    s.stoesse({ x: 0, y: -2, z: 0 });
  });

/** Stößt die Perle von vorn auf das Tor zu. */
const aufsTor = (page: Page) =>
  page.evaluate(() => {
    const s = window.oxydmare;
    s.werte = { ...s.werte, widerstand: 0.1 };
    s.perle.pos = { x: 0, y: 1, z: 3 };
    s.stoesse({ x: 0, y: 0, z: -6 });
  });

const torzustand = (page: Page) =>
  page.evaluate(() => {
    const s = window.oxydmare;
    return {
      offen: s.toreOffen.size,
      tor: s.tore[0]!.istOffen,
      oeffnung: s.tore[0]!.oeffnung,
      gitter: s.tore[0]!.gitterSichtbar,
      gedrueckt: s.schalter[0]!.istGedrueckt,
      klang: s.klang.protokoll.filter((k) => k === "tor").length,
    };
  });

test.describe("Schalter und Tore (T061)", () => {
  test("F06-S02/AK1, AK2: Schalter öffnet das Tor sichtbar und hörbar, danach ist es passierbar", async ({
    page,
  }) => {
    const { fehler } = await starteDirekt(page);
    await ladeTorkammer(page);
    // Geschlossen hält das Tor die Perle auf.
    await aufsTor(page);
    await bilder(page, 60);
    expect(await page.evaluate(() => window.oxydmare.perle.pos.z)).toBeGreaterThan(0.7);
    expect((await torzustand(page)).gitter).toBe(true);

    await aufSchalter(page);
    await expect.poll(() => torzustand(page).then((z) => z.offen)).toBe(1);
    // Sichtbar: Die Gitterstäbe versinken (Befund N6, Phase 4).
    await expect
      .poll(() => torzustand(page).then((z) => z.gitter), { timeout: WARTEZEIT })
      .toBe(false);
    expect(await torzustand(page)).toMatchObject({
      tor: true,
      gedrueckt: true,
      klang: 1,
    });

    await aufsTor(page);
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.perle.pos.z), {
        timeout: WARTEZEIT,
      })
      .toBeLessThan(-1);
    expect(fehler).toEqual([]);
  });

  test("F06-S02/AK4: Tor bleibt offen bis zum Neubeginn, Kammerwechsel vervielfacht nichts", async ({
    page,
  }) => {
    await starteDirekt(page);
    await ladeTorkammer(page);
    await aufSchalter(page);
    await expect.poll(() => torzustand(page).then((z) => z.offen)).toBe(1);
    // Erneutes Berühren öffnet nichts doppelt.
    await aufSchalter(page);
    await bilder(page, 30);
    expect((await torzustand(page)).klang).toBe(1);

    await page.evaluate(() => window.oxydmare.neustart());
    expect(await torzustand(page)).toMatchObject({
      offen: 0,
      tor: false,
      oeffnung: 0,
      gitter: true,
      gedrueckt: false,
    });
    await aufsTor(page);
    await bilder(page, 60);
    expect(await page.evaluate(() => window.oxydmare.perle.pos.z)).toBeGreaterThan(0.7);

    await ladeTorkammer(page);
    await ladeTorkammer(page);
    const zahl = await page.evaluate(() => {
      let tore = 0;
      window.oxydmare.g.szene.traverse((o) => {
        if (o.userData.tor) tore++;
      });
      return tore;
    });
    expect(zahl).toBe(1);
  });

  test("Schalter wirkt in der Pause nicht, erst nach dem Weiterspielen", async ({
    page,
  }) => {
    await starteDirekt(page);
    await ladeTorkammer(page);
    await page.evaluate(() => (window.oxydmare.pausiert = true));
    await page.evaluate(() => {
      window.oxydmare.perle.pos = { x: 3, y: 1.2, z: 5 };
    });
    await bilder(page, 20);
    expect((await torzustand(page)).offen).toBe(0);
    await page.evaluate(() => (window.oxydmare.pausiert = false));
    await expect.poll(() => torzustand(page).then((z) => z.offen)).toBe(1);
  });
});
