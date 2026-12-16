import { expect, test, type Page } from "./testbasis";
import { bilder, pos, starteDirekt, WARTEZEIT } from "./hilfen";

// Strömungsröhre im Spiel (F06-S04, T102): Die Röhre trägt die Perle durch
// den Kanal, gegen den Strom kommt sie nicht hinein.

async function ladeRoehrenkammer(page: Page) {
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.ladeKammer(
      window.oxydmareLeseKammer(
        {
          name: "Röhrenprobe",
          raum: [-12, 0, -6, 12, 8, 6],
          start: [-9, 3, 0],
          muscheln: [{ auf: [-9, 0, -4] }, { auf: [9, 0, -4] }],
          roehren: [{ von: [-6, 3, 0], nach: [6, 3, 0] }],
        },
        "kammern/9-01-roehrenprobe.json",
      ),
    );
    s.pausiert = false;
  });
}

test("F06-S04/AK1, AK2: Röhre wird dargestellt und trägt die Perle hindurch", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await ladeRoehrenkammer(page);
  // Eine Röhre mit Glaswänden, Fassungen, Pfeilen und Strichen; ihre Strömung
  // wird nicht zusätzlich als freie Strömung gezeichnet.
  const teile = await page.evaluate(() => ({
    roehren: window.oxydmare.roehren.length,
    kinder: window.oxydmare.roehren[0]!.gruppe.children.length,
    freieStroemungen: window.oxydmare.stroemungen.length,
  }));
  expect(teile).toEqual({ roehren: 1, kinder: 8, freieStroemungen: 0 });

  await page.evaluate(() => {
    window.oxydmare.perle.pos = { x: -6.6, y: 3, z: 0 };
  });
  await expect
    .poll(async () => (await pos(page)).x, { timeout: WARTEZEIT })
    .toBeGreaterThan(6.5);
  expect(fehler).toEqual([]);
});

test("F06-S04/AK2: die Kamera blickt durch das Glas, statt in der Röhre an die Perle heranzurücken", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await ladeRoehrenkammer(page);
  // Perle mitten in der Röhre anhalten; die Kamera läuft in der Pause weiter.
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.perle.pos = { x: 0, y: 3, z: 0 };
    s.pausiert = true;
  });
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.kamera.fokus.x), {
      timeout: WARTEZEIT,
    })
    .toBeGreaterThan(-0.5);
  await bilder(page, 30);
  const abstand = await page.evaluate(() => window.oxydmare.kamera.abstand);
  // Wunschabstand 7; der Raum lässt ihn zu, die Glaswände zählen nicht.
  expect(abstand).toBeGreaterThan(5);
  expect(fehler).toEqual([]);
});

test("F06-S04/AK1: gegen den Strom kommt die Perle nicht in die Röhre", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await ladeRoehrenkammer(page);
  await page.evaluate(() => {
    window.oxydmare.perle.pos = { x: 7.5, y: 3, z: 0 };
  });
  let kleinstes = Infinity;
  // Immer wieder hohe Geschwindigkeit auf die Öffnung zu, wie schnelles
  // Rollen am Trackball; die Physik begrenzt sie relativ zum Wasser.
  for (let i = 0; i < 30; i++) {
    await page.evaluate(() => window.oxydmare.stoesse({ x: -20, y: 0, z: 0 }));
    await bilder(page, 2);
    kleinstes = Math.min(kleinstes, (await pos(page)).x);
  }
  expect(kleinstes).toBeGreaterThan(6);
  expect(fehler).toEqual([]);
});
