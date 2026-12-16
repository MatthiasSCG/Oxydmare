import { expect, test, type Page } from "./testbasis";
import { starteDirekt, WARTEZEIT } from "./hilfen";

// Lichtstrahl im Spiel (F06-S09/AK1 bis AK3, T134). Eine Leuchtqualle bei
// x = −6 strahlt nach +x auf eine Spiegelmuschel bei x = 4; aufgeklappt lenkt
// sie den Strahl nach +z in ein Lichtauge, das Tor 0 in der Wand bei z = −2 öffnet.

async function ladeLichtkammer(page: Page, offen: boolean, start: number[]) {
  await page.evaluate(
    ([offen, start]) => {
      const s = window.oxydmare;
      s.ladeKammer(
        window.oxydmareLeseKammer(
          {
            name: "Lichtprobe",
            raum: [-8, 0, -8, 8, 6, 8],
            start,
            hindernisse: [
              [-8, 0, -2.5, -1, 6, -1.5],
              [1, 0, -2.5, 8, 6, -1.5],
              [-1, 3, -2.5, 1, 6, -1.5],
            ],
            tore: [{ bereich: [-1, 0, -2.5, 1, 3, -1.5] }],
            licht: [{ quelle: [-6, 1.5, 0], richtung: [1, 0, 0] }],
            spiegel: [{ mitte: [4, 1.5, 0], normale: [-1, 0, 1], offen }],
            augen: [{ mitte: [4, 1.5, 5], tor: 0 }],
            muscheln: [{ auf: [-5, 0, -6] }, { auf: [5, 0, -6] }],
          },
          "kammern/9-10-lichtprobe.json",
        ),
      );
      s.pausiert = false;
    },
    [offen, start] as const,
  );
}

const offeneTore = (page: Page) => page.evaluate(() => [...window.oxydmare.toreOffen]);
const ende = (page: Page) => page.evaluate(() => window.oxydmare.strahlwege[0]?.ende.art);

test("F06-S09/AK2, AK3: Spiegelmuschel aufklappen lenkt den Strahl ins Auge, das Tor öffnet", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await ladeLichtkammer(page, false, [0, 2, 6]);
  // Zugeklappt: Der Strahl endet an der Schale, das Tor bleibt zu.
  await expect.poll(() => ende(page), { timeout: WARTEZEIT }).toBe("spiegel");
  expect(await offeneTore(page)).toEqual([]);
  expect(await page.evaluate(() => window.oxydmare.licht!.stand.zugeklappt)).toEqual([
    true,
  ]);
  // Die Perle stößt von vorn an die Muschel: Sie klappt auf, hörbar.
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.klang.protokoll.length = 0;
    s.perle.pos = { x: 4 - 0.85, y: 1.5, z: 0.85 };
    s.stoesse({ x: 1.5, y: 0, z: -1.5 });
  });
  await expect.poll(() => offeneTore(page), { timeout: WARTEZEIT }).toEqual([0]);
  expect(await page.evaluate(() => window.oxydmare.spiegelOffen)).toEqual([true]);
  expect(await page.evaluate(() => window.oxydmare.klang.protokoll)).toContain("spiegel");
  expect(await page.evaluate(() => window.oxydmare.augenGetroffen.has(0))).toBe(true);
  // Sichtbar: zwei Strahlabschnitte (bis zum Spiegel, dann ins Auge), kein Deckel.
  expect(await page.evaluate(() => window.oxydmare.licht!.stand)).toEqual({
    abschnitte: [2],
    zugeklappt: [false],
  });
  expect(fehler).toEqual([]);
});

test("F06-S09/AK1: die Perle unterbricht den Strahl; Neubeginn setzt alles zurück", async ({
  page,
}) => {
  await starteDirekt(page);
  // Die Perle beginnt mitten im Strahl.
  await ladeLichtkammer(page, true, [-3, 1.5, 0]);
  await expect.poll(() => ende(page), { timeout: WARTEZEIT }).toBe("kugel");
  expect(await offeneTore(page)).toEqual([]);
  // Aus dem Strahl heraus: Er erreicht das Auge, das Tor öffnet.
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.perle.pos = { x: -3, y: 4, z: 4 };
    s.stoesse({ x: 0, y: 0, z: 0 });
  });
  await expect.poll(() => offeneTore(page), { timeout: WARTEZEIT }).toEqual([0]);
  // Neubeginn: Perle wieder im Strahl, Tor zu, Auge dunkel.
  await page.evaluate(() => window.oxydmare.neustart());
  await expect.poll(() => ende(page), { timeout: WARTEZEIT }).toBe("kugel");
  expect(await offeneTore(page)).toEqual([]);
  expect(await page.evaluate(() => window.oxydmare.augenGetroffen.size)).toBe(0);
});

test("Pause: der Strahl wird gezeigt, löst aber nichts aus; danach öffnet das Auge (Befund M2, Phase 9)", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  // Spiegel offen, die Perle beginnt im Strahl: Er endet an ihr.
  await ladeLichtkammer(page, true, [-3, 1.5, 0]);
  await expect.poll(() => ende(page), { timeout: WARTEZEIT }).toBe("kugel");
  // In der Pause aus dem Strahl: Der Strahl reicht sichtbar bis ins Auge ...
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.pausiert = true;
    s.perle.pos = { x: -3, y: 4, z: 4 };
  });
  await expect.poll(() => ende(page), { timeout: WARTEZEIT }).toBe("ziel");
  expect(await page.evaluate(() => window.oxydmare.licht!.stand.abschnitte)).toEqual([2]);
  // ... aber das Auge löst nicht aus, das Tor bleibt zu.
  expect(await offeneTore(page)).toEqual([]);
  expect(await page.evaluate(() => window.oxydmare.augenGetroffen.size)).toBe(0);
  // Weiter: Jetzt öffnet das Auge das Tor.
  await page.evaluate(() => (window.oxydmare.pausiert = false));
  await expect.poll(() => offeneTore(page), { timeout: WARTEZEIT }).toEqual([0]);
  expect(fehler).toEqual([]);
});
