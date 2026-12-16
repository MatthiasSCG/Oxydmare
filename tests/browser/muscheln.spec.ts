import { expect, test } from "./testbasis";
import {
  FOLGE,
  INSZENIERUNG_WARTEZEIT,
  loese,
  paar,
  starteDirekt as starte,
  stosse,
  zustand,
} from "./hilfen";

// Erste und zweite Kammer der Folge, gelesen aus den Kammerdateien (T113).
const ERSTE = FOLGE[0]!;
const ZWEITE = FOLGE[1]!;

test.describe("Atemmuscheln im Spiel (T031)", () => {
  test("F02-S01/AK1: Berührung öffnet die Muschel, der Deckel geht auf", async ({
    page,
  }) => {
    const { fehler } = await starte(page);
    await stosse(page, 0);
    expect(await zustand(page, 0)).toBe("offen");
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.muscheln[0]!.deckelGrad))
      .toBeGreaterThan(50);
    expect(fehler).toEqual([]);
  });

  test("F02-S02/AK1: zwei gleiche nacheinander erwachen", async ({ page }) => {
    await starte(page);
    const [a, b] = await paar(page, 0);
    await stosse(page, a!);
    await stosse(page, b!);
    expect(await zustand(page, a!)).toBe("erwacht");
    expect(await zustand(page, b!)).toBe("erwacht");
    expect(await page.evaluate(() => window.oxydmare.muschelspiel!.paareGeloest)).toBe(1);
  });

  test("F02-S02/AK2: anderes Zeichen schließt die erste wieder", async ({ page }) => {
    await starte(page);
    const [a] = await paar(page, 0);
    const [c] = await paar(page, 1);
    await stosse(page, a!);
    await stosse(page, c!);
    expect(await zustand(page, a!)).toBe("zu");
    expect(await zustand(page, c!)).toBe("offen");
  });

  test("F02-S01/AK4: ein erwachtes Paar bleibt bei erneuter Berührung offen", async ({
    page,
  }) => {
    await starte(page);
    const [a, b] = await paar(page, 2);
    await stosse(page, a!);
    await stosse(page, b!);
    await stosse(page, a!);
    expect(await zustand(page, a!)).toBe("erwacht");
    expect(await page.evaluate(() => window.oxydmare.muschelspiel!.erste)).toBeNull();
  });

  test("Alt + N und Strg + N lösen keinen Neustart aus (T176, Befund N2 der Zwischenprüfung)", async ({
    page,
  }) => {
    await starte(page);
    await stosse(page, 3);
    const offen = () =>
      page.evaluate(() =>
        window.oxydmare.muschelspiel!.muscheln.some((m) => m.zustand !== "zu"),
      );
    expect(await offen()).toBe(true);
    for (const taste of ["Alt+KeyN", "Control+KeyN"]) {
      await page.keyboard.press(taste);
      expect(await offen(), taste).toBe(true);
    }
  });

  test("Neustart schließt alle Muscheln und mischt neu", async ({ page }) => {
    await starte(page);
    await stosse(page, 3);
    await page.keyboard.press("KeyN");
    expect(
      await page.evaluate(() =>
        window.oxydmare.muschelspiel!.muscheln.every((m) => m.zustand === "zu"),
      ),
    ).toBe(true);
  });
});

test.describe("Klänge der Atemmuscheln (T032)", () => {
  test("F02-S01/AK3: Öffnen, Fehlgriff und Paar sind hörbar", async ({ page }) => {
    await starte(page);
    const [a, b] = await paar(page, 0);
    const [c] = await paar(page, 1);
    await stosse(page, c!);
    await stosse(page, a!);
    await stosse(page, b!);
    // Aufpralltöne der Perle an den Muscheln sind hier nicht Gegenstand.
    const klaenge = await page.evaluate(() =>
      window.oxydmare.klang.protokoll.filter((k) => k !== "aufprall"),
    );
    expect(klaenge).toEqual(["muschel", "muschel", "fehlgriff", "paar"]);
  });
});

test.describe("Überblick im Raum (T033)", () => {
  test("F02-S04/AK2: Anzeige nennt gelöste und offene Paare", async ({ page }) => {
    await starte(page);
    const anzeige = page.locator("#fortschritt");
    await expect(anzeige).toBeVisible();
    await expect(anzeige).toContainText("0 / 4 Paare");
    await expect(anzeige.locator(".punkt")).toHaveCount(4);
    const [a, b] = await paar(page, 1);
    await stosse(page, a!);
    await stosse(page, b!);
    await expect(anzeige).toContainText("1 / 4 Paare");
    await expect(anzeige.locator(".punkt.voll")).toHaveCount(1);
  });

  test("F02-S04/AK1: Muscheln leuchten unabhängig vom Nebel", async ({ page }) => {
    await starte(page);
    const leuchten = await page.evaluate(() =>
      window.oxydmare.muscheln.map((m) => ({
        nebel: m.leuchten.material.fog,
        sichtbar: m.leuchten.material.opacity > 0.2,
      })),
    );
    expect(leuchten.every((l) => !l.nebel && l.sichtbar)).toBe(true);
  });
});

test.describe("Kammer lösen (T034)", () => {
  test("F02-S03/AK1, AK2, AK3: Lösung wird inszeniert, danach folgt die nächste Kammer", async ({
    page,
  }) => {
    await starte(page);
    await loese(page);
    expect(await page.evaluate(() => window.oxydmare.muschelspiel!.geloest)).toBe(true);
    expect(
      await page.evaluate(() => window.oxydmare.klang.protokoll.includes("geloest")),
    ).toBe(true);
    // Licht wird heller, danach erscheint die Tafel.
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.g.himmel.intensity), {
        timeout: INSZENIERUNG_WARTEZEIT,
      })
      .toBeGreaterThan(1.2);
    await expect(page.locator("#tafel h1")).toHaveText("Kammer gelöst", {
      timeout: INSZENIERUNG_WARTEZEIT,
    });
    await page.keyboard.press("Enter");
    await expect(page.locator("#tafel")).toBeHidden();
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe(ZWEITE.name);
    await expect(page.locator("#fortschritt")).toContainText(`0 / ${ZWEITE.paare} Paare`);
    expect(await page.evaluate(() => window.oxydmare.g.himmel.intensity)).toBeCloseTo(
      0.6,
    );
  });
});

test.describe("Ungünstige Fälle (Befunde der Prüfung Phase 2)", () => {
  test("Neustart und Kammerwechsel geben Grafikspeicher frei (M3)", async ({ page }) => {
    await starte(page);
    // Neue Objekte zählen erst, wenn ein Bild sie gezeichnet hat: deshalb
    // nach drei gezeichneten Bildern messen.
    const speicher = () =>
      page.evaluate(async () => {
        for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
        const m = window.oxydmare.g.renderer.info.memory;
        return { geometrien: m.geometries, texturen: m.textures };
      });
    // Einmal Neustart und Kammerwechsel, damit alle Texturen einmal erzeugt sind
    await page.evaluate(() => window.oxydmare.neustart());
    const vorher = await speicher();
    for (let i = 0; i < 10; i++) {
      await page.evaluate((i) => {
        const s = window.oxydmare;
        s.neustart();
        if (i % 2 === 0) s.ladeKammer(s.kammer);
      }, i);
      await speicher();
    }
    const nachher = await speicher();
    expect(nachher.geometrien).toBeLessThanOrEqual(vorher.geometrien);
    expect(nachher.texturen).toBeLessThanOrEqual(vorher.texturen);
  });

  test("Wechsel zwischen Kammern mit Strömung, Röhren, Wirbel, Toren und Schaltern gibt Speicher frei und schont gemeinsame Texturen (Befund N4, Phase 4)", async ({
    page,
  }) => {
    await starte(page);
    const speicher = () =>
      page.evaluate(async () => {
        for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
        const m = window.oxydmare.g.renderer.info.memory;
        return { geometrien: m.geometries, texturen: m.textures };
      });
    // Gemeinsame Leuchttextur (Tiefsee, Muscheln, Schalter) beobachten.
    await page.evaluate(() => {
      const w = window as unknown as { freigaben: number };
      w.freigaben = 0;
      window.oxydmare.tiefsee.gruppe.traverse((o) => {
        const m = (
          o as unknown as {
            material?: { map?: { addEventListener: (e: string, f: () => void) => void } };
          }
        ).material;
        m?.map?.addEventListener("dispose", () => w.freigaben++);
      });
    });
    const wechsel = () =>
      page.evaluate(() => {
        const k = (
          window as unknown as {
            oxydmareKammern: import("../../src/welt/testkammer").Kammer[];
          }
        ).oxydmareKammern;
        // Letzte Kammer (Strömung, Tore, Schalter) im Wechsel mit der Kammer
        // der Strömungsfelder (zwei Röhren, Wirbel, Strömung), damit auch die
        // Darstellung von Röhre und Wirbel freigegeben wird (Befund M4, Phase 7).
        window.oxydmare.ladeKammer(k[k.length - 1]!);
        window.oxydmare.ladeKammer(k.find((x) => x.kennung === "stroemungsfelder")!);
      });
    // Die Kammer mit Röhren und Wirbel ist wirklich dabei.
    await wechsel();
    expect(
      await page.evaluate(() => [
        window.oxydmare.roehren.length,
        window.oxydmare.wirbel.length,
      ]),
    ).toEqual([2, 1]);
    // Einschwingen: Die Zeichen der Muscheln sind gemeinsame Texturen, je
    // Zeichen einmal angelegt und danach wiederverwendet (zeichentextur in
    // src/darstellung/muschel.ts). Bis alle in einer Kammer zufällig
    // verteilten Zeichen einmal vorkamen, wächst ihre Zahl begrenzt. Erst
    // wenn sie drei Runden stabil ist, gilt der Ausgangswert (T113: mit
    // sechs Paaren dauert das länger als mit vier).
    let vorher = await speicher();
    for (let stabil = 0, runde = 0; stabil < 3 && runde < 30; runde++) {
      await wechsel();
      const jetzt = await speicher();
      stabil = jetzt.texturen === vorher.texturen ? stabil + 1 : 0;
      vorher = jetzt;
    }
    for (let i = 0; i < 5; i++) {
      await wechsel();
      await speicher();
    }
    const nachher = await speicher();
    expect(nachher.geometrien).toBeLessThanOrEqual(vorher.geometrien);
    expect(nachher.texturen).toBeLessThanOrEqual(vorher.texturen);
    expect(
      await page.evaluate(() => (window as unknown as { freigaben: number }).freigaben),
    ).toBe(0);
  });

  test("N, Escape und Pause rund um die gelöste Kammer (N1 bis N3)", async ({ page }) => {
    await starte(page);
    await loese(page);
    // Pause während der Inszenierung: danach ersetzt die Lösungstafel die Pause.
    await page.keyboard.press("Escape");
    await expect(page.locator("#tafel h1")).toHaveText("Kammer gelöst", {
      timeout: INSZENIERUNG_WARTEZEIT,
    });
    // N und Escape ändern auf der Lösungstafel nichts.
    await page.keyboard.press("KeyN");
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => window.oxydmare.muschelspiel!.geloest)).toBe(true);
    await expect(page.locator("#fortschritt")).toContainText(
      `${ERSTE.paare} / ${ERSTE.paare} Paare`,
    );
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => window.oxydmare.kammer.name)).toBe(ZWEITE.name);
  });

  test("offenes Einstellungsfeld beim Lösen wird beim Weiterspielen geschlossen", async ({
    page,
  }) => {
    await starte(page);
    await page.keyboard.press("Control+Alt+KeyJ");
    await expect(page.locator("#einstellungsfeld")).toBeVisible();
    await loese(page);
    await expect(page.locator("#tafel h1")).toHaveText("Kammer gelöst", {
      timeout: INSZENIERUNG_WARTEZEIT,
    });
    await page.keyboard.press("Enter");
    await expect(page.locator("#einstellungsfeld")).toBeHidden();
    expect(await page.evaluate(() => window.oxydmare.pausiert)).toBe(false);
  });
});
