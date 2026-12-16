import { expect, test, type Page } from "./testbasis";
import { bilder, starteDirekt, WARTEZEIT } from "./hilfen";

// Dunkelzone im Spiel (F06-S08/AK1, AK2, T122). Die Zone füllt das hintere
// linke Viertel; Muschel 0 liegt darin, Muschel 1 spiegelbildlich außerhalb.
// Gemessen wird die Helligkeit des gezeichneten Bildes an der Stelle der
// Muscheln, nicht nur ein Zustand: Die Wirkung steckt im Shader.

async function ladeDunkelkammer(page: Page) {
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.ladeKammer(
      window.oxydmareLeseKammer(
        {
          name: "Dunkelprobe",
          raum: [-8, 0, -8, 8, 6, 8],
          start: [0, 1.5, 6],
          hindernisse: [],
          muscheln: [{ auf: [-4, 0, -5] }, { auf: [4, 0, -5] }],
          dunkelzone: [-8, 0, -8, 0, 6, -0.5],
        },
        "kammern/9-05-dunkelprobe.json",
      ),
    );
    s.pausiert = false;
  });
}

/**
 * Anteil der hellen Bildpunkte (Summe der Farbanteile über 250 von 765) im
 * Bildausschnitt der Muschel i. Der Ausschnitt richtet sich nach ihrer
 * Bildgröße und umfasst den goldenen Rand; eine sichtbare Muschel zeigt ihn,
 * trübes Wasser ist gleichförmig matt. Gezeichnet und gelesen im selben
 * Schritt, solange der Bildpuffer gilt.
 */
const helleBildpunkte = (page: Page, i: number) =>
  page.evaluate((i) => {
    const s = window.oxydmare;
    s.g.renderer.render(s.g.szene, s.g.kamera);
    const gl = s.g.renderer.getContext();
    const p = s.kammer.muscheln![i]!.pos;
    const b = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const bild = (dx: number) => {
      const v = s.g.kamera.position
        .clone()
        .set(p.x + dx, p.y, p.z)
        .project(s.g.kamera);
      return [((v.x + 1) / 2) * b, ((v.y + 1) / 2) * h] as const;
    };
    const [x0, y] = bild(-0.9);
    const [x1] = bild(0.9);
    const breite = Math.max(8, Math.min(400, Math.round(x1 - x0)));
    const hoehe = Math.max(4, Math.round(breite / 2));
    const daten = new Uint8Array(breite * hoehe * 4);
    gl.readPixels(
      Math.round(x0),
      Math.round(y - hoehe / 2),
      breite,
      hoehe,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      daten,
    );
    let hell = 0;
    for (let k = 0; k < breite * hoehe; k++)
      if (daten[k * 4]! + daten[k * 4 + 1]! + daten[k * 4 + 2]! > 250) hell++;
    return hell / (breite * hoehe);
  }, i);

/** Setzt die Perle an einen Ort und wartet, bis die Kamera nachgezogen ist. */
async function perleNach(page: Page, x: number, y: number, z: number) {
  await page.evaluate(
    ([x, y, z]) => {
      const s = window.oxydmare;
      s.perle.pos = { x, y, z };
      s.stoesse({ x: 0, y: 0, z: 0 });
    },
    [x, y, z],
  );
  await expect
    .poll(
      () =>
        page.evaluate(
          ([x, z]) => {
            const k = window.oxydmare.g.kamera.position;
            return Math.abs(k.x - x) < 0.3 && k.z > z;
          },
          [x, z],
        ),
      { timeout: WARTEZEIT },
    )
    .toBe(true);
  await bilder(page, 20);
}

test("F06-S08/AK1, AK2: in der Zone ist eine Muschel aus der Ferne dunkel, aus der Nähe sichtbar", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await ladeDunkelkammer(page);
  await perleNach(page, 0, 1.5, 6);
  const drinFern = await helleBildpunkte(page, 0);
  const draussenFern = await helleBildpunkte(page, 1);
  const werte = () => JSON.stringify({ drinFern, draussenFern });
  // Gleich weit entfernt, gleich gebaut: Nur die Zone macht den Unterschied.
  expect(draussenFern, werte()).toBeGreaterThan(0.02);
  expect(drinFern, werte()).toBe(0);
  // Von außen ist die Zone als trübes Wasser zu sehen (AK2).
  expect(
    await page.evaluate(() => window.oxydmare.dunkelzone!.huellDeckkraft),
  ).toBeGreaterThan(0.3);
  // Nahe an der Muschel in der Zone: Sie ist zu sehen, die Hülle ist ausgeblendet.
  // In der Zone, aber weit von der Muschel (Abstand 4,5): Die Hülle ist aus,
  // dunkel macht sie nur die Verdunkelung je Bildpunkt.
  await perleNach(page, -6, 1.5, -1.2);
  expect(await page.evaluate(() => window.oxydmare.dunkelzone!.huellDeckkraft)).toBe(0);
  const drinWeit = await helleBildpunkte(page, 0);
  expect(drinWeit, JSON.stringify({ drinWeit })).toBe(0);
  // Seitlich versetzt, damit die Perle die Muschel nicht selbst verdeckt; Abstand 2,3.
  await perleNach(page, -2.4, 1.5, -3.8);
  const drinNah = await helleBildpunkte(page, 0);
  expect(drinNah, JSON.stringify({ drinFern, drinNah })).toBeGreaterThan(0.02);
  expect(await page.evaluate(() => window.oxydmare.dunkelzone!.huellDeckkraft)).toBe(0);
  // Kein Shaderfehler.
  expect(fehler).toEqual([]);
});

test("F06-S08: Kammern ohne Dunkelzone bleiben unverändert", async ({ page }) => {
  await starteDirekt(page);
  await ladeDunkelkammer(page);
  // Wechsel in eine Kammer ohne Zone: keine Zone, keine erweiterten Materialien.
  const ergebnis = await page.evaluate(() => {
    const s = window.oxydmare;
    s.ladeKammer(window.oxydmareKammern[0]!);
    let erweitert = 0;
    s.g.szene.traverse((o) => {
      const m = (o as unknown as { material?: { userData: { dunkel?: boolean } } })
        .material;
      if (m && !Array.isArray(m) && m.userData.dunkel) erweitert++;
    });
    return { zone: s.dunkelzone, erweitert };
  });
  expect(ergebnis).toEqual({ zone: null, erweitert: 0 });
});
