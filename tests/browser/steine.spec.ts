import { expect, test, type Page } from "./testbasis";
import { bilder, starteDirekt, WARTEZEIT } from "./hilfen";

// Leuchtsteine und Sockel im Spiel (F06-S10/AK1 bis AK3, T136). Stein 0 bei
// (4, 1.5, 4), Stein 1 bei (4, 1.5, 1); Sockel 0 bei (−4, 0.4, 4) öffnet
// Tor 0, Sockel 1 bei (−4, 0.4, 0) strahlt mit Stein nach +x.

async function ladeSteinkammer(page: Page) {
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.ladeKammer(
      window.oxydmareLeseKammer(
        {
          name: "Steinprobe",
          raum: [-8, 0, -8, 8, 6, 8],
          start: [0, 2, 6],
          hindernisse: [
            [-8, 0, -2.5, -1, 6, -1.5],
            [1, 0, -2.5, 8, 6, -1.5],
            [-1, 3, -2.5, 1, 6, -1.5],
          ],
          tore: [{ bereich: [-1, 0, -2.5, 1, 3, -1.5] }],
          steine: [
            [4, 1.5, 4],
            [4, 1.5, 1],
          ],
          sockel: [
            { mitte: [-4, 0.4, 4], tor: 0 },
            { mitte: [-4, 0.4, 0], richtung: [1, 0, 0] },
          ],
          muscheln: [{ auf: [-5, 0, -6] }, { auf: [5, 0, -6] }],
        },
        "kammern/9-11-steinprobe.json",
      ),
    );
    s.pausiert = false;
  });
}

/** Perle an einen Ort setzen und dort ruhen lassen. */
const perleNach = (page: Page, x: number, y: number, z: number) =>
  page.evaluate(
    ([x, y, z]) => {
      const s = window.oxydmare;
      s.perle.pos = { x, y, z };
      s.stoesse({ x: 0, y: 0, z: 0 });
    },
    [x, y, z],
  );

/** Perle von oben auf Sockel j sinken lassen. */
const aufSockel = (page: Page, j: number) =>
  page.evaluate((j) => {
    const s = window.oxydmare;
    const p = s.kammer.sockel![j]!.pos;
    s.perle.pos = { x: p.x, y: p.y + 1.3, z: p.z };
    s.stoesse({ x: 0, y: -2, z: 0 });
  }, j);

test("F06-S10/AK1, AK2: Stein aufnehmen, in den Sockel setzen, das Tor öffnet sich", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await ladeSteinkammer(page);
  await page.evaluate(() => (window.oxydmare.klang.protokoll.length = 0));
  await perleNach(page, 4, 1.5, 4);
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.getragen), { timeout: WARTEZEIT })
    .toBe(0);
  expect(await page.evaluate(() => window.oxydmare.klang.protokoll)).toContain("stein");
  // Der Stein folgt der Perle sichtbar.
  await perleNach(page, 0, 2, 4);
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const o = window.oxydmare.steinbild!.orte[0]!;
          return Math.hypot(o.x, o.y - 2, o.z - 4);
        }),
      { timeout: WARTEZEIT },
    )
    .toBeLessThan(2);
  // Ein zweiter Stein wird nicht aufgenommen, solange einer getragen wird.
  await perleNach(page, 4, 1.5, 1);
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.getragen), { timeout: WARTEZEIT })
    .toBe(0);
  await aufSockel(page, 0);
  await expect
    .poll(() => page.evaluate(() => [...window.oxydmare.toreOffen]), {
      timeout: WARTEZEIT,
    })
    .toEqual([0]);
  expect(await page.evaluate(() => window.oxydmare.sockelStein)).toEqual([0, null]);
  // Sichtbar, nicht nur hörbar (F05-S05/AK4): Die Mulde des Sockels leuchtet.
  expect(await page.evaluate(() => window.oxydmare.steinbild!.sockelLeuchten)).toEqual([
    true,
    false,
  ]);
  expect(await page.evaluate(() => window.oxydmare.getragen)).toBeNull();
  expect(fehler).toEqual([]);
});

test("F06-S10/AK2, AK3: ein Lichtsockel strahlt mit Stein; Neubeginn legt alles zurück", async ({
  page,
}) => {
  await starteDirekt(page);
  await ladeSteinkammer(page);
  // Ohne Stein kein Strahl.
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.strahlwege[0]?.punkte.length ?? -1), {
      timeout: WARTEZEIT,
    })
    .toBe(0);
  await perleNach(page, 4, 1.5, 1);
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.getragen), { timeout: WARTEZEIT })
    .toBe(1);
  await aufSockel(page, 1);
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.strahlwege[0]?.punkte.length ?? 0), {
      timeout: WARTEZEIT,
    })
    .toBeGreaterThanOrEqual(2);
  // Neubeginn: Steine an ihren Ort, Sockel leer, kein Strahl.
  await page.evaluate(() => window.oxydmare.neustart());
  expect(await page.evaluate(() => window.oxydmare.sockelStein)).toEqual([null, null]);
  expect(await page.evaluate(() => window.oxydmare.getragen)).toBeNull();
  // Sichtbar, nicht nur intern: Der Stein ist wieder an seinem Ort gezeichnet (Befund N9).
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.steinbild!.orte[1]), {
      timeout: WARTEZEIT,
    })
    .toEqual({ x: 4, y: 1.5, z: 1 });
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.strahlwege[0]?.punkte.length ?? -1), {
      timeout: WARTEZEIT,
    })
    .toBe(0);
});

test("Pause und Kammerwechsel mit getragenem Stein; der Stein hat keinen Körper (Befunde M2, N9, Phase 9)", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await ladeSteinkammer(page);
  await perleNach(page, 4, 1.5, 4);
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.getragen), { timeout: WARTEZEIT })
    .toBe(0);
  // F06-S10/AK1, ohne eigene Kollision: Die Perle ruht genau am Ort des
  // anderen, freien Steins und wird nicht weggedrückt (getragen wird schon einer).
  await perleNach(page, 4, 1.5, 1);
  await bilder(page, 20);
  const p = await page.evaluate(() => ({ ...window.oxydmare.perle.pos }));
  expect(Math.hypot(p.x - 4, p.y - 1.5, p.z - 1)).toBeLessThan(0.05);
  // Pause auf dem Sockel: Nichts wird eingesetzt; erst nach der Pause.
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.pausiert = true;
    const q = s.kammer.sockel![0]!.pos;
    s.perle.pos = { x: q.x, y: q.y + 1, z: q.z };
  });
  await bilder(page, 10);
  expect(await page.evaluate(() => window.oxydmare.sockelStein)).toEqual([null, null]);
  await page.evaluate(() => (window.oxydmare.pausiert = false));
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.sockelStein[0]), {
      timeout: WARTEZEIT,
    })
    .toBe(0);
  // Kammerwechsel mit getragenem Stein: Stein 1 aufnehmen, Kammer neu laden.
  await perleNach(page, 4, 1.5, 1);
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.getragen), { timeout: WARTEZEIT })
    .toBe(1);
  await ladeSteinkammer(page);
  expect(await page.evaluate(() => window.oxydmare.getragen)).toBeNull();
  expect(await page.evaluate(() => window.oxydmare.sockelStein)).toEqual([null, null]);
  // Sichtbar: Beide Steine liegen wieder an ihrem Anfangsort.
  await bilder(page, 3);
  const orte = await page.evaluate(() => window.oxydmare.steinbild!.orte);
  expect(orte.map((o) => [o.x, o.y, o.z])).toEqual([
    [4, 1.5, 4],
    [4, 1.5, 1],
  ]);
  expect(fehler).toEqual([]);
});
