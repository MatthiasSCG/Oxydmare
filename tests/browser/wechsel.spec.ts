import { expect, test, type Page } from "./testbasis";
import { bilder, starteDirekt, WARTEZEIT } from "./hilfen";

// Wechselschalter im Spiel (F06-S06/AK1 bis AK3, T119). Kammer mit einer Wand
// bei z = 0 und zwei Toren; Tor 0 bei x −6 bis −4, Tor 1 bei x 4 bis 6.
// Schalter 0 wechselt beide Tore, Schalter 1 öffnet Tor 1 gewöhnlich.

async function ladeWechselkammer(page: Page) {
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.ladeKammer(
      window.oxydmareLeseKammer(
        {
          name: "Wechselprobe",
          raum: [-10, 0, -10, 10, 6, 10],
          start: [0, 2, 6],
          hindernisse: [
            [-10, 0, -0.3, -6, 6, 0.3],
            [-4, 0, -0.3, 4, 6, 0.3],
            [6, 0, -0.3, 10, 6, 0.3],
            [-6, 3, -0.3, -4, 6, 0.3],
            [4, 3, -0.3, 6, 6, 0.3],
          ],
          tore: [
            { bereich: [-6, 0, -0.3, -4, 3, 0.3] },
            { bereich: [4, 0, -0.3, 6, 3, 0.3] },
          ],
          schalter: [
            { auf: [0, 0, 4], wechselt: [0, 1] },
            { auf: [7, 0, 4], tor: 1 },
          ],
          muscheln: [{ auf: [-5, 0, -6] }, { auf: [5, 0, -6] }],
        },
        "kammern/9-01-wechselprobe.json",
      ),
    );
    s.pausiert = false;
  });
}

/** Legt die Perle knapp über Schalter i und lässt sie darauf sinken. */
const aufSchalter = (page: Page, i: number) =>
  page.evaluate((i) => {
    const s = window.oxydmare;
    const p = s.kammer.schalter![i]!.pos;
    s.perle.pos = { x: p.x, y: p.y + 1.4, z: p.z };
    s.stoesse({ x: 0, y: -2, z: 0 });
  }, i);

/** Bringt die Perle weit weg vom Schalter und wartet, bis die Prellsperre sicher vorbei ist. */
async function wegUndWarten(page: Page) {
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.perle.pos = { x: 0, y: 3, z: 8 };
    s.stoesse({ x: 0, y: 0, z: 0 });
  });
  // Warten, bis die Prellsperre jedes Schalters abgelaufen ist (24
  // Physikschritte, SCHALTER_PAUSE in src/spiel.ts). Bis T157 wartete die
  // Hilfe zehn Bilder; wie viele Physikschritte das sind, hängt von der
  // Bildrate ab, und bei schnellen Bildern reichte es nicht.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const s = window.oxydmare as unknown as {
            physikschritt: number;
            schalterZuletzt: Map<number, number>;
          };
          return [...s.schalterZuletzt.values()].every((z) => s.physikschritt - z > 24);
        }),
      { timeout: WARTEZEIT },
    )
    .toBe(true);
}

const offen = (page: Page) =>
  page.evaluate(() => [...window.oxydmare.toreOffen].sort((a, b) => a - b));

test("F06-S06/AK1: Wechselschalter öffnet und schließt seine Tore bei jeder Berührung", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await ladeWechselkammer(page);
  await aufSchalter(page, 0);
  await expect.poll(() => offen(page), { timeout: WARTEZEIT }).toEqual([0, 1]);
  await wegUndWarten(page);
  // Das Protokoll hält nur die letzten 20 Klänge: vorher leeren.
  await page.evaluate(() => (window.oxydmare.klang.protokoll.length = 0));
  await aufSchalter(page, 0);
  await expect.poll(() => offen(page), { timeout: WARTEZEIT }).toEqual([]);
  // Hörbar: Auch das Schließen gibt den Torklang (AK1, Befund M4, Phase 8).
  expect(await page.evaluate(() => window.oxydmare.klang.protokoll)).toContain("tor");
  // Die Stäbe sind sichtbar zurück.
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.tore.map((t) => t.gitterSichtbar)), {
      timeout: WARTEZEIT,
    })
    .toEqual([true, true]);
  expect(fehler).toEqual([]);
});

test("F06-S06/AK1: ein Wechselschalter öffnet ein Tor und schließt zugleich ein anderes", async ({
  page,
}) => {
  await starteDirekt(page);
  await ladeWechselkammer(page);
  await aufSchalter(page, 1);
  await expect.poll(() => offen(page), { timeout: WARTEZEIT }).toEqual([1]);
  await wegUndWarten(page);
  await aufSchalter(page, 0);
  await expect.poll(() => offen(page), { timeout: WARTEZEIT }).toEqual([0]);
  // Der gewöhnliche Schalter zeigt jetzt „nicht gedrückt“, sein Tor ist zu.
  expect(await page.evaluate(() => window.oxydmare.schalter[1]!.istGedrueckt)).toBe(
    false,
  );
});

test("F06-S06/AK3: Aufliegen auf dem Schalter löst nur einmal aus", async ({ page }) => {
  await starteDirekt(page);
  await ladeWechselkammer(page);
  await aufSchalter(page, 0);
  await expect.poll(() => offen(page), { timeout: WARTEZEIT }).toEqual([0, 1]);
  // Eine Sekunde Spielzeit auf dem Schalter liegen bleiben.
  await bilder(page, 40);
  expect(await offen(page)).toEqual([0, 1]);
});

test("F06-S06/AK3: ein Tor schließt erst, wenn die Perle es verlassen hat", async ({
  page,
}) => {
  await starteDirekt(page);
  await ladeWechselkammer(page);
  await aufSchalter(page, 0);
  await expect.poll(() => offen(page), { timeout: WARTEZEIT }).toEqual([0, 1]);
  await wegUndWarten(page);
  // Perle mitten in Tor 0 anhalten, dann den Schalter auslösen, ohne die Perle zu bewegen.
  // Seit T131 hält das Kammerformat Wechselschalter mindestens 1,6 von ihren
  // Toren fern (Befund H1, Phase 8); aus dem Tor heraus ist keiner mehr zu
  // berühren. Das verzögerte Schließen bleibt als Sicherheitsnetz und wird
  // deshalb über die Spielregel direkt ausgelöst, nicht durch Bewegung.
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.pausiert = true;
    s.perle.pos = { x: -5, y: 1.5, z: 0 };
  });
  expect(await page.evaluate(() => window.oxydmare.perleImTor(0))).toBe(true);
  // Auslösen über die Spielregel direkt: wie eine Berührung des Wechselschalters.
  await page.evaluate(() => {
    const s = window.oxydmare as unknown as {
      pruefeSchalter(b: Set<number>): void;
      anzahlMuscheln: number;
    };
    s.pruefeSchalter(new Set([s.anzahlMuscheln]));
  });
  // Tor 1 ist zu, Tor 0 bleibt offen, solange die Perle darin ist.
  expect(await offen(page)).toEqual([0]);
  expect(await page.evaluate(() => [...window.oxydmare.schliessenAusstehend])).toEqual([
    0,
  ]);
  // Perle verlässt das Tor: Es schließt, hörbar (Befund N3, Phase 8).
  await page.evaluate(() => {
    const s = window.oxydmare;
    s.klang.protokoll.length = 0;
    s.perle.pos = { x: -5, y: 1.5, z: 3 };
    s.pausiert = false;
  });
  await expect.poll(() => offen(page), { timeout: WARTEZEIT }).toEqual([]);
  expect(await page.evaluate(() => window.oxydmare.klang.protokoll)).toContain("tor");
});
