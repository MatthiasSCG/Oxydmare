import { expect, test, type Page } from "./testbasis";
import { oeffneSpiel, starteDirekt } from "./hilfen";

// Barrierearme Bedienung (F05-S05, T159): reduzierte Bewegung, Kontrast der
// Texte, sichtbarer Tastaturfokus. AK4 (was hörbar ist, ist sichtbar) belegen
// die Tests der einzelnen Elemente; die Zuordnung steht in T159.

/**
 * Kontrast nach WCAG 2.2 für alle sichtbaren Texte unter `wurzel`. Hinter
 * halbdurchsichtigen Flächen liegt die Szene; angesetzt wird eine mittelgraue
 * Szene (#808080) als ungünstiger Fall, weil die Kammern dunkel sind.
 * Ausgenommen sind deaktivierte Knöpfe (WCAG nimmt inaktive Bedienelemente
 * aus). Liefert die Texte unter 4,5 : 1.
 */
async function zuSchwach(page: Page, wurzel: string) {
  return page.evaluate(async (wurzel) => {
    // Erst messen, wenn Ein- und Ausblendungen abgeschlossen sind; dauerhafte
    // Animationen (Schimmer im Abschlussbild) ändern keine Deckkraft.
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    );
    const rgba = (s: string): number[] => {
      const m = /rgba?\(([^)]+)\)/.exec(s);
      if (!m) return [0, 0, 0, 0];
      const t = m[1]!.split(",").map((x) => parseFloat(x));
      return [t[0]!, t[1]!, t[2]!, t[3] ?? 1];
    };
    const ueber = (vorn: number[], hinten: number[], a: number) =>
      vorn.slice(0, 3).map((v, i) => v * a + hinten[i]! * (1 - a));
    const leucht = (c: number[]) => {
      const k = c.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * k[0]! + 0.7152 * k[1]! + 0.0722 * k[2]!;
    };
    const szene = [128, 128, 128];
    const schwach: string[] = [];
    const elemente = [
      ...document.querySelectorAll<HTMLElement>(`${wurzel}, ${wurzel} *`),
    ];
    for (const e of elemente) {
      const text = [...e.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? "")
        .join("")
        .trim();
      if (!text || e.getClientRects().length === 0) continue;
      if (e.closest("#einstellungsfeld") || e.closest("button:disabled")) continue;
      // Hintergrund: Flächen von innen nach außen über die Szene legen.
      const flaechen: number[][] = [];
      let deckkraft = 1;
      for (let p: HTMLElement | null = e; p && p !== document.body; p = p.parentElement) {
        const st = getComputedStyle(p);
        deckkraft *= parseFloat(st.opacity);
        const bg = rgba(st.backgroundColor);
        if (bg[3]! > 0) flaechen.push(bg);
        // Verlauf (Abschlussbild): mit seiner durchsichtigsten Farbe ansetzen.
        const verlauf = st.backgroundImage.match(/rgba?\([^)]+\)/g);
        if (verlauf) {
          const farben = verlauf.map(rgba);
          flaechen.push(farben.reduce((a, b) => (b[3]! < a[3]! ? b : a)));
        }
      }
      // Bewusst ausgeblendete Texte (ruhende Fortschrittsanzeige) zählen nicht.
      if (deckkraft < 0.1) continue;
      let hinten = szene;
      for (const f of flaechen.reverse()) hinten = ueber(f, hinten, f[3]!);
      const farbe = rgba(getComputedStyle(e).color);
      const vorn = ueber(farbe, hinten, farbe[3]! * deckkraft);
      const [l1, l2] = [leucht(vorn), leucht(hinten)].sort((a, b) => b - a);
      const kontrast = (l1! + 0.05) / (l2! + 0.05);
      if (kontrast < 4.5)
        schwach.push(
          `${text.slice(0, 30)}: ${kontrast.toFixed(2)} D${deckkraft.toFixed(2)} H${hinten.map(Math.round).join("|")} V${vorn.map(Math.round).join("|")}`,
        );
    }
    return schwach;
  }, wurzel);
}

test.describe("Barrierearme Bedienung (F05-S05)", () => {
  test("AK1: reduzierte Bewegung im System ergibt die ruhige Kamera; eine eigene Wahl hat Vorrang", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await oeffneSpiel(page);
    expect(await page.evaluate(() => window.oxydmare.werte.ruhigeKamera)).toBe(true);
    // Eigene Wahl: ruhige Kamera aus, gespeichert und nach dem Neuladen gültig.
    await page.evaluate(() =>
      localStorage.setItem(
        "oxydmare.einstellungen.v1",
        JSON.stringify({ ruhigeKamera: false }),
      ),
    );
    await page.reload();
    await page.waitForSelector("body[data-bereit=true]");
    expect(await page.evaluate(() => window.oxydmare.werte.ruhigeKamera)).toBe(false);
  });

  test("AK1: ohne den Wunsch des Systems bleibt die Kamera wie bisher", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await oeffneSpiel(page);
    expect(await page.evaluate(() => window.oxydmare.werte.ruhigeKamera)).toBe(false);
  });

  test("AK2: alle Texte erreichen 4,5 : 1 auf Tafel, Hilfe, Menü, Anzeige und Abschlussbild", async ({
    page,
  }) => {
    const { fehler } = await oeffneSpiel(page);
    expect(await zuSchwach(page, "#tafel")).toEqual([]);
    await starteDirekt(page);
    await page.keyboard.press("KeyH");
    await expect(page.locator("#hilfe")).toBeVisible();
    expect(await zuSchwach(page, "#hilfe")).toEqual([]);
    await page.keyboard.press("KeyH");
    expect(await zuSchwach(page, "#fortschritt")).toEqual([]);
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    await expect(page.locator("#menue")).toBeVisible();
    expect(await zuSchwach(page, "#menue")).toEqual([]);
    for (const seite of ["einstellungen", "kammerauswahl", "eigene"]) {
      await page.locator(`#menue button[data-aktion=${seite}]`).click();
      expect(await zuSchwach(page, "#menue"), seite).toEqual([]);
      await page
        .locator("#menue .menue-seite:not([hidden]) button[data-aktion$=zurueck]")
        .click();
    }
    // Werkstatt mit Kurzhilfe und eine Liste mit Einträgen (F07-S02/AK7, T202).
    await page.locator("#menue button[data-aktion=eigene]").click();
    await page.locator("#menue button[data-aktion=eigene-neu]").click();
    await page.locator("#werkstatt button[data-aktion=werkstatt-hilfe]").click();
    expect(await zuSchwach(page, "#werkstatt"), "Werkstatt").toEqual([]);
    await page.locator("#werkstatt button[data-aktion=werkstatt-fertig]").click();
    expect(await zuSchwach(page, "#menue"), "Liste eigener Kammern").toEqual([]);
    await page
      .locator("#menue .menue-seite:not([hidden]) button[data-aktion$=zurueck]")
      .click();
    await page.evaluate(() => window.oxydmareSteuerung.spielende());
    await expect(page.locator("#abschluss")).toBeVisible();
    expect(await zuSchwach(page, "#abschluss")).toEqual([]);
    expect(fehler).toEqual([]);
  });

  test("AK3: jedes Bedienelement zeigt mit der Tastatur einen deutlichen Fokus", async ({
    page,
  }) => {
    await starteDirekt(page);
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    await expect(page.locator("#menue")).toBeVisible();
    // Allein mit Tab durch die Seite (T171, Befund M2 der Zwischenprüfung
    // Phase 10): Jedes Bedienelement kommt in Dokumentreihenfolge an die Reihe,
    // zeigt den Tastaturfokus (:focus-visible) als deutlichen Rahmen, und kein
    // Behälter mit Bildlauf schneidet den Rahmen ab.
    const pruefe = async (auswahl: string, seite: string) => {
      const anzahl = await page
        .locator(auswahl)
        .evaluateAll(
          (es) => es.map((e, i) => ((e as HTMLElement).dataset.tabprobe = `${i}`)).length,
        );
      expect(anzahl, seite).toBeGreaterThan(0);
      // Start beim ersten Element: nach einem Tastendruck fokussiert, damit der
      // Browser den Tastaturfokus zeigt; ab dort nur noch Tab.
      for (let i = 0; i < anzahl; i++) {
        await page.keyboard.press("Tab");
        if (i === 0) await page.locator(auswahl).first().focus();
        const f = await page.evaluate(() => {
          const e = document.activeElement as HTMLElement;
          const st = getComputedStyle(e);
          const rand = parseFloat(st.outlineWidth) + parseFloat(st.outlineOffset);
          const r = e.getBoundingClientRect();
          // Jeder Vorfahr, der seinen Inhalt beschneidet, muss den Rahmen fassen.
          const beschnitten: string[] = [];
          for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
            const ps = getComputedStyle(p);
            if (ps.overflowX === "visible" && ps.overflowY === "visible") continue;
            const c = p.getBoundingClientRect();
            const links = c.left + p.clientLeft;
            const oben = c.top + p.clientTop;
            if (
              r.left - rand < links - 0.5 ||
              r.top - rand < oben - 0.5 ||
              r.right + rand > links + p.clientWidth + 0.5 ||
              r.bottom + rand > oben + p.clientHeight + 0.5
            )
              beschnitten.push(p.className || p.id);
          }
          return {
            probe: e.dataset.tabprobe,
            sichtbar: e.matches(":focus-visible"),
            rahmen: st.outlineStyle,
            breite: parseFloat(st.outlineWidth),
            beschnitten,
            name: e.dataset.aktion ?? (e as HTMLInputElement).name ?? e.tagName,
          };
        });
        expect(f.probe, `${seite}: Tab ${i + 1} erreicht ${f.name}`).toBe(`${i}`);
        expect(f.sichtbar, `${seite}: ${f.name}`).toBe(true);
        expect(f.rahmen, `${seite}: ${f.name}`).toBe("solid");
        expect(f.breite, `${seite}: ${f.name}`).toBeGreaterThanOrEqual(2);
        expect(f.beschnitten, `${seite}: ${f.name}`).toEqual([]);
      }
    };
    // Verborgene Knöpfe (etwa „Zurück in die Werkstatt“ außerhalb der Probe)
    // sind nicht erreichbar und zählen nicht (T202).
    const menueseite =
      "#menue .menue-seite:not([hidden]) :is(button:not(:disabled):not([hidden]), input:not([type=file]))";
    await pruefe(menueseite, "Hauptseite");
    await page.locator("#menue button[data-aktion=einstellungen]").click();
    await pruefe(menueseite, "Einstellungen");
    await page.locator("#menue button[data-aktion=zurueck]").click();
    await page.locator("#menue button[data-aktion=kammerauswahl]").click();
    await pruefe(menueseite, "Kammerauswahl");
    // Eigene Kammern und Werkstatt (F07-S01/AK6, F07-S02/AK7, T202).
    await page.locator("#menue button[data-aktion=kammern-zurueck]").click();
    await page.locator("#menue button[data-aktion=eigene]").click();
    await page.locator("#menue button[data-aktion=eigene-neu]").click();
    await expect(page.locator("#werkstatt")).toBeVisible();
    // „Freigeben“ wird erst nach der Prüfung bedienbar (T203); vorher zählen
    // wäre ein Wettlauf.
    await expect(page.locator("#werkstatt .werkstatt-pruefung")).toContainText("Lösbar");
    await pruefe("#werkstatt :is(textarea, button:not(:disabled))", "Werkstatt");
    await page.locator("#werkstatt button[data-aktion=werkstatt-fertig]").click();
    await expect(page.locator(".menue-eigene")).toBeVisible();
    await pruefe(menueseite, "Eigene Kammern");
    await page.evaluate(() => window.oxydmareSteuerung.spielende());
    await expect(page.locator("#abschluss")).toBeVisible();
    await pruefe("#abschluss button", "Abschlussbild");
  });
});
