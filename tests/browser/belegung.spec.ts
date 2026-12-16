import { expect, test, type Page } from "./testbasis";
import {
  anhalten,
  bilder,
  fokus,
  FOLGE,
  gamepadAttrappe,
  haltenBis,
  oeffneSpiel,
  PAD,
  padAnschliessen,
  padDruecken,
  padSetzen,
  pausiert,
  pos,
  starteDirekt,
  taste,
  WARTEZEIT,
} from "./hilfen";

// Tasten und Gamepad frei belegen (F01-S10, T262).

const SCHLUESSEL = "oxydmare.belegung.v1";
const gespeichert = (page: Page) =>
  page.evaluate((k) => localStorage.getItem(k), SCHLUESSEL);
const platz = (page: Page, aktion: string, nr: 0 | 1) =>
  page.locator(
    `#menue button[data-aktion=platz][data-taste=${aktion}][data-platz="${nr}"]`,
  );
const padplatz = (page: Page, aufgabe: string) =>
  page.locator(`#menue button[data-aktion=padplatz][data-aufgabe=${aufgabe}]`);
const meldung = (page: Page) =>
  page.locator("#menue .menue-seite:not([hidden]) .belegung-meldung");

/** Spiel läuft ohne Zeigerfang; Escape öffnet das Menü, dann die Seite. */
async function oeffneSeite(page: Page, seite: "tasten" | "padbelegung") {
  await page.keyboard.press("Escape");
  await expect.poll(() => pausiert(page)).toBe(true);
  await page.locator("#menue button[data-aktion=einstellungen]").click();
  await page.locator(`#menue button[data-aktion=${seite}]`).click();
}

/** Von einer Belegungsseite über „Zurück“ zur Hauptseite, dann „Weiterspielen“. */
async function weiter(page: Page) {
  for (const zurueck of ["tasten-zurueck", "pad-zurueck"]) {
    const k = page.locator(`#menue button[data-aktion=${zurueck}]`);
    if (await k.isVisible()) await k.click();
  }
  await page.locator("#menue button[data-aktion=zurueck]").click();
  await page.locator("#menue button[data-aktion=weiter]").click();
  await expect.poll(() => pausiert(page)).toBe(false);
  await anhalten(page);
}

/** Alle Bedienelemente der sichtbaren Menüseite liegen ganz im Bild. */
async function ausserhalb(page: Page) {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        "#menue .menue-seite:not([hidden]) :is(input, button)",
      ),
    ]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth;
      })
      .map((e) => (e as HTMLInputElement).name || e.dataset.aktion),
  );
}

test.describe("Tasten belegen (F01-S10/AK1 bis AK4, AK7)", () => {
  test("neue Taste wirkt im Spiel, die alte nicht; Hilfe und Neuladen behalten sie", async ({
    page,
  }) => {
    const { fehler } = await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    await expect(platz(page, "vor", 0)).toBeFocused();
    await expect(platz(page, "vor", 0)).toHaveText("W");
    await platz(page, "vor", 0).click();
    await expect(platz(page, "vor", 0)).toHaveText("Taste drücken …");
    await page.keyboard.press("KeyI");
    await expect(platz(page, "vor", 0)).toHaveText("I");
    await expect(platz(page, "vor", 0)).toBeFocused();
    expect(JSON.parse((await gespeichert(page))!).tasten.vor[0]).toEqual({
      code: "KeyI",
      name: "I",
    });
    // Die Hilfe im Menü zeigt die neue Taste.
    await expect(page.locator("#menue .belegung-tastatur")).toContainText("I A S D");
    await weiter(page);
    // Gier 0: vor ist −z.
    await taste(page, "KeyI", "z", -1);
    await anhalten(page);
    const z = (await pos(page)).z;
    await page.keyboard.down("KeyW");
    await bilder(page, 20);
    await page.keyboard.up("KeyW");
    expect(Math.abs((await pos(page)).z - z)).toBeLessThan(0.05);
    // Nach dem Neuladen gilt die eigene Belegung, auch auf der Starttafel.
    await page.reload();
    await expect(page.locator("body")).toHaveAttribute("data-bereit", "true");
    await expect(page.locator("#tafel .belegung-tastatur")).toContainText("I A S D");
    expect(fehler).toEqual([]);
  });

  test("schon belegte Taste tauscht, feste Taste wird abgelehnt, Escape bricht ab, Entf leert", async ({
    page,
  }) => {
    await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    // Tausch (AK3)
    await platz(page, "vor", 0).click();
    await page.keyboard.press("KeyS");
    await expect(platz(page, "vor", 0)).toHaveText("S");
    await expect(platz(page, "zurueck", 0)).toHaveText("W");
    await expect(meldung(page)).toContainText("S war bei „zurück“ belegt");
    // Feste Taste (AK4): H öffnet dabei nicht die Hilfe.
    await platz(page, "auf", 1).click();
    await page.keyboard.press("KeyH");
    await expect(meldung(page)).toContainText("H hat eine feste Aufgabe");
    await expect(platz(page, "auf", 1)).toHaveText("R");
    await expect(page.locator("#hilfe")).toBeHidden();
    // Escape bricht ab; das Menü bleibt offen, das Spiel pausiert.
    await platz(page, "auf", 1).click();
    await page.keyboard.press("Escape");
    await expect(meldung(page)).toContainText("Abgebrochen");
    await expect(platz(page, "auf", 1)).toHaveText("R");
    await expect(page.locator("#menue")).toBeVisible();
    expect(await pausiert(page)).toBe(true);
    // Entf leert einen zweiten Platz, die letzte Taste bleibt.
    await platz(page, "auf", 1).click();
    await page.keyboard.press("Delete");
    await expect(platz(page, "auf", 1)).toHaveText("–");
    await platz(page, "links", 0).click();
    await page.keyboard.press("Delete");
    await expect(meldung(page)).toContainText("„links“ braucht mindestens eine Taste");
    await expect(platz(page, "links", 0)).toHaveText("A");
    // Umschalt rechts belegt die eine Umschalttaste.
    await platz(page, "blickHeben", 1).click();
    await page.keyboard.press("ShiftRight");
    await expect(platz(page, "blickHeben", 1)).toHaveText("Umschalt");
    await expect(platz(page, "ab", 0)).toHaveText("Bild ↑");
    // Standardbelegung stellt alles her und entfernt den Eintrag.
    await page.locator("#menue button[data-aktion=tasten-standard]").click();
    await expect(platz(page, "vor", 0)).toHaveText("W");
    await expect(platz(page, "ab", 0)).toHaveText("Umschalt");
    await expect(meldung(page)).toContainText("Standardbelegung");
    expect(await gespeichert(page)).toBeNull();
  });

  test("Seitenwechsel und Schließen beenden ein Belegen; Zurück führt zu den Einstellungen", async ({
    page,
  }) => {
    await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    await platz(page, "rechts", 1).click();
    await page.locator("#menue button[data-aktion=tasten-zurueck]").click();
    await expect(page.locator("#menue .menue-einstellungen")).toBeVisible();
    expect(await fokus(page)).toBe("tasten");
    // Die nächste Taste belegt nichts mehr.
    await page.keyboard.press("KeyK");
    await page.locator("#menue button[data-aktion=tasten]").click();
    await expect(platz(page, "rechts", 1)).toHaveText("–");
    await expect(meldung(page)).toHaveText("");
    expect(await gespeichert(page)).toBeNull();
  });

  test("Einstellungen und beide Belegungsseiten passen bei 1280 × 720 ins Bild", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    expect(await ausserhalb(page)).toEqual([]);
    await page.locator("#menue .menue-tasten").screenshot({
      path: "test-results/belegung-tasten.png",
    });
    await page.locator("#menue button[data-aktion=tasten-zurueck]").click();
    expect(await ausserhalb(page)).toEqual([]);
    await page.locator("#menue .menue-einstellungen").screenshot({
      path: "test-results/belegung-einstellungen.png",
    });
    await page.locator("#menue button[data-aktion=padbelegung]").click();
    expect(await ausserhalb(page)).toEqual([]);
    await page.locator("#menue .menue-padbelegung").screenshot({
      path: "test-results/belegung-gamepad.png",
    });
  });
});

test.describe("Gamepad belegen (F01-S10/AK5, AK6)", () => {
  test.beforeEach(async ({ page }) => {
    await gamepadAttrappe(page);
  });

  test("ohne Gamepad meldet die Seite, wie es sich anmeldet", async ({ page }) => {
    await starteDirekt(page);
    await oeffneSeite(page, "padbelegung");
    await padplatz(page, "auf").click();
    await expect(meldung(page)).toContainText("Kein Gamepad erkannt");
    await expect(padplatz(page, "auf")).toHaveText("RT");
  });

  test("A taucht auf; Menü-Taste bricht ab; Hilfe nicht auf A; gespeichert", async ({
    page,
  }) => {
    await starteDirekt(page);
    await padAnschliessen(page);
    await oeffneSeite(page, "padbelegung");
    await padplatz(page, "auf").click();
    await expect(padplatz(page, "auf")).toHaveText("Taste am Gamepad drücken …");
    await padDruecken(page, PAD.a);
    await expect(padplatz(page, "auf")).toHaveText("A");
    // Das A hat im Menü nichts ausgelöst: Seite und Fokus bleiben.
    await expect(page.locator("#menue .menue-padbelegung")).toBeVisible();
    expect(JSON.parse((await gespeichert(page))!).gamepad.auf).toBe(PAD.a);
    // Menü-Taste bricht ab, das Menü bleibt offen.
    await padplatz(page, "ab").click();
    await padDruecken(page, PAD.menue);
    await expect(meldung(page)).toContainText("Abgebrochen");
    await expect(padplatz(page, "ab")).toHaveText("LT");
    await expect(page.locator("#menue")).toBeVisible();
    // Hilfe auf A ist gesperrt.
    await padplatz(page, "hilfe").click();
    await padDruecken(page, PAD.a);
    await expect(meldung(page)).toContainText("bedient die Menüs");
    await expect(padplatz(page, "hilfe")).toHaveText("Ansicht-Taste (links)");
    // Hilfe im Menü zeigt die neue Belegung.
    await expect(page.locator("#menue .belegung-gamepad")).toContainText("A / LT");
    // Im Spiel taucht A auf.
    await weiter(page);
    await haltenBis(
      page,
      () => padSetzen(page, { tasten: { [PAD.a]: 1 } }),
      () => padSetzen(page, {}),
      "y",
      1,
    );
  });

  test("Sticks tauschen: der rechte Stick bewegt, der linke lenkt den Blick", async ({
    page,
  }) => {
    await starteDirekt(page);
    await padAnschliessen(page);
    await oeffneSeite(page, "padbelegung");
    await page.locator("#menue input[name=sticksTauschen]").click();
    await expect(page.locator("#menue .belegung-gamepad")).toContainText("Rechter Stick");
    expect(JSON.parse((await gespeichert(page))!).gamepad.sticksTauschen).toBe(true);
    await weiter(page);
    // Rechter Stick vor: Perle nach −z.
    await haltenBis(
      page,
      () => padSetzen(page, { achsen: [0, 0, 0, -1] }),
      () => padSetzen(page, {}),
      "z",
      -1,
    );
    // Linker Stick nach rechts dreht den Blick.
    const gier = await page.evaluate(() => window.oxydmare.gier);
    await padSetzen(page, { achsen: [1, 0, 0, 0] });
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.gier), { timeout: WARTEZEIT })
      .toBeLessThan(gier - 0.3);
    await padSetzen(page, {});
  });

  test("mit dem Gamepad bedienbar: B führt von der Belegungsseite zurück in die Einstellungen", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    await padAnschliessen(page);
    await padDruecken(page, PAD.a);
    await expect.poll(() => pausiert(page)).toBe(false);
    await padDruecken(page, PAD.menue);
    await expect(page.locator("#menue")).toBeVisible();
    await page.locator("#menue button[data-aktion=einstellungen]").click();
    await page.locator("#menue button[data-aktion=padbelegung]").focus();
    await padDruecken(page, PAD.a);
    await expect(page.locator("#menue .menue-padbelegung")).toBeVisible();
    expect(await fokus(page)).toBe("padplatz");
    // A auf dem Platz, dann RB: abtauchen liegt auf RB... hier auftauchen.
    await padDruecken(page, PAD.a);
    await expect(padplatz(page, "auf")).toHaveText("Taste am Gamepad drücken …");
    await padDruecken(page, 5);
    await expect(padplatz(page, "auf")).toHaveText("RB");
    await padDruecken(page, PAD.b);
    await expect(page.locator("#menue .menue-einstellungen")).toBeVisible();
    expect(await fokus(page)).toBe("padbelegung");
  });
});

/** Standardbelegung der Tastatur als Rohdaten, wie sie gespeichert wird. */
const STANDARD_ROH = {
  vor: [
    { code: "KeyW", name: "W" },
    { code: "ArrowUp", name: "Pfeil ↑" },
  ],
  zurueck: [
    { code: "KeyS", name: "S" },
    { code: "ArrowDown", name: "Pfeil ↓" },
  ],
  links: [{ code: "KeyA", name: "A" }, null],
  rechts: [{ code: "KeyD", name: "D" }, null],
  auf: [
    { code: "Space", name: "Leertaste" },
    { code: "KeyR", name: "R" },
  ],
  ab: [
    { code: "Shift", name: "Umschalt" },
    { code: "KeyF", name: "F" },
  ],
  drehenLinks: [
    { code: "KeyQ", name: "Q" },
    { code: "ArrowLeft", name: "Pfeil ←" },
  ],
  drehenRechts: [
    { code: "KeyE", name: "E" },
    { code: "ArrowRight", name: "Pfeil →" },
  ],
  blickHeben: [
    { code: "KeyT", name: "T" },
    { code: "PageUp", name: "Bild ↑" },
  ],
  blickSenken: [
    { code: "KeyG", name: "G" },
    { code: "PageDown", name: "Bild ↓" },
  ],
};

/** Ein anderes Fenster schreibt `wert` unter `schluessel` und meldet es. */
async function andererTab(page: Page, schluessel: string, wert: object) {
  await page.evaluate(
    ([k, w]) => {
      localStorage.setItem(k, w);
      window.dispatchEvent(new StorageEvent("storage", { key: k }));
    },
    [schluessel, JSON.stringify(wert)] as const,
  );
}

test.describe("Befunde der Prüfung Phase 15 (T266)", () => {
  test.beforeEach(async ({ page }) => {
    await gamepadAttrappe(page);
  });

  test("M5: ein anderes Fenster ändert die Belegung; übernommen, eine Änderung hier bewahrt sie", async ({
    page,
  }) => {
    await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    // Das andere Fenster legt „vor“ auf I und meldet es über das Speicherereignis.
    const tasten = {
      ...STANDARD_ROH,
      vor: [{ code: "KeyI", name: "I" }, STANDARD_ROH.vor[1]],
    };
    await page.evaluate(
      ([k, wert]) => {
        localStorage.setItem(k, wert);
        window.dispatchEvent(new StorageEvent("storage", { key: k }));
      },
      [SCHLUESSEL, JSON.stringify({ tasten })] as const,
    );
    await expect(platz(page, "vor", 0)).toHaveText("I");
    await expect(page.locator("#menue .belegung-tastatur")).toContainText("I A S D");
    // Eine Änderung hier speichert beide Änderungen.
    await platz(page, "zurueck", 0).click();
    await page.keyboard.press("KeyK");
    const roh = JSON.parse((await gespeichert(page))!).tasten;
    expect(roh.vor[0].code).toBe("KeyI");
    expect(roh.zurueck[0].code).toBe("KeyK");
  });

  test("N3 und N10: Gamepad ohne Standardbelegung wird benannt; Plätze sind für Bildschirmleser beschriftet", async ({
    page,
  }) => {
    await starteDirekt(page);
    await padSetzen(page, { mapping: "" });
    await expect.poll(() => page.evaluate(() => window.oxydmareGamepad.fremd)).toBe(true);
    await oeffneSeite(page, "padbelegung");
    await expect(padplatz(page, "auf")).toHaveAttribute("aria-label", "auftauchen: RT");
    await expect(padplatz(page, "hilfe")).toHaveAttribute(
      "aria-label",
      "Hilfe zeigen: Ansicht-Taste (links)",
    );
    await padplatz(page, "auf").click();
    await expect(meldung(page)).toContainText("Belegung ist unbekannt");
  });

  test("dieselbe Fehlerklasse (M35): Fortschritt aus einem anderen Fenster bleibt beim nächsten Speichern erhalten", async ({
    page,
  }) => {
    await starteDirekt(page);
    const s = "oxydmare.fortschritt.v1";
    const anders = { geloest: [FOLGE[0]!.kennung], aktuell: FOLGE[1]!.kennung };
    await andererTab(page, s, anders);
    // Hier wird Kammer 1 gewählt; das speichert den Fortschritt.
    await page.keyboard.press("Escape");
    await page.locator("#menue button[data-aktion=kammerauswahl]").click();
    await page.locator(`#menue button[data-aktion=kammer][data-nr="0"]`).click();
    const f = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), s);
    expect(f.geloest).toEqual([FOLGE[0]!.kennung]);
  });

  test("dieselbe Fehlerklasse (M35): Einstellungen aus einem anderen Fenster bleiben bei einer Änderung hier erhalten", async ({
    page,
  }) => {
    await starteDirekt(page);
    const s = "oxydmare.einstellungen.v1";
    await andererTab(page, s, { achseUmkehren: true });
    await page.keyboard.press("Escape");
    await page.locator("#menue button[data-aktion=einstellungen]").click();
    await expect(page.locator("#menue input[name=achseUmkehren]")).toBeChecked();
    await page.locator("#menue input[name=klangAus]").check();
    const w = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), s);
    expect(w).toMatchObject({ achseUmkehren: true, klangAus: true });
  });

  test("N6: A zum Auftauchen belegt; ein Start mit A lässt die Perle nicht steigen", async ({
    page,
  }) => {
    await page.addInitScript(([k, wert]) => localStorage.setItem(k, wert), [
      SCHLUESSEL,
      JSON.stringify({ gamepad: { auf: 0, ab: 6, hilfe: 8, sticksTauschen: false } }),
    ] as const);
    await oeffneSpiel(page);
    await padAnschliessen(page);
    const y = (await pos(page)).y;
    // A drücken und halten: startet das Spiel.
    await padSetzen(page, { tasten: { [PAD.a]: 1 } });
    await expect.poll(() => pausiert(page)).toBe(false);
    await bilder(page, 30);
    expect((await pos(page)).y - y).toBeLessThan(0.05);
    // Losgelassen und erneut gedrückt taucht A auf.
    await padSetzen(page, {});
    await bilder(page, 2);
    await haltenBis(
      page,
      () => padSetzen(page, { tasten: { [PAD.a]: 1 } }),
      () => padSetzen(page, {}),
      "y",
      1,
    );
  });
});

// Tabelle der Bedienzustände vollständig (Befunde M1, M2 und N7 der Prüfung
// Phase 15, T267). Die Zuordnung jeder Zelle steht im Ergebnis von T267.

const WARTET = "Taste drücken …";
const PAD_WARTET = "Taste am Gamepad drücken …";

/** Verborgenes Fenster nachbilden, wie beim Wechsel des Tabs. */
async function verbergen(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "hidden");
  });
}

/** Fokus allein mit dem Steuerkreuz auf den Knopf `ziel` bringen. */
async function bisFokus(page: Page, ziel: string) {
  for (let i = 0; i < 40; i++) {
    const jetzt = await fokus(page);
    if (jetzt === ziel) return;
    // Die Knöpfe der Belegungsseiten stehen nebeneinander.
    await padDruecken(page, jetzt === "tasten" ? PAD.rechts : PAD.runter);
  }
  throw new Error(`Fokus erreicht ${ziel} nicht`);
}

test.describe("Bedienzustände der Belegungsseiten (T267)", () => {
  test.beforeEach(async ({ page }) => {
    await gamepadAttrappe(page);
  });

  test("Tastatur wartet: anderer Platz, rechte und mittlere Maustaste, Mausrad, Wiederholung einer gehaltenen Taste", async ({
    page,
  }) => {
    await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    await platz(page, "vor", 0).click();
    await platz(page, "rechts", 1).click();
    await expect(platz(page, "rechts", 1)).toHaveText(WARTET);
    await expect(platz(page, "vor", 0)).toHaveText("W");
    await platz(page, "links", 1).click({ button: "right" });
    await platz(page, "links", 1).click({ button: "middle" });
    await page.mouse.wheel(0, 300);
    await expect(platz(page, "rechts", 1)).toHaveText(WARTET);
    await expect(platz(page, "links", 1)).toHaveText("–");
    await page.keyboard.press("Escape");
    // K schon gehalten, dann Platz gewählt: die Wiederholung belegt nichts.
    await page.keyboard.down("KeyK");
    await platz(page, "rechts", 1).click();
    await page.keyboard.down("KeyK");
    await expect(platz(page, "rechts", 1)).toHaveText(WARTET);
    await page.keyboard.up("KeyK");
    await page.keyboard.press("KeyL");
    await expect(platz(page, "rechts", 1)).toHaveText("L");
  });

  test("Tastatur wartet: eine nach dem Belegen gehaltene Taste wirkt im Spiel erst nach erneutem Drücken", async ({
    page,
  }) => {
    await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    await platz(page, "vor", 0).click();
    await page.keyboard.down("KeyI");
    await expect(platz(page, "vor", 0)).toHaveText("I");
    await weiter(page);
    const z = (await pos(page)).z;
    await bilder(page, 20);
    expect(Math.abs((await pos(page)).z - z)).toBeLessThan(0.05);
    await page.keyboard.up("KeyI");
    await taste(page, "KeyI", "z", -1);
  });

  test("Tastatur wartet: Gamepad verbunden, andere Gamepad-Taste, B, Menü-Taste", async ({
    page,
  }) => {
    await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    await platz(page, "vor", 0).click();
    await padAnschliessen(page);
    await expect(platz(page, "vor", 0)).toHaveText(WARTET);
    expect(await page.evaluate(() => document.body.hasAttribute("data-gamepad"))).toBe(
      true,
    );
    // Steuerkreuz wie ohne Belegen; der Platz wartet weiter.
    await padDruecken(page, PAD.runter);
    await expect(platz(page, "vor", 0)).toHaveText(WARTET);
    await page.keyboard.press("KeyI");
    await expect(platz(page, "vor", 0)).toHaveText("I");
    // B: zurück in die Einstellungen, das Belegen endet.
    await platz(page, "zurueck", 0).click();
    await padDruecken(page, PAD.b);
    await expect(page.locator("#menue .menue-einstellungen")).toBeVisible();
    await page.keyboard.press("KeyK");
    await page.locator("#menue button[data-aktion=tasten]").click();
    await expect(platz(page, "zurueck", 0)).toHaveText("S");
    // Menü-Taste: das Menü schließt, das Belegen endet.
    await platz(page, "zurueck", 0).click();
    await padDruecken(page, PAD.menue);
    await expect.poll(() => pausiert(page)).toBe(false);
    await page.keyboard.press("KeyK");
    expect(JSON.parse((await gespeichert(page))!).tasten.zurueck[0].code).toBe("KeyS");
  });

  test("Tastatur wartet: Wahl mit der Eingabetaste, anderes Fenster, Standardbelegung, Fokusverlust, verborgenes Fenster; Escape ohne Platz", async ({
    page,
  }) => {
    await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    await expect(platz(page, "vor", 0)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(platz(page, "vor", 0)).toHaveText(WARTET);
    // Ein anderes Fenster ändert die Belegung: Anzeige neu, der Platz wartet weiter.
    const zurueck = [{ code: "KeyK", name: "K" }, STANDARD_ROH.zurueck[1]];
    await andererTab(page, SCHLUESSEL, { tasten: { ...STANDARD_ROH, zurueck } });
    await expect(platz(page, "zurueck", 0)).toHaveText("K");
    await expect(platz(page, "vor", 0)).toHaveText(WARTET);
    await page.locator("#menue button[data-aktion=tasten-standard]").click();
    await expect(platz(page, "vor", 0)).toHaveText("W");
    await expect(platz(page, "zurueck", 0)).toHaveText("S");
    await platz(page, "vor", 0).click();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect(platz(page, "vor", 0)).toHaveText("W");
    await platz(page, "vor", 0).click();
    await verbergen(page);
    await expect(platz(page, "vor", 0)).toHaveText("W");
    // Escape ohne wartenden Platz: die Seite bleibt, das Spiel steht.
    await page.keyboard.press("Escape");
    await expect(page.locator("#menue .menue-tasten")).toBeVisible();
    expect(await pausiert(page)).toBe(true);
  });

  test("Gamepad wartet: Tasten der Tastatur, halber Abzug, Klicks, Mausrad, B, Schalter, Standardbelegung, Escape, Fokusverlust, Trennen", async ({
    page,
  }) => {
    await starteDirekt(page);
    await padAnschliessen(page);
    await oeffneSeite(page, "padbelegung");
    await padplatz(page, "auf").click();
    for (const k of ["KeyI", "Delete", "ShiftLeft", "Tab"]) {
      await page.keyboard.press(k);
      await expect(padplatz(page, "auf")).toHaveText(PAD_WARTET);
    }
    await padSetzen(page, { tasten: { [PAD.lt]: 0.3 } });
    await bilder(page, 3);
    await expect(padplatz(page, "auf")).toHaveText(PAD_WARTET);
    await padSetzen(page, {});
    await padplatz(page, "ab").click();
    await expect(padplatz(page, "ab")).toHaveText(PAD_WARTET);
    await expect(padplatz(page, "auf")).toHaveText("RT");
    await padplatz(page, "hilfe").click({ button: "right" });
    await page.mouse.wheel(0, 300);
    await expect(padplatz(page, "ab")).toHaveText(PAD_WARTET);
    // B belegt B, die Seite bleibt.
    await padDruecken(page, PAD.b);
    await expect(padplatz(page, "ab")).toHaveText("B");
    await expect(page.locator("#menue .menue-padbelegung")).toBeVisible();
    // Schalter und Standardbelegung beenden ein Belegen.
    await padplatz(page, "auf").click();
    await page.locator("#menue input[name=sticksTauschen]").click();
    await expect(padplatz(page, "auf")).toHaveText("RT");
    await padplatz(page, "auf").click();
    await page.locator("#menue button[data-aktion=pad-standard]").click();
    await expect(padplatz(page, "auf")).toHaveText("RT");
    await expect(padplatz(page, "ab")).toHaveText("LT");
    await expect(page.locator("#menue input[name=sticksTauschen]")).not.toBeChecked();
    expect(await gespeichert(page)).toBeNull();
    // Escape bricht ab; Escape ohne wartenden Platz lässt die Seite stehen.
    await padplatz(page, "auf").click();
    await page.keyboard.press("Escape");
    await expect(meldung(page)).toContainText("Abgebrochen");
    await page.keyboard.press("Escape");
    await expect(page.locator("#menue .menue-padbelegung")).toBeVisible();
    // Fokusverlust und verborgenes Fenster beenden ein Belegen.
    await padplatz(page, "auf").click();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect(padplatz(page, "auf")).toHaveText("RT");
    await padplatz(page, "auf").click();
    await verbergen(page);
    await expect(padplatz(page, "auf")).toHaveText("RT");
    // Ein anderes Fenster ändert die Belegung: der Platz wartet weiter.
    await padplatz(page, "auf").click();
    await andererTab(page, SCHLUESSEL, {
      gamepad: { auf: 7, ab: 5, hilfe: 8, sticksTauschen: false },
    });
    await expect(padplatz(page, "ab")).toHaveText("RB");
    await expect(padplatz(page, "auf")).toHaveText(PAD_WARTET);
    // Trennen bricht ab.
    await padSetzen(page, { verbunden: false });
    await expect(meldung(page)).toContainText("Abgebrochen");
    await expect(padplatz(page, "auf")).toHaveText("RT");
  });

  test("Hilfe-Einblendung zeigt nach einer Änderung die neue Belegung (AK7)", async ({
    page,
  }) => {
    await starteDirekt(page);
    await oeffneSeite(page, "tasten");
    await platz(page, "vor", 0).click();
    await page.keyboard.press("KeyI");
    await weiter(page);
    await page.keyboard.press("KeyH");
    await expect(page.locator("#hilfe .belegung-tastatur")).toContainText("I A S D");
  });

  test("allein mit dem Gamepad: vom Spiel über Menü und Einstellungen zur Gamepad-Seite (AK6)", async ({
    page,
  }) => {
    await oeffneSpiel(page);
    await padAnschliessen(page);
    await padDruecken(page, PAD.a);
    await expect.poll(() => pausiert(page)).toBe(false);
    await padDruecken(page, PAD.menue);
    await expect(page.locator("#menue")).toBeVisible();
    await bisFokus(page, "einstellungen");
    await padDruecken(page, PAD.a);
    await expect(page.locator("#menue .menue-einstellungen")).toBeVisible();
    await bisFokus(page, "padbelegung");
    await padDruecken(page, PAD.a);
    await expect(page.locator("#menue .menue-padbelegung")).toBeVisible();
    expect(await fokus(page)).toBe("padplatz");
  });
});
