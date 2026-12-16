import { expect, test } from "./testbasis";
import { bilder, oeffneSpiel, starteDirekt, WARTEZEIT } from "./hilfen";

test.describe("Erscheinungsbild (T043)", () => {
  test("F03-S01/AK2, AK3: goldene Spiegelungen und Perle mit Schimmer", async ({
    page,
  }) => {
    const { fehler } = await starteDirekt(page);
    const befund = await page.evaluate(() => {
      const s = window.oxydmare;
      let perleMitSchimmer = false;
      s.g.szene.traverse((o) => {
        const m = (o as unknown as { material?: { sheen?: number; clearcoat?: number } })
          .material;
        if (m && (m.sheen ?? 0) > 0 && (m.clearcoat ?? 0) > 0) perleMitSchimmer = true;
      });
      return {
        umgebung: s.g.szene.environment !== null,
        staerke: s.g.szene.environmentIntensity,
        perleMitSchimmer,
      };
    });
    expect(befund.umgebung).toBe(true);
    expect(befund.staerke).toBeGreaterThan(0.5);
    expect(befund.perleMitSchimmer).toBe(true);
    expect(fehler).toEqual([]);
  });
});

test.describe("Tiefsee-Stimmung (T044)", () => {
  test("F03-S02/AK2 bis AK4: Teilchen, Lichtakzente und Spur bei Bewegung", async ({
    page,
  }) => {
    await starteDirekt(page);
    expect(
      await page.evaluate(() => window.oxydmare.tiefsee.teilchenzahl),
    ).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.oxydmare.tiefsee.anzahlLichter)).toBe(8);
    expect(await page.evaluate(() => window.oxydmare.tiefsee.aktiveBlasen)).toBe(0);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, widerstand: 0.1 };
      s.stoesse({ x: 0, y: 0, z: -6 });
    });
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.tiefsee.aktiveBlasen), {
        timeout: WARTEZEIT,
      })
      .toBeGreaterThan(0);
  });

  test("F05-S03/AK3: ruhige Kamera verzichtet auf die Spur", async ({ page }) => {
    await starteDirekt(page);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, widerstand: 0.1, ruhigeKamera: true };
      s.stoesse({ x: 0, y: 0, z: -6 });
    });
    await bilder(page, 40);
    expect(await page.evaluate(() => window.oxydmare.tiefsee.aktiveBlasen)).toBe(0);
  });

  test("F05-S03/AK3: ruhige Kamera hält die Schwebeteilchen still, sonst treiben sie", async ({
    page,
  }) => {
    await starteDirekt(page);
    const teilchen = () => page.evaluate(() => window.oxydmare.tiefsee.erstesTeilchen);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, ruhigeKamera: true };
    });
    await bilder(page, 5);
    const a = await teilchen();
    await bilder(page, 30);
    expect(await teilchen()).toEqual(a);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, ruhigeKamera: false };
    });
    await bilder(page, 30);
    expect(await teilchen()).not.toEqual(a);
  });

  test("Kammerwechsel setzt die Lichtakzente neu, ohne sie zu vervielfachen", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => {
      const s = window.oxydmare;
      for (let i = 0; i < 5; i++) s.ladeKammer(s.kammer);
    });
    expect(await page.evaluate(() => window.oxydmare.tiefsee.anzahlLichter)).toBe(8);
  });
});

test.describe("Grafikqualität und Ladezeit (T045)", () => {
  test("F05-S02/AK3: niedrige Stufe wirkt sofort und lässt sich zurückstellen", async ({
    page,
  }) => {
    await starteDirekt(page);
    const lies = () =>
      page.evaluate(() => {
        const s = window.oxydmare;
        let schimmer = 0;
        s.g.szene.traverse((o) => {
          const m = (
            o as unknown as { material?: { sheen?: number; clearcoat?: number } }
          ).material;
          if (m && (m.clearcoat ?? 0) > 0) schimmer = m.sheen ?? 0;
        });
        return {
          stufe: s.grafikstufe,
          pixel: s.g.renderer.getPixelRatio(),
          teilchen: s.tiefsee.teilchenzahl,
          schimmer,
        };
      });
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, grafik: 1 };
    });
    await expect.poll(async () => (await lies()).stufe).toBe(1);
    const niedrig = await lies();
    expect(niedrig.pixel).toBeLessThanOrEqual(0.75);
    expect(niedrig.teilchen).toBe(200);
    expect(niedrig.schimmer).toBe(0);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, grafik: 3 };
    });
    await expect.poll(async () => (await lies()).stufe).toBe(3);
    expect((await lies()).teilchen).toBe(900);
  });

  test("F05-S02/AK2: Spiel ist in weniger als fünf Sekunden bereit", async ({ page }) => {
    await starteDirekt(page);
    await expect(page.locator("body")).toHaveAttribute("data-ladezeit", /^\d+$/);
    const ladezeit = Number(await page.locator("body").getAttribute("data-ladezeit"));
    console.log(`Ladezeit im Testlauf: ${ladezeit} ms`);
    expect(ladezeit).toBeGreaterThan(0);
    expect(ladezeit).toBeLessThan(5000);
  });
});

test.describe("Klangwelt (T046)", () => {
  test("F03-S03/AK1, AK3: Klang startet fehlerfrei, Lautstärke und Stumm wirken", async ({
    page,
  }) => {
    const { fehler } = await oeffneSpiel(page);
    await page.keyboard.press("Enter");
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, lautstaerke: 0.3, musik: 0.2 };
    });
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.klang.aktuellerPegel.gesamt))
      .toBe(0.3);
    await page.evaluate(() => {
      const s = window.oxydmare;
      s.werte = { ...s.werte, klangAus: true };
    });
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.klang.aktuellerPegel.aus))
      .toBe(true);
    expect(fehler).toEqual([]);
  });
});

test.describe("Grafikqualität ohne Ressourcenwachstum (Befund N6, Phase 3)", () => {
  test("mehrfacher Stufenwechsel vervielfacht weder Teilchen noch Speicher", async ({
    page,
  }) => {
    await starteDirekt(page);
    const stand = () =>
      page.evaluate(async () => {
        for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
        const s = window.oxydmare;
        return {
          kinder: s.tiefsee.anzahlKinder,
          geometrien: s.g.renderer.info.memory.geometries,
        };
      });
    const vorher = await stand();
    for (const stufe of [1, 2, 3, 1, 3]) {
      await page.evaluate((stufe) => {
        const s = window.oxydmare;
        s.werte = { ...s.werte, grafik: stufe };
      }, stufe);
      await stand();
    }
    const nachher = await stand();
    expect(nachher.kinder).toBe(vorher.kinder);
    expect(nachher.geometrien).toBeLessThanOrEqual(vorher.geometrien);
  });
});

test.describe("Strömungen (T060)", () => {
  test("F06-S01/AK1, AK2: Strömung treibt die Perle und ist als Teilchenzug sichtbar", async ({
    page,
  }) => {
    const { fehler } = await starteDirekt(page);
    const start = await page.evaluate(() => {
      const s = window.oxydmare;
      const k = s.kammer;
      s.ladeKammer({
        ...k,
        stroemungen: [
          {
            bereich: {
              min: { x: k.raum.min.x, y: k.raum.min.y, z: k.start.z - 2 },
              max: { x: k.raum.max.x, y: k.raum.max.y, z: k.start.z + 2 },
            },
            richtung: { x: 1, y: 0, z: 0 },
            staerke: 6,
          },
        ],
      });
      return { x: s.perle.pos.x, teilchen: s.stroemungen.length };
    });
    expect(start.teilchen).toBe(1);
    const erstes = () =>
      page.evaluate(() => {
        const a =
          window.oxydmare.stroemungen[0]!.striche.geometry.getAttribute("position");
        return a.getX(0);
      });
    const t0 = await erstes();
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.perle.pos.x), {
        timeout: WARTEZEIT,
      })
      .toBeGreaterThan(start.x + 1);
    expect(await erstes()).not.toBe(t0);
    // Kammerwechsel ohne Strömung entfernt die Striche aus der Szene und gibt
    // ihren Grafikspeicher frei (Befund N6, Phase 4: Wirkung statt Liste).
    const nachWechsel = await page.evaluate(() => {
      const s = window.oxydmare;
      const striche = s.stroemungen[0]!.striche;
      let freigegeben = false;
      striche.geometry.addEventListener("dispose", () => (freigegeben = true));
      s.ladeKammer({ ...s.kammer, stroemungen: [] });
      let inSzene = false;
      s.g.szene.traverse((o) => {
        if (o === striche) inSzene = true;
      });
      return { freigegeben, inSzene };
    });
    expect(nachWechsel).toEqual({ freigegeben: true, inSzene: false });
    expect(fehler).toEqual([]);
  });
});

test.describe("Draufsicht (T089)", () => {
  test("zeichnet von oben ohne Wassertrübung und kehrt zur Spielansicht zurück", async ({
    page,
  }) => {
    const { fehler } = await starteDirekt(page);
    const zustand = () =>
      page.evaluate(() => ({
        kamera: window.oxydmare.zuletztGezeichnetMit,
        nebel: window.oxydmare.g.szene.fog !== null,
      }));
    await bilder(page, 2);
    expect(await zustand()).toEqual({ kamera: "PerspectiveCamera", nebel: true });
    await page.evaluate(() => (window.oxydmare.draufsicht = true));
    await bilder(page, 2);
    // Nebel ist nur während des Zeichnens abgeschaltet und danach wieder da.
    expect(await zustand()).toEqual({ kamera: "OrthographicCamera", nebel: true });
    await page.evaluate(() => (window.oxydmare.draufsicht = false));
    await bilder(page, 2);
    expect((await zustand()).kamera).toBe("PerspectiveCamera");
    expect(fehler).toEqual([]);
  });
});
