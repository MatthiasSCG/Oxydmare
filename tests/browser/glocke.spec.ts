import { expect, test, type Page } from "./testbasis";
import { bilder, starteDirekt, WARTEZEIT } from "./hilfen";

// Glasglocke im Spiel (F06-S07/AK1 bis AK3, T121). Muschel 0 liegt bei
// (0, 0, 0) unter einer Glocke, Muschel 1 frei bei (4, 0, −4).

async function ladeGlockenkammer(page: Page) {
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.ladeKammer(
      window.oxydmareLeseKammer(
        {
          name: "Glockenprobe",
          raum: [-8, 0, -8, 8, 6, 8],
          start: [0, 2, 6],
          hindernisse: [],
          muscheln: [{ auf: [0, 0, 0], glocke: true }, { auf: [4, 0, -4] }],
        },
        "kammern/9-04-glockenprobe.json",
      ),
    );
    s.pausiert = false;
  });
}

/** Perle in Höhe der Muschel im Abstand `abstand` vor die Glocke, Tempo auf sie zu. */
const aufGlockeZu = (page: Page, abstand: number, tempo: number) =>
  page.evaluate(
    ([abstand, tempo]) => {
      const s = window.oxydmare;
      s.perle.pos = { x: 0, y: 0.3, z: abstand };
      s.stoesse({ x: 0, y: 0, z: -tempo });
    },
    [abstand, tempo],
  );

const zustand = (page: Page) =>
  page.evaluate(() => window.oxydmare.glocken.zustand(0, window.oxydmare.physikzeit));

const muschel0 = (page: Page) =>
  page.evaluate(() => window.oxydmare.muschelspiel!.muscheln[0]!.zustand);

test("F06-S07/AK1, AK2: sanfte Berührung hebt die Glocke, danach ist die Muschel frei", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await ladeGlockenkammer(page);
  // Solange die Glocke zu ist, prallt die Perle am Glas ab; die Muschel bleibt zu.
  await aufGlockeZu(page, 1.9, 0.8);
  await expect.poll(() => zustand(page), { timeout: WARTEZEIT }).toBe("gehoben");
  expect(await muschel0(page)).toBe("zu");
  expect(await page.evaluate(() => window.oxydmare.klang.protokoll)).toContain("glocke");
  // Die Glocke steigt auf und verschwindet.
  await expect
    .poll(
      () => page.evaluate(() => window.oxydmare.glockenBilder.get(0)!.stand.sichtbar),
      {
        timeout: WARTEZEIT,
      },
    )
    .toBe(false);
  // Jetzt erreicht die Perle die Muschel.
  await aufGlockeZu(page, 1.5, 0.8);
  await expect.poll(() => muschel0(page), { timeout: WARTEZEIT }).toBe("offen");
  expect(fehler).toEqual([]);
});

test("F06-S07/AK3: zu schnell springt die Glocke, heilt nach einigen Sekunden und hebt sich dann", async ({
  page,
}) => {
  await starteDirekt(page);
  await ladeGlockenkammer(page);
  await aufGlockeZu(page, 3, 6);
  await expect.poll(() => zustand(page), { timeout: WARTEZEIT }).toBe("gesprungen");
  expect(await page.evaluate(() => window.oxydmare.klang.protokoll)).toContain("klirren");
  // Der Sprung ist sichtbar, die Muschel blieb unberührt.
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.glockenBilder.get(0)!.stand.risse), {
      timeout: WARTEZEIT,
    })
    .toBeGreaterThan(0.5);
  expect(await muschel0(page)).toBe("zu");
  // Sanft während des Sprungs: nichts geschieht.
  await aufGlockeZu(page, 1.75, 0.5);
  await bilder(page, 10);
  expect(await zustand(page)).toBe("gesprungen");
  // Heilung abwarten: Spielzeit vorspulen statt Sekunden zu warten (Lernlog L006).
  await page.evaluate(() => (window.oxydmare.physikzeit += 3));
  await expect.poll(() => zustand(page), { timeout: WARTEZEIT }).not.toBe("gesprungen");
  await aufGlockeZu(page, 1.9, 0.8);
  await expect.poll(() => zustand(page), { timeout: WARTEZEIT }).toBe("gehoben");
});

test("F06-S07/AK4: mit der Tastatur sanft angestoßen hebt sich die Glocke", async ({
  page,
}) => {
  await starteDirekt(page);
  await ladeGlockenkammer(page);
  test.setTimeout(90_000);
  // Sanfte Regler innerhalb ihrer Bereiche: wenig Schub, wenig Widerstand,
  // damit die Perle nach kurzem Antippen langsam bis an die Glocke gleitet.
  // Drei Bilder dauern 0,05 s (leicht) bis 0,375 s Spielzeit (Volllast); das
  // gibt 0,15 bis 1,1 E/s, und selbst langsam gleitet die Perle 1,5 Einheiten weit.
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.werte = { ...s.werte, beschleunigung: 3, widerstand: 0.1 };
    s.perle.pos = { x: 0, y: 0.6, z: 2.6 };
    s.stoesse({ x: 0, y: 0, z: 0 });
  });
  // Antippen: Die Taste bleibt drei Bilder gedrückt. Loslassen nach
  // einer bemerkten Bewegung wäre unter Last zu spät: Die Abfrage bemerkt sie
  // dann erst nach bis zu einer Sekunde, die Perle wäre zu schnell (Prüftor, T121).
  await page.keyboard.down("KeyW");
  await bilder(page, 3);
  await page.keyboard.up("KeyW");
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.perle.vel.z), { timeout: WARTEZEIT })
    .toBeLessThan(0);
  // Unter Volllast zeichnet der Software-Renderer nur wenige Bilder; das
  // Gleiten braucht dann länger als eine gewöhnliche Wirkung.
  await expect.poll(() => zustand(page), { timeout: 2 * WARTEZEIT }).toBe("gehoben");
});

test("F06-S07/AK2: Neubeginn senkt die Glocke wieder", async ({ page }) => {
  await starteDirekt(page);
  await ladeGlockenkammer(page);
  await aufGlockeZu(page, 1.9, 0.8);
  await expect.poll(() => zustand(page), { timeout: WARTEZEIT }).toBe("gehoben");
  await page.evaluate(() => window.oxydmare.neustart());
  expect(await zustand(page)).toBe("zu");
  await bilder(page, 3);
  const stand = await page.evaluate(() => window.oxydmare.glockenBilder.get(0)!.stand);
  expect(stand.sichtbar).toBe(true);
  expect(stand.hub).toBe(0);
  // Die Physik kennt die Glocke wieder als Körper vom Glockenradius.
  expect(await page.evaluate(() => window.oxydmare.welt.kugeln![0]!.radius)).toBeCloseTo(
    1.1,
  );
});
