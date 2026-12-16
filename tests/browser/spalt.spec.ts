import { expect, test } from "./testbasis";
import { pos, starteDirekt, WARTEZEIT } from "./hilfen";

// Enge Durchgänge im Spiel (F06-S03/AK2, Testansatz von E25; Befund N8 der
// Prüfung Phase 7): Die Perle kommt durch den engsten Spalt der Kammer der
// Spalten (1,2 Einheiten). Die Riffwand liegt bei z −4,5 bis −3,5, der Spalt
// bei x 6,4 bis 7,6.

test("F06-S03/AK2: die Perle kommt durch den Spalt von 1,2 Einheiten", async ({
  page,
}) => {
  const { fehler } = await starteDirekt(page);
  await page.evaluate(() => {
    const s = window.oxydmare;
    const alle = (
      window as unknown as { oxydmareKammern: Parameters<typeof s.ladeKammer>[0][] }
    ).oxydmareKammern;
    s.ladeKammer(alle.find((k) => k.kennung === "spalten")!);
    s.pausiert = false;
    // Leicht seitlich versetzt, wie ein Spieler nie genau zielt.
    s.perle.pos = { x: 7.08, y: 2, z: -1.5 };
    s.stoesse({ x: 0, y: 0, z: -6 });
  });
  await expect
    .poll(async () => (await pos(page)).z, { timeout: WARTEZEIT })
    .toBeLessThan(-5);
  expect(fehler).toEqual([]);
});
