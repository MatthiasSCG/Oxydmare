import { expect, test } from "./testbasis";
import { pos, starteDirekt, WARTEZEIT } from "./hilfen";

// Wirbel im Spiel (F06-S05, T103): sichtbar und wirksam.

test("F06-S05/AK1, AK2: Wirbel wird dargestellt und nimmt die Perle im Kreis mit", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.ladeKammer(
      window.oxydmareLeseKammer(
        {
          name: "Wirbelprobe",
          raum: [-10, 0, -10, 10, 8, 10],
          start: [-8, 3, 0],
          muscheln: [{ auf: [-8, 0, -6] }, { auf: [8, 0, -6] }],
          wirbel: [{ mitte: [0, 3, 0], achse: [0, 1, 0], radius: 4, staerke: 6 }],
        },
        "kammern/9-01-wirbelprobe.json",
      ),
    );
    s.pausiert = false;
    s.perle.pos = { x: 2, y: 3, z: 0 };
  });
  expect(await page.evaluate(() => window.oxydmare.wirbel.length)).toBe(1);
  // Gegen den Uhrzeigersinn von oben: von (2, 0) aus zuerst Richtung −z.
  await expect
    .poll(async () => (await pos(page)).z, { timeout: WARTEZEIT })
    .toBeLessThan(-0.5);
  expect((await pos(page)).y).toBeCloseTo(3, 6);
  expect(fehler).toEqual([]);
});
