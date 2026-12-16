import { expect, test, type Page } from "./testbasis";
import { bilder, starteDirekt } from "./hilfen";

// Bauen mit der Maus (F07-S04/AK1, AK2, AK5, AK6; Spike S2 in T229). Je
// Zelle der Tabelle „Bedienzustände des Editors“ im Editorkonzept ein Test
// (M45). Die Bau-Kamera wird fest gestellt, damit die Ziele links vom
// Werkstattfeld im Bild liegen; ein Ziel unter dem Feld bricht den Test ab.

const knopf = (aktion: string) => `button[data-aktion=${aktion}]`;
const text = (page: Page) => page.locator("#werkstatt textarea");
const meldung = (page: Page) => page.locator("#werkstatt .werkstatt-meldung");
type P3 = [number, number, number];

async function neueKammer(page: Page) {
  const { fehler } = await starteDirekt(page);
  await page.keyboard.press("Escape");
  await page.locator(`#menue ${knopf("eigene")}`).click();
  await page.locator(`#menue ${knopf("eigene-neu")}`).click();
  await expect(page.locator("#werkstatt")).toBeVisible();
  // Blick schräg von oben auf die linke Hälfte der Kammer.
  await page.evaluate(() => {
    const k = window.oxydmare.bauKamera!;
    k.pos = { x: -2, y: 5, z: 4 };
    k.gier = 0;
    k.neigung = -50;
  });
  await bilder(page, 2);
  // Fokus aus dem Textfeld, damit Tasten den Raum erreichen.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  return fehler;
}

/** Bildpunkt eines Orts im Raum; er muss links vom Werkstattfeld liegen. */
async function bildpunkt(page: Page, p: P3) {
  const n = await page.evaluate((p) => {
    const k = window.oxydmare.g.kamera;
    k.updateMatrixWorld();
    const v = k.position.clone().set(p[0], p[1], p[2]).project(k);
    return { x: v.x, y: v.y };
  }, p);
  const b = (await page.locator("#leinwand").boundingBox())!;
  const feld = (await page.locator("#werkstatt").boundingBox())!;
  const x = b.x + ((n.x + 1) / 2) * b.width;
  const y = b.y + ((1 - n.y) / 2) * b.height;
  expect(x, "Ziel liegt unter dem Werkstattfeld").toBeLessThan(feld.x - 5);
  return { x, y };
}

const zeige = async (page: Page, p: P3) => {
  const q = await bildpunkt(page, p);
  await page.mouse.move(q.x, q.y);
};
const klicke = async (page: Page, p: P3) => {
  const q = await bildpunkt(page, p);
  await page.mouse.click(q.x, q.y);
};
const roh = async (page: Page) =>
  JSON.parse(await text(page).inputValue()) as {
    muscheln: { auf?: number[] }[];
    hindernisse: number[][];
  };
const mitte = (page: Page, welche: "auswahl" | "vorschau") =>
  page.evaluate((w) => {
    const o = window.oxydmare[w].ort;
    return o
      ? [(o.min.x + o.max.x) / 2, (o.min.y + o.max.y) / 2, (o.min.z + o.max.z) / 2]
      : null;
  }, welche);
const gedrueckt = (page: Page, w: string) =>
  page.locator(`#werkstatt ${knopf(`werkzeug-${w}`)}`).getAttribute("aria-pressed");
const werkstattZustand = (page: Page) =>
  page.evaluate(() => window.oxydmareSteuerung.werkstatt);

test.describe("Editor: Elementwerkzeug (F07-S04/AK1)", () => {
  test("Muschel: Vorschau folgt dem Zeiger, Klick setzt, die neue Muschel ist gewählt", async ({
    page,
  }) => {
    const fehler = await neueKammer(page);
    await page.keyboard.press("Digit2");
    expect(await gedrueckt(page, "muschel")).toBe("true");
    expect(await gedrueckt(page, "waehlen")).toBe("false");
    await zeige(page, [-2, 0, 0]);
    expect(await mitte(page, "vorschau")).toEqual([-2, 0, 0]);
    await zeige(page, [-3, 0, 1]);
    expect(await mitte(page, "vorschau")).toEqual([-3, 0, 1]);
    await klicke(page, [-2, 0, 0]);
    expect((await roh(page)).muscheln).toHaveLength(3);
    expect(await mitte(page, "auswahl")).toEqual([-2, 0, 0]);
    // Ungerade Zahl: Die Werkstatt meldet es wie beim Tippen.
    await expect(meldung(page)).not.toBeEmpty();
    await klicke(page, [-3, 0, 1]);
    expect((await roh(page)).muscheln[3]).toEqual({ auf: [-3, 0, 1] });
    await expect(meldung(page)).toBeEmpty();
    expect(await page.evaluate(() => window.oxydmare.kammer.muscheln!.length)).toBe(4);
    expect(fehler).toEqual([]);
  });

  test("Block: Klick setzt einen Block auf den Boden, der Raum zeigt ihn sofort", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit3");
    await klicke(page, [-2, 0, 0]);
    expect((await roh(page)).hindernisse).toEqual([[-3, 0, -1, -1, 2, 1]]);
    expect(await page.evaluate(() => window.oxydmare.kammer.hindernisse.length)).toBe(1);
  });

  test("Werkzeug wechseln: „Wählen“ blendet die Vorschau aus; Escape kehrt zu „Wählen“ zurück und hebt die Auswahl auf", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit2");
    await zeige(page, [-2, 0, 0]);
    expect(await mitte(page, "vorschau")).not.toBeNull();
    await page.keyboard.press("Digit1");
    expect(await mitte(page, "vorschau")).toBeNull();
    await zeige(page, [-2, 0, 0.5]);
    expect(await mitte(page, "vorschau")).toBeNull();
    await page.keyboard.press("Digit2");
    await klicke(page, [-2, 0, 0]);
    expect(await mitte(page, "auswahl")).not.toBeNull();
    await page.keyboard.press("Escape");
    expect(await gedrueckt(page, "waehlen")).toBe("true");
    expect(await mitte(page, "auswahl")).toBeNull();
    await expect(page.locator("#werkstatt")).toBeVisible();
  });

  test("Elementwerkzeug, P: Probe ohne Vorschau, zurück im Bauen wieder Werkzeug und Auswahl", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit2");
    await zeige(page, [-2, 0, 0]);
    await page.keyboard.press("KeyP");
    expect(await werkstattZustand(page)).toBe("probe");
    expect(await mitte(page, "vorschau")).toBeNull();
    await page.keyboard.press("KeyP");
    expect(await werkstattZustand(page)).toBe("bauen");
    expect(await gedrueckt(page, "muschel")).toBe("true");
  });

  test("Tasten 4 bis 8: Glocke, Strömung, Tor, Schalter, Wechselschalter; Tor mit Schalter erscheint im Raum (T230)", async ({
    page,
  }) => {
    const fehler = await neueKammer(page);
    for (const [taste, w] of [
      ["Digit4", "glocke"],
      ["Digit5", "stroemung"],
      ["Digit6", "tor"],
      ["Digit7", "schalter"],
      ["Digit8", "wechselschalter"],
    ] as const) {
      await page.keyboard.press(taste);
      expect(await gedrueckt(page, w)).toBe("true");
    }
    // Glocke nur auf dem Boden: an der Wand keine Vorschau.
    await page.keyboard.press("Digit4");
    await zeige(page, [-6, 2, 0]);
    expect(await mitte(page, "vorschau")).toBeNull();
    await zeige(page, [-2, 0, 0]);
    expect(await mitte(page, "vorschau")).toEqual([-2, 0, 0]);
    // Tor quer zum Blick, dann ein Schalter dazu.
    await page.keyboard.press("Digit6");
    await klicke(page, [-2, 0, -1]);
    await expect(meldung(page)).not.toBeEmpty();
    await page.keyboard.press("Digit7");
    await klicke(page, [-3, 0, 1.5]);
    await expect(meldung(page)).toBeEmpty();
    const k = await page.evaluate(() => ({
      tore: window.oxydmare.kammer.tore!.length,
      schalter: window.oxydmare.kammer.schalter!.length,
    }));
    expect(k).toEqual({ tore: 1, schalter: 1 });
    expect(fehler).toEqual([]);
  });
});

test.describe("Editor: Elemente der späteren Kapitel (F07-S04/AK1, T231)", () => {
  test("Wirbel, Leuchtstein, Sockel und Dunkelzone über die Knöpfe der Leiste; der Raum zeigt sie", async ({
    page,
  }) => {
    const fehler = await neueKammer(page);
    const werkzeug = (w: string) =>
      page.locator(`#werkstatt ${knopf(`werkzeug-${w}`)}`).click();
    await werkzeug("wirbel");
    await klicke(page, [-2, 0, 0]);
    // Plätze mit den Abständen des Kammerformats: Stein und Sockel mindestens
    // 2,5 auseinander, der Sockel außerhalb des Auslöseabstands der Muschel.
    await werkzeug("stein");
    await klicke(page, [-3, 0, 3]);
    await werkzeug("sockel");
    await klicke(page, [-4, 0, -0.5]);
    await werkzeug("dunkelzone");
    await klicke(page, [-4, 0, -3]);
    await expect(meldung(page)).toHaveText("");
    const k = await page.evaluate(() => {
      const k = window.oxydmare.kammer;
      return {
        wirbel: k.wirbel?.length,
        steine: k.steine?.length,
        sockel: k.sockel?.length,
        dunkelzone: !!k.dunkelzone,
      };
    });
    expect(k).toEqual({ wirbel: 1, steine: 1, sockel: 1, dunkelzone: true });
    // Taste 9 wählt die Röhre; sie setzt sich nur auf einen Boden.
    await page.keyboard.press("Digit9");
    expect(await gedrueckt(page, "roehre")).toBe("true");
    await zeige(page, [-6, 2, 0]);
    expect(await mitte(page, "vorschau")).toBeNull();
    expect(fehler).toEqual([]);
  });
});

// Verbinden (F07-S04/AK3, T233): je Zelle der Zeile „Verbinden“ in der
// Tabelle der Bedienzustände ein Test (M45).
test.describe("Editor: Verbinden (F07-S04/AK3)", () => {
  const TOR_A: P3 = [-2, 1.5, -1];
  const TOR_B: P3 = [-5, 1.5, -1];
  const SCHALTER: P3 = [-3, 0, 1.5];
  const verbindenKnopf = (page: Page) =>
    page.locator(`#werkstatt ${knopf("werkstatt-verbinden")}`);
  const verbindet = async (page: Page) =>
    (await verbindenKnopf(page).getAttribute("aria-pressed")) === "true";
  const linien = (page: Page) => page.evaluate(() => window.oxydmare.verbindungen.anzahl);
  const schalter = async (page: Page) =>
    (JSON.parse(await text(page).inputValue()) as { schalter: unknown[] }).schalter[0];

  /** Zwei Tore und ein Schalter, der dem zuletzt gesetzten Tor gilt; der Schalter ist gewählt. */
  async function aufbau(page: Page, werkzeug = "Digit7") {
    const fehler = await neueKammer(page);
    await page.keyboard.press("Digit6");
    await klicke(page, [TOR_A[0], 0, TOR_A[2]]);
    await klicke(page, [TOR_B[0], 0, TOR_B[2]]);
    await page.keyboard.press(werkzeug);
    await klicke(page, SCHALTER);
    await page.keyboard.press("Digit1");
    return fehler;
  }

  test("V ohne verbindbare Auswahl wirkt nicht, der Knopf ist gesperrt", async ({
    page,
  }) => {
    await neueKammer(page);
    await expect(verbindenKnopf(page)).toBeDisabled();
    await page.keyboard.press("KeyV");
    expect(await verbindet(page)).toBe(false);
    await klicke(page, [-3, 0, -3]);
    await expect(verbindenKnopf(page)).toBeDisabled();
  });

  test("Klick auf ein Tor verbindet, die Linie folgt; das Verbinden endet, die Auswahl bleibt", async ({
    page,
  }) => {
    const fehler = await aufbau(page);
    expect(await schalter(page)).toEqual({ auf: [-3, 0, 1.5], tor: 1 });
    expect(await linien(page)).toBe(1);
    await page.keyboard.press("KeyV");
    expect(await verbindet(page)).toBe(true);
    await klicke(page, TOR_A);
    expect(await schalter(page)).toEqual({ auf: [-3, 0, 1.5], tor: 0 });
    expect(await verbindet(page)).toBe(false);
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, 1.5]);
    expect(await linien(page)).toBe(1);
    expect(fehler).toEqual([]);
  });

  test("Klick neben ein Tor beendet das Verbinden ohne Änderung", async ({ page }) => {
    await aufbau(page);
    await verbindenKnopf(page).click();
    expect(await verbindet(page)).toBe(true);
    const vorher = await text(page).inputValue();
    await klicke(page, [-2, 0, 2]);
    expect(await verbindet(page)).toBe(false);
    expect(await text(page).inputValue()).toBe(vorher);
  });

  test("Escape beendet das Verbinden und lässt die Auswahl; Ziffer und P beenden es ebenso", async ({
    page,
  }) => {
    await aufbau(page);
    await page.keyboard.press("KeyV");
    await page.keyboard.press("Escape");
    expect(await verbindet(page)).toBe(false);
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, 1.5]);
    await page.keyboard.press("KeyV");
    await page.keyboard.press("Digit2");
    expect(await verbindet(page)).toBe(false);
    await page.keyboard.press("Digit1");
    // P mit fehlerhafter Kammer (Tor A ohne Öffner): keine Probe (T245), das
    // Verbinden endet trotzdem.
    await page.keyboard.press("KeyV");
    await page.keyboard.press("KeyP");
    expect(await werkstattZustand(page)).toBe("bauen");
    expect(await verbindet(page)).toBe(false);
    // Tor A löschen: Die Kammer ist fehlerfrei, P startet die Probe.
    await klicke(page, TOR_A);
    await page.keyboard.press("Delete");
    await expect(meldung(page)).toBeEmpty();
    await klicke(page, SCHALTER);
    await page.keyboard.press("KeyV");
    await page.keyboard.press("KeyP");
    expect(await werkstattZustand(page)).toBe("probe");
    // In der Probe keine Linien, zurück im Bauen wieder.
    expect(await linien(page)).toBe(0);
    await page.keyboard.press("KeyP");
    expect(await verbindet(page)).toBe(false);
    expect(await linien(page)).toBe(1);
  });

  test("Pfeile verschieben die Quelle weiter; Entf löscht sie und beendet das Verbinden", async ({
    page,
  }) => {
    await aufbau(page);
    await page.keyboard.press("KeyV");
    await page.keyboard.press("ArrowLeft");
    expect(await verbindet(page)).toBe(true);
    expect(await schalter(page)).toEqual({ auf: [-3.5, 0, 1.5], tor: 1 });
    await page.keyboard.press("Delete");
    expect(await verbindet(page)).toBe(false);
    await expect(verbindenKnopf(page)).toBeDisabled();
  });

  test("Wechselschalter: ein weiteres Tor kommt hinzu, zwei Linien; erneut angeklickt fällt es weg", async ({
    page,
  }) => {
    await aufbau(page, "Digit8");
    expect(await schalter(page)).toEqual({ auf: [-3, 0, 1.5], wechselt: [1] });
    await page.keyboard.press("KeyV");
    await klicke(page, TOR_A);
    expect(await schalter(page)).toEqual({ auf: [-3, 0, 1.5], wechselt: [1, 0] });
    expect(await linien(page)).toBe(2);
    await page.keyboard.press("KeyV");
    await klicke(page, TOR_A);
    expect(await schalter(page)).toEqual({ auf: [-3, 0, 1.5], wechselt: [1] });
  });
});

// Eigenschaftsfeld (F07-S04/AK4, T234).
test.describe("Editor: Eigenschaftsfeld (F07-S04/AK4)", () => {
  const feld = (page: Page, s: string) => page.locator(`#werkstatt [data-feld=${s}]`);
  const stroemung = async (page: Page) =>
    (
      JSON.parse(await text(page).inputValue()) as {
        stroemungen: { richtung: number[]; staerke: number }[];
      }
    ).stroemungen[0]!;

  test("Strömung: Stärke über der Grenze wird begrenzt, Richtung aus der Auswahl; der Text folgt, Strg + Z nimmt zurück", async ({
    page,
  }) => {
    const fehler = await neueKammer(page);
    await expect(page.locator("#werkstatt .werkstatt-eigenschaften")).toBeHidden();
    await page.keyboard.press("Digit5");
    await klicke(page, [-2, 0, 0]);
    await expect(page.locator("#werkstatt .werkstatt-eigenschaften")).toBeVisible();
    await expect(feld(page, "staerke")).toHaveValue("3");
    await feld(page, "staerke").fill("99");
    // Ziffern im Zahlenfeld wechseln kein Werkzeug.
    expect(await gedrueckt(page, "stroemung")).toBe("true");
    await feld(page, "staerke").press("Enter");
    await feld(page, "staerke").blur();
    expect((await stroemung(page)).staerke).toBe(15);
    await expect(feld(page, "staerke")).toHaveValue("15");
    await feld(page, "richtung").selectOption({ label: "+x" });
    expect((await stroemung(page)).richtung).toEqual([1, 0, 0]);
    expect(
      await page.evaluate(() => window.oxydmare.kammer.stroemungen![0]!.richtung.x),
    ).toBe(1);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Control+KeyZ");
    expect((await stroemung(page)).richtung).toEqual([0, 0, -1]);
    await expect(feld(page, "richtung")).toHaveValue("5");
    expect(fehler).toEqual([]);
  });

  test("Muschel: Glocke an- und ausschalten; ohne Auswahl ist das Feld verborgen", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    await feld(page, "glocke").check();
    const muschel = async () =>
      (JSON.parse(await text(page).inputValue()) as { muscheln: unknown[] }).muscheln[0];
    expect(await muschel()).toEqual({ auf: [-3, 0, -3], glocke: true });
    await feld(page, "glocke").uncheck();
    expect(await muschel()).toEqual({ auf: [-3, 0, -3] });
    // Das erste Escape verlässt das Kontrollkästchen (T246, Befund N2), das
    // zweite hebt die Auswahl auf.
    await page.keyboard.press("Escape");
    await expect(page.locator("#werkstatt .werkstatt-eigenschaften")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#werkstatt .werkstatt-eigenschaften")).toBeHidden();
  });

  test("Tastatur: Pfeile in der Auswahlliste wählen eine Richtung und verschieben nichts; Escape verlässt das Feld", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit5");
    await klicke(page, [-2, 0, 0]);
    const vorher = (await stroemung(page)).richtung;
    await feld(page, "richtung").focus();
    await page.keyboard.press("ArrowUp");
    const t = JSON.parse(await text(page).inputValue()) as {
      stroemungen: { bereich: number[] }[];
    };
    expect(t.stroemungen[0]!.bereich).toEqual([-3, 0, -1, -1, 2, 1]);
    expect((await stroemung(page)).richtung).not.toEqual(vorher);
    await page.keyboard.press("Escape");
    await expect(page.locator("#werkstatt")).toBeVisible();
    expect(await mitte(page, "auswahl")).not.toBeNull();
  });
});

// Formen und Raster (F07-S04/AK2, T232).
test.describe("Editor: Formen und Raster (F07-S04/AK2)", () => {
  const block = async (page: Page) => (await roh(page)).hindernisse[0];
  /** Block bei x −3 bis −1, z −1 bis 1 über den Text, danach gewählt. */
  async function mitBlock(page: Page) {
    const fehler = await neueKammer(page);
    const t = await text(page).inputValue();
    await text(page).fill(
      t.replace('"hindernisse": []', '"hindernisse": [[-3, 0, -1, -1, 2, 1]]'),
    );
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.kammer.hindernisse.length))
      .toBe(1);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await klicke(page, [-2, 2, 0]);
    expect(await mitte(page, "auswahl")).toEqual([-2, 1, 0]);
    return fehler;
  }

  test("Umschalt + Pfeile formen die Seite in Blickrichtung, Bild auf die obere", async ({
    page,
  }) => {
    const fehler = await mitBlock(page);
    await page.keyboard.press("Shift+ArrowRight");
    expect(await block(page)).toEqual([-3, 0, -1, -0.5, 2, 1]);
    await page.keyboard.press("Shift+ArrowLeft");
    await page.keyboard.press("Shift+ArrowLeft");
    expect(await block(page)).toEqual([-3, 0, -1, -1.5, 2, 1]);
    await page.keyboard.press("Shift+ArrowUp");
    expect(await block(page)).toEqual([-3, 0, -1.5, -1.5, 2, 1]);
    await page.keyboard.press("Shift+PageUp");
    expect(await block(page)).toEqual([-3, 0, -1.5, -1.5, 2.5, 1]);
    expect(fehler).toEqual([]);
  });

  test("Umschalt + Pfeil an einem Element ohne Quader verschiebt es wie ohne Umschalt", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    await page.keyboard.press("Shift+ArrowLeft");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3.5, 0, -3] });
  });

  test("Umschalt + Ziehen formt an der gegriffenen Ecke; ohne Umschalt verschiebt sich der Block", async ({
    page,
  }) => {
    await mitBlock(page);
    // Ecke hinten links (x min, z min) greifen und nach außen ziehen.
    const a = await bildpunkt(page, [-2.8, 2, -0.8]);
    const b = await bildpunkt(page, [-3.8, 2, -1.8]);
    await page.keyboard.down("Shift");
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up("Shift");
    expect(await block(page)).toEqual([-4, 0, -2, -1, 2, 1]);
    // Ohne Umschalt verschiebt ein Zug den ganzen Block.
    const c = await bildpunkt(page, [-2, 2, 0]);
    const d = await bildpunkt(page, [-2.5, 2, 0.5]);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(d.x, d.y, { steps: 5 });
    await page.mouse.up();
    expect(await block(page)).toEqual([-4.5, 0, -1.5, -1.5, 2, 1.5]);
  });

  test("Formen: Escape hebt Formen und Auswahl auf, Fensterwechsel beendet es, P probt den geformten Stand", async ({
    page,
  }) => {
    await mitBlock(page);
    const a = await bildpunkt(page, [-2.8, 2, -0.8]);
    const b = await bildpunkt(page, [-3.8, 2, -1.8]);
    const c = await bildpunkt(page, [-3.3, 2, -1.3]);
    // Escape mitten im Formen.
    await page.keyboard.down("Shift");
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.keyboard.up("Shift");
    await page.keyboard.press("Escape");
    expect(await mitte(page, "auswahl")).toBeNull();
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await page.mouse.up();
    expect(await block(page)).toEqual([-4, 0, -2, -1, 2, 1]);
    // Fensterwechsel mitten im Formen, dann P. Geformt wird nur in x: In z
    // käme der Block der Muschel bei z −3 zu nah, die Kammer würde ungültig,
    // und die Probe nähme zu Recht den letzten gültigen Stand.
    await klicke(page, [-2, 2, 0]);
    const d = await bildpunkt(page, [-3.8, 2, 0.8]);
    const f = await bildpunkt(page, [-4.3, 2, 0.8]);
    await page.keyboard.down("Shift");
    await page.mouse.move(d.x, d.y);
    await page.mouse.down();
    await page.mouse.move(f.x, f.y, { steps: 5 });
    await page.keyboard.up("Shift");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await page.mouse.up();
    expect(await block(page)).toEqual([-4.5, 0, -2, -1, 2, 1]);
    await page.keyboard.press("KeyP");
    const h = await page.evaluate(() => window.oxydmare.kammer.hindernisse[0]!.min.x);
    expect(h).toBe(-4.5);
  });

  test("G schaltet das Raster aus: Schritte von 0,1, Knopf zeigt den Zustand; G schaltet es wieder an", async ({
    page,
  }) => {
    await mitBlock(page);
    const rasterKnopf = page.locator(`#werkstatt ${knopf("werkstatt-raster")}`);
    await expect(rasterKnopf).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("KeyG");
    await expect(rasterKnopf).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("ArrowRight");
    expect(await block(page)).toEqual([-2.9, 0, -1, -0.9, 2, 1]);
    await page.keyboard.press("Shift+ArrowRight");
    expect(await block(page)).toEqual([-2.9, 0, -1, -0.8, 2, 1]);
    await rasterKnopf.click();
    await expect(rasterKnopf).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("ArrowRight");
    // Neben dem Raster führt der erste Schritt auf die nächste Rasterlinie
    // (T249, Befund N5); vorher rückte der Block um 0,5 auf −2,4.
    expect(await block(page)).toEqual([-2.5, 0, -1, -0.4, 2, 1]);
  });
});

test.describe("Editor: Wählen (F07-S04/AK2)", () => {
  test("Klick wählt die Muschel; Klick ins Leere hebt die Auswahl auf", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, -3]);
    await klicke(page, [-2, 0, 0]);
    expect(await mitte(page, "auswahl")).toBeNull();
    // Ohne Auswahl wirken Pfeile und Entf nicht.
    const vorher = await text(page).inputValue();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Delete");
    expect(await text(page).inputValue()).toBe(vorher);
  });

  test("Pfeiltasten verschieben im Raster bezogen auf den Blick, Bild auf hebt an", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    await page.keyboard.press("ArrowLeft");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3.5, 0, -3] });
    await page.keyboard.press("ArrowUp");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3.5, 0, -3.5] });
    expect(await mitte(page, "auswahl")).toEqual([-3.5, 0, -3.5]);
    await page.keyboard.press("PageUp");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3.5, 0.5, -3.5] });
    // Blick nach −x gedreht: „vor“ ist jetzt −x.
    await page.evaluate(() => (window.oxydmare.bauKamera!.gier = Math.PI / 2));
    await page.keyboard.press("ArrowUp");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-4, 0.5, -3.5] });
  });

  test("Entf löscht das gewählte Element und hebt die Auswahl auf", async ({ page }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    await page.keyboard.press("Delete");
    expect((await roh(page)).muscheln).toEqual([{ auf: [3, 0, -3] }]);
    expect(await mitte(page, "auswahl")).toBeNull();
  });

  test("Werkzeugwechsel lässt die Auswahl stehen; Escape hebt sie auf, ein zweites Escape verlässt die Werkstatt", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    await page.keyboard.press("Digit3");
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, -3]);
    await page.keyboard.press("Digit1");
    await page.keyboard.press("Escape");
    expect(await mitte(page, "auswahl")).toBeNull();
    await expect(page.locator("#werkstatt")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#werkstatt")).toBeHidden();
  });

  test("P nach einem Pfeilschritt: Probe mit dem verschobenen Stand, ohne Auswahl; zurück im Bauen ist sie wieder da", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    await page.keyboard.press("ArrowLeft");
    // Sofort, ohne die Lesepause abzuwarten.
    await page.keyboard.press("KeyP");
    expect(await werkstattZustand(page)).toBe("probe");
    const x = await page.evaluate(() => window.oxydmare.kammer.muscheln![0]!.pos.x);
    expect(x).toBeCloseTo(-3.5);
    expect(await mitte(page, "auswahl")).toBeNull();
    await page.keyboard.press("KeyP");
    expect(await mitte(page, "auswahl")).toEqual([-3.5, 0, -3]);
  });

  test("Getippter Text, der das gewählte Element entfernt, hebt die Auswahl auf; unlesbarer Text nicht", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    const t = await text(page).inputValue();
    await text(page).fill(t.slice(0, -2));
    await expect(meldung(page)).not.toBeEmpty();
    await text(page).fill(t);
    await expect(meldung(page)).toBeEmpty();
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, -3]);
    await text(page).fill(
      t.replace(/"muscheln": \[[\s\S]*?\]\s*\}\s*\]/, '"muscheln": []'),
    );
    await expect(meldung(page)).not.toBeEmpty();
    expect(await mitte(page, "auswahl")).toBeNull();
  });
});

test.describe("Editor: Ziehen (F07-S04/AK2)", () => {
  test("Muschel wandert über den Boden und auf die Wand; der Raum folgt beim Loslassen sofort", async ({
    page,
  }) => {
    await neueKammer(page);
    const a = await bildpunkt(page, [-3, 0, -3]);
    const b = await bildpunkt(page, [-2, 0, 0]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-2, 0, 0] });
    await page.mouse.up();
    const pos = await page.evaluate(() => window.oxydmare.kammer.muscheln![0]!.pos);
    expect([pos.x, pos.z]).toEqual([-2, 0]);
    // Weiter auf die linke Wand: Die Muschel sitzt dann an der Wand.
    const c = await bildpunkt(page, [-2, 0, 0]);
    const w = await bildpunkt(page, [-6, 2, -1]);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(w.x, w.y, { steps: 5 });
    await page.mouse.up();
    expect((await roh(page)).muscheln[0]).toEqual({
      wand: [-6, 2, -1],
      richtung: [1, 0, 0],
    });
  });

  test("Block gleitet waagrecht im Raster", async ({ page }) => {
    await neueKammer(page);
    const t = await text(page).inputValue();
    await text(page).fill(
      t.replace('"hindernisse": []', '"hindernisse": [[-3, 0, -1, -1, 2, 1]]'),
    );
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.kammer.hindernisse.length))
      .toBe(1);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const a = await bildpunkt(page, [-2, 2, 0]);
    const b = await bildpunkt(page, [-3, 2, 1]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.mouse.up();
    expect((await roh(page)).hindernisse).toEqual([[-4, 0, 0, -2, 2, 2]]);
  });

  test("Escape während des Ziehens hebt Ziehen und Auswahl auf; der gezogene Stand bleibt", async ({
    page,
  }) => {
    await neueKammer(page);
    const a = await bildpunkt(page, [-3, 0, -3]);
    const b = await bildpunkt(page, [-2, 0, 0]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.keyboard.press("Escape");
    expect(await mitte(page, "auswahl")).toBeNull();
    const c = await bildpunkt(page, [-3, 0, 1]);
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await page.mouse.up();
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-2, 0, 0] });
    await expect(page.locator("#werkstatt")).toBeVisible();
  });

  test("Fensterwechsel beendet das Ziehen; P während des Ziehens probt den gezogenen Stand", async ({
    page,
  }) => {
    await neueKammer(page);
    const a = await bildpunkt(page, [-3, 0, -3]);
    const b = await bildpunkt(page, [-2, 0, 0]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    const c = await bildpunkt(page, [-3, 0, 1]);
    await page.mouse.move(c.x, c.y, { steps: 3 });
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-2, 0, 0] });
    await page.mouse.up();
    // Zweiter Zug, mitten im Ziehen P.
    const d = await bildpunkt(page, [-2, 0, 0]);
    await page.mouse.move(d.x, d.y);
    await page.mouse.down();
    await page.mouse.move(c.x, c.y, { steps: 5 });
    await page.keyboard.press("KeyP");
    expect(await werkstattZustand(page)).toBe("probe");
    const pos = await page.evaluate(() => window.oxydmare.kammer.muscheln![0]!.pos);
    expect([pos.x, pos.z]).toEqual([-3, 1]);
    await page.mouse.up();
  });
});

test.describe("Editor: Tastatur und Schutz (F07-S04/AK6)", () => {
  test("Werkzeuge mit Tab und Eingabetaste erreichbar; Ziffern im Textfeld sind Text", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.locator(`#werkstatt ${knopf("werkzeug-block")}`).focus();
    await page.keyboard.press("Enter");
    expect(await gedrueckt(page, "block")).toBe("true");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    expect(await gedrueckt(page, "muschel")).toBe("true");
    await text(page).focus();
    await page.keyboard.press("Digit1");
    expect(await gedrueckt(page, "muschel")).toBe("true");
  });

  test("Koordinaten mit Achsennamen; gesperrte Knöpfe sind blass und gestrichelt (T242)", async ({
    page,
  }) => {
    await neueKammer(page);
    // Randwerte: negative Zahl mit Dezimalkomma, Null.
    await zeige(page, [-2.7, 0, 1]);
    await expect(page.locator("#werkstatt .werkstatt-koordinaten")).toHaveText(
      "Unter dem Zeiger: x -2,7 · y 0 · z 1",
    );
    const stil = (aktion: string) =>
      page
        .locator(`#werkstatt ${knopf(aktion)}`)
        .evaluate((b) => [getComputedStyle(b).borderStyle, getComputedStyle(b).opacity]);
    expect(await stil("werkstatt-wiederholen")).toEqual(["dashed", "0.45"]);
    expect(await stil("werkstatt-probe")).toEqual(["solid", "1"]);
  });

  test("Hat ein anderes Fenster die Kammer geändert, wirken die Werkzeuge nicht", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.evaluate(() => {
      const s = "oxydmare.eigene.v1";
      const b = JSON.parse(localStorage.getItem(s)!) as {
        stand: number;
        kammern: { text: string }[];
      };
      b.kammern[0]!.text = b.kammern[0]!.text.replace(
        '"hindernisse": []',
        '"hindernisse": [[1, 0, 1, 2, 1, 2]]',
      );
      localStorage.setItem(s, JSON.stringify({ ...b, stand: b.stand + 1 }));
      window.dispatchEvent(new StorageEvent("storage", { key: s }));
    });
    await expect(page.locator("#werkstatt .werkstatt-zustand")).toContainText(
      "anderen Fenster",
    );
    const vorher = await text(page).inputValue();
    await page.keyboard.press("Digit2");
    await klicke(page, [-2, 0, 0]);
    expect(await text(page).inputValue()).toBe(vorher);
  });

  test("Dauerlast: 60 Handlungen hintereinander, danach gültiger Text und Raum ohne Fehler", async ({
    page,
  }) => {
    const fehler = await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press(i % 2 ? "ArrowRight" : "ArrowLeft");
      await page.keyboard.press(i % 2 ? "ArrowDown" : "ArrowUp");
    }
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3, 0, -3] });
    await page.keyboard.press("KeyP");
    await page.keyboard.press("KeyP");
    await expect(meldung(page)).toBeEmpty();
    expect(fehler).toEqual([]);
  });
});

// Gemeinsamer Rückgängig-Verlauf (F07-S05, T236): Strg + Z und Strg + Y in
// jedem Zustand der Tabelle „Bedienzustände des Editors“ und im Textfeld.
test.describe("Editor: Rückgängig und Wiederholen (F07-S05)", () => {
  const pruefzeile = (page: Page) => page.locator("#werkstatt .werkstatt-pruefung");
  const zahl = async (page: Page) => (await roh(page)).muscheln.length;

  test("Wählen, nichts gewählt: Strg + Z nimmt das Setzen zurück, Strg + Y wiederholt; Raum, Text und Prüfung folgen (AK1, AK4)", async ({
    page,
  }) => {
    const fehler = await neueKammer(page);
    await expect(pruefzeile(page)).toContainText("Lösbar");
    await page.keyboard.press("Digit2");
    await klicke(page, [-2, 0, 0]);
    await expect(pruefzeile(page)).toContainText("Geprüft wird");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+KeyZ");
    expect(await zahl(page)).toBe(2);
    await expect(meldung(page)).toBeEmpty();
    await expect(pruefzeile(page)).toContainText("Lösbar");
    expect(await page.evaluate(() => window.oxydmare.kammer.muscheln!.length)).toBe(2);
    await page.keyboard.press("Control+KeyY");
    expect(await zahl(page)).toBe(3);
    await expect(meldung(page)).not.toBeEmpty();
    await page.keyboard.press("Control+Shift+KeyZ");
    expect(await zahl(page)).toBe(3);
    expect(fehler).toEqual([]);
  });

  test("Element gewählt: jeder Pfeilschritt ist ein Schritt; Löschen lässt sich zurücknehmen (AK2)", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Delete");
    expect(await zahl(page)).toBe(1);
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-4, 0, -3] });
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3.5, 0, -3] });
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3, 0, -3] });
    // Nichts mehr zurückzunehmen: ohne Wirkung, Knopf gesperrt.
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3, 0, -3] });
    await expect(
      page.locator(`#werkstatt ${knopf("werkstatt-rueckgaengig")}`),
    ).toBeDisabled();
  });

  test("Ziehen: ein ganzer Zug ist ein Schritt, nicht jede Mausbewegung; Strg + Z mitten im Zug beendet ihn und nimmt ihn zurück (AK2)", async ({
    page,
  }) => {
    await neueKammer(page);
    const a = await bildpunkt(page, [-3, 0, -3]);
    const b = await bildpunkt(page, [-2, 0, 0]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-2, 0, 0] });
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3, 0, -3] });
    // Zweiter Zug, Strg + Z bei gedrückter Maustaste.
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3, 0, -3] });
    const c = await bildpunkt(page, [-3, 0, 1]);
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await page.mouse.up();
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3, 0, -3] });
  });

  test("Elementwerkzeug: Knöpfe Rückgängig und Wiederholen; ein neuer Schritt verwirft das Wiederholbare", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit3");
    await klicke(page, [-2, 0, 0]);
    expect((await roh(page)).hindernisse).toHaveLength(1);
    await page.locator(`#werkstatt ${knopf("werkstatt-rueckgaengig")}`).click();
    expect((await roh(page)).hindernisse).toHaveLength(0);
    expect(await page.evaluate(() => window.oxydmare.kammer.hindernisse.length)).toBe(0);
    await expect(
      page.locator(`#werkstatt ${knopf("werkstatt-wiederholen")}`),
    ).toBeEnabled();
    await klicke(page, [-3, 0, 1]);
    await expect(
      page.locator(`#werkstatt ${knopf("werkstatt-wiederholen")}`),
    ).toBeDisabled();
    expect((await roh(page)).hindernisse).toEqual([[-4, 0, 0, -2, 2, 2]]);
  });

  test("Textfeld: getippter Text nach der Pause ist ein Schritt; Strg + Z im Textfeld wirkt auf den gemeinsamen Verlauf", async ({
    page,
  }) => {
    await neueKammer(page);
    // Erst ein Schritt mit der Maus, danach Text: der Verlauf des Textfelds
    // allein kennte den Mausschritt nicht.
    await page.keyboard.press("Digit3");
    await klicke(page, [-2, 0, 0]);
    await text(page).focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" ");
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.kammer.hindernisse.length))
      .toBe(1);
    const mitLeer = await text(page).inputValue();
    expect(mitLeer.endsWith(" ")).toBe(true);
    await page.keyboard.press("Control+KeyZ");
    expect((await text(page).inputValue()).endsWith(" ")).toBe(false);
    expect((await roh(page)).hindernisse).toHaveLength(1);
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).hindernisse).toHaveLength(0);
    await page.keyboard.press("Control+KeyY");
    await page.keyboard.press("Control+KeyY");
    expect(await text(page).inputValue()).toBe(mitLeer);
  });

  test("Probe und zurück: der Verlauf bleibt; nach Verlassen und erneutem Öffnen beginnt er neu (AK3)", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit3");
    await klicke(page, [-2, 0, 0]);
    await page.keyboard.press("KeyP");
    await page.keyboard.press("KeyP");
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).hindernisse).toHaveLength(0);
    await page.keyboard.press("Control+KeyY");
    // Zurück aus der Probe hat das Textfeld den Fokus: Das erste Escape
    // verlässt das Textfeld, das zweite hebt Werkzeug und Auswahl auf, das
    // dritte verlässt die Werkstatt.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page.locator("#werkstatt")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#werkstatt")).toBeHidden();
    await page
      .locator(`#menue ${knopf("eigene-bearbeiten")}`)
      .first()
      .click();
    await expect(page.locator("#werkstatt")).toBeVisible();
    await expect(
      page.locator(`#werkstatt ${knopf("werkstatt-rueckgaengig")}`),
    ).toBeDisabled();
  });
});

// Abgleich der Tabelle „Bedienzustände des Editors“ mit den Tests (T238,
// M45): die Zellen, die nach den Tasks T229 bis T234 noch ohne eigenen Test
// waren. Die Zuordnung aller Zellen steht im Ergebnis von T238.
test.describe("Editor: übrige Zellen der Bedienzustände (T238)", () => {
  const muschel0 = async (page: Page) => (await roh(page)).muscheln[0];

  test("Fensterwechsel ändert nichts: gewähltes Element, Elementwerkzeug, Verbinden", async ({
    page,
  }) => {
    await neueKammer(page);
    const blur = () => page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await klicke(page, [-3, 0, -3]);
    await blur();
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, -3]);
    await page.keyboard.press("Digit2");
    await blur();
    expect(await gedrueckt(page, "muschel")).toBe("true");
    await page.keyboard.press("Digit6");
    await klicke(page, [-2, 0, -1]);
    await page.keyboard.press("Digit7");
    await klicke(page, [-3, 0, 1.5]);
    await page.keyboard.press("Digit1");
    await page.keyboard.press("KeyV");
    await blur();
    await expect(
      page.locator(`#werkstatt ${knopf("werkstatt-verbinden")}`),
    ).toHaveAttribute("aria-pressed", "true");
    expect(await werkstattZustand(page)).toBe("bauen");
  });

  test("Loslassen ohne Zug ändert nichts: nichts gewählt, gewählt, Elementwerkzeug", async ({
    page,
  }) => {
    await neueKammer(page);
    const vorher = await text(page).inputValue();
    await klicke(page, [-2, 0, 0]);
    await klicke(page, [-3, 0, -3]);
    await klicke(page, [-3, 0, -3]);
    expect(await text(page).inputValue()).toBe(vorher);
    // Elementwerkzeug: ein Klick setzt genau ein Element, das Loslassen keines.
    await page.keyboard.press("Digit3");
    await klicke(page, [-2, 0, 0]);
    expect((await roh(page)).hindernisse).toHaveLength(1);
  });

  test("Elementwerkzeug mit gewähltem Element: Pfeile verschieben, Entf löscht es", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit2");
    await klicke(page, [-2, 0, 0]);
    await page.keyboard.press("ArrowLeft");
    expect((await roh(page)).muscheln[2]).toEqual({ auf: [-2.5, 0, 0] });
    await page.keyboard.press("Delete");
    expect((await roh(page)).muscheln).toHaveLength(2);
    expect(await gedrueckt(page, "muschel")).toBe("true");
  });

  test("Ziehen: Entf löscht das gezogene Element endgültig, Pfeile wirken wie beim gewählten, Ziffer wechselt das Werkzeug", async ({
    page,
  }) => {
    await neueKammer(page);
    const a = await bildpunkt(page, [-3, 0, -3]);
    const b = await bildpunkt(page, [-2, 0, 0]);
    const c = await bildpunkt(page, [-3, 0, 1]);
    // Entf mitten im Zug; die nächste Mausbewegung darf es nicht zurückholen.
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.keyboard.press("Delete");
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await page.mouse.up();
    expect((await roh(page)).muscheln).toEqual([{ auf: [3, 0, -3] }]);
    // Pfeil mitten im Zug: Der Pfeilschritt bleibt, der Zug endet.
    await page.keyboard.press("Control+KeyZ");
    expect(await muschel0(page)).toEqual({ auf: [-2, 0, 0] });
    await klicke(page, [-2, 0, 0]);
    await page.mouse.move(b.x, b.y);
    await page.mouse.down();
    await page.mouse.move(c.x, c.y, { steps: 5 });
    expect(await muschel0(page)).toEqual({ auf: [-3, 0, 1] });
    await page.keyboard.press("ArrowLeft");
    expect(await muschel0(page)).toEqual({ auf: [-3.5, 0, 1] });
    await page.mouse.move(b.x, b.y, { steps: 3 });
    await page.mouse.up();
    expect(await muschel0(page)).toEqual({ auf: [-3.5, 0, 1] });
    // Ziffer mitten im Zug: Werkzeug wechselt, die Auswahl bleibt.
    const d = await bildpunkt(page, [-3.5, 0, 1]);
    await page.mouse.move(d.x, d.y);
    await page.mouse.down();
    await page.keyboard.press("Digit3");
    await page.mouse.up();
    expect(await gedrueckt(page, "block")).toBe("true");
    expect(await mitte(page, "auswahl")).toEqual([-3.5, 0, 1]);
  });

  test("Formen: Umschalt + Pfeil und Entf mitten im Formen wirken und beenden es", async ({
    page,
  }) => {
    await neueKammer(page);
    const t = await text(page).inputValue();
    await text(page).fill(
      t.replace('"hindernisse": []', '"hindernisse": [[-3, 0, -1, -1, 2, 1]]'),
    );
    await expect
      .poll(() => page.evaluate(() => window.oxydmare.kammer.hindernisse.length))
      .toBe(1);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const a = await bildpunkt(page, [-2.8, 2, 0.8]);
    const b = await bildpunkt(page, [-3.3, 2, 0.8]);
    const c = await bildpunkt(page, [-3.8, 2, 0.8]);
    await page.keyboard.down("Shift");
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.keyboard.press("ArrowRight");
    await page.keyboard.up("Shift");
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await page.mouse.up();
    const h = (await roh(page)).hindernisse[0];
    expect(h).toEqual([-3.5, 0, -1, -0.5, 2, 1]);
    await page.keyboard.down("Shift");
    await page.mouse.move(b.x, b.y);
    await page.mouse.down();
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await page.keyboard.up("Shift");
    await page.keyboard.press("Delete");
    await page.mouse.move(a.x, a.y, { steps: 3 });
    await page.mouse.up();
    expect((await roh(page)).hindernisse).toEqual([]);
  });

  test("Probe aus dem Bauen, Pause, „Zurück in die Werkstatt“: Auswahl und Verbindungen sind wieder da", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit6");
    await klicke(page, [-2, 0, -1]);
    await page.keyboard.press("Digit7");
    await klicke(page, [-3, 0, 1.5]);
    await page.keyboard.press("Digit1");
    await page.keyboard.press("KeyP");
    expect(await werkstattZustand(page)).toBe("probe");
    await page.evaluate(() => window.oxydmareSteuerung.pause());
    await page.locator(`#menue ${knopf("werkstatt-zurueck")}`).click();
    expect(await werkstattZustand(page)).toBe("bauen");
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, 1.5]);
    expect(await page.evaluate(() => window.oxydmare.verbindungen.anzahl)).toBe(1);
  });
});

// Befunde M1, M2 und N4 der Prüfung Phase 14 (T245).
test.describe("Editor: Verlauf, Probe und Sicherungsanzeige (T245)", () => {
  const zustand = (page: Page) => page.locator("#werkstatt .werkstatt-zustand");
  async function ziehe(page: Page) {
    const a = await bildpunkt(page, [-3, 0, -3]);
    const b = await bildpunkt(page, [-2, 0, 0]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
  }

  test("M1: Escape mitten im Zug macht ihn zu einem Schritt; Strg + Z nimmt ihn zurück", async ({
    page,
  }) => {
    await neueKammer(page);
    await ziehe(page);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-2, 0, 0] });
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3, 0, -3] });
    await page.keyboard.press("Control+KeyY");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-2, 0, 0] });
  });

  test("M1: P mitten im Zug, P zurück: Strg + Z nimmt den Zug zurück", async ({
    page,
  }) => {
    await neueKammer(page);
    await ziehe(page);
    await page.keyboard.press("KeyP");
    await page.mouse.up();
    expect(await werkstattZustand(page)).toBe("probe");
    await page.keyboard.press("KeyP");
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Control+KeyZ");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3, 0, -3] });
  });

  test("M2: Mit ungültigem Text startet keine Probe; die Werkstatt sagt warum; gültig startet sie", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit2");
    await klicke(page, [-2, 0, 0]);
    await expect(meldung(page)).not.toBeEmpty();
    await page.keyboard.press("KeyP");
    expect(await werkstattZustand(page)).toBe("bauen");
    await expect(zustand(page)).toContainText("Die Probe startet erst");
    // Nach Rückgängig ist der Text gültig, die Probe startet mit genau diesem Stand.
    await page.keyboard.press("Control+KeyZ");
    await page.keyboard.press("KeyP");
    expect(await werkstattZustand(page)).toBe("probe");
    expect(await page.evaluate(() => window.oxydmare.kammer.muscheln!.length)).toBe(2);
  });

  test("N4: Rückgängig auf den gesicherten Stand zeigt „Gesichert.“; Verbergen des Tabs sichert sofort", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    await page.keyboard.press("ArrowLeft");
    await expect(zustand(page)).toHaveText("Noch nicht gesichert.");
    await page.keyboard.press("Control+KeyZ");
    await expect(zustand(page)).toHaveText("Gesichert.");
    // Ein Schritt, dann sofort Verbergen: gesichert ohne die Pause abzuwarten.
    await page.keyboard.press("ArrowLeft");
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    const gesichert = await page.evaluate(
      () =>
        (
          JSON.parse(localStorage.getItem("oxydmare.eigene.v1")!) as {
            kammern: { text: string }[];
          }
        ).kammern[0]!.text,
    );
    expect(gesichert).toContain("-3.5");
    await expect(zustand(page)).toHaveText("Gesichert.");
  });
});

// Befunde M3, N1, N2 und N13 der Prüfung Phase 14 (T246).
test.describe("Editor: Sockel, Größengrenze, Kontrollkästchen, Lichtelemente (T246)", () => {
  const feld = (page: Page, s: string) => page.locator(`#werkstatt [data-feld=${s}]`);
  const linien = (page: Page) => page.evaluate(() => window.oxydmare.verbindungen.anzahl);

  test("M3: Sockel bei vorhandenem Tor auf „sendet Licht“ stellen; die Strahlrichtung ist als Linie zu sehen", async ({
    page,
  }) => {
    await neueKammer(page);
    await page.keyboard.press("Digit6");
    await klicke(page, [-2, 0, -1]);
    await page.locator(`#werkstatt ${knopf("werkzeug-sockel")}`).click();
    await klicke(page, [-4, 0, 1]);
    const sockel = async () =>
      (JSON.parse(await text(page).inputValue()) as { sockel: unknown[] }).sockel[0];
    expect(await sockel()).toEqual({ mitte: [-4, 0.5, 1], tor: 0 });
    await feld(page, "strahl").check();
    expect(await sockel()).toEqual({ mitte: [-4, 0.5, 1], richtung: [1, 0, 0] });
    // Linie der Strahlrichtung; das Tor hat jetzt keinen Öffner mehr.
    expect(await linien(page)).toBe(1);
    await feld(page, "richtung").selectOption({ label: "-z" });
    expect(await sockel()).toEqual({ mitte: [-4, 0.5, 1], richtung: [0, 0, -1] });
    await feld(page, "strahl").uncheck();
    expect(await sockel()).toEqual({ mitte: [-4, 0.5, 1], tor: 0 });
  });

  test("N2: Im Kontrollkästchen wirken Escape, P und H nicht auf die Werkstatt; Escape verlässt nur das Feld", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    await feld(page, "glocke").focus();
    await page.keyboard.press("KeyP");
    await page.keyboard.press("KeyH");
    expect(await werkstattZustand(page)).toBe("bauen");
    await expect(page.locator("#werkstatt .werkstatt-hilfe")).toBeHidden();
    await page.keyboard.press("Escape");
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, -3]);
    await expect(feld(page, "glocke")).not.toBeFocused();
    // Leertaste schaltet das Kästchen weiterhin.
    await feld(page, "glocke").focus();
    await page.keyboard.press("Space");
    expect((await roh(page)).muscheln[0]).toEqual({ auf: [-3, 0, -3], glocke: true });
  });

  test("N1: Über der Größengrenze lassen sich Elemente weiter wählen und löschen", async ({
    page,
  }) => {
    await neueKammer(page);
    const t = await text(page).inputValue();
    const viele = Array.from(
      { length: 24 },
      (_, i) => `{ "auf": [${-5 + (i % 6) * 2}, 0, ${-5 + Math.floor(i / 6) * 2}] }`,
    );
    await text(page).fill(
      t.replace(
        /"muscheln": \[[\s\S]*?\]\s*\}\s*\]/,
        `"muscheln": [${viele.join(", ")}, { "auf": [-3, 0, 3] }]`,
      ),
    );
    await expect(meldung(page)).toContainText("Zu viele");
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await klicke(page, [-3, 0, 3]);
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, 3]);
    await page.keyboard.press("Delete");
    expect((await roh(page)).muscheln).toHaveLength(24);
    await expect(meldung(page)).not.toContainText("Zu viele");
  });

  test("N13: Röhre, Leuchtqualle, Spiegelmuschel und Lichtauge mit der Maus gesetzt; der Raum zeigt sie", async ({
    page,
  }) => {
    const fehler = await neueKammer(page);
    const werkzeug = (w: string) =>
      page.locator(`#werkstatt ${knopf(`werkzeug-${w}`)}`).click();
    await page.keyboard.press("Digit6");
    await klicke(page, [-2, 0, -1]);
    await werkzeug("auge");
    await klicke(page, [-4, 0, 2]);
    await werkzeug("licht");
    await klicke(page, [-6, 2, -3]);
    await werkzeug("spiegel");
    await klicke(page, [-2.5, 0, 3]);
    const k = await page.evaluate(() => {
      const k = window.oxydmare.kammer;
      return {
        lichter: k.lichter?.length,
        spiegel: k.spiegel?.length,
        augen: k.augen?.length,
      };
    });
    await expect(meldung(page)).toHaveText("");
    expect(k).toEqual({ lichter: 1, spiegel: 1, augen: 1 });
    // Röhre in einer eigenen Kammer, damit sie keinem anderen Element zu nah kommt.
    await page.keyboard.press("Control+KeyZ");
    await page.keyboard.press("Control+KeyZ");
    await page.keyboard.press("Control+KeyZ");
    await page.keyboard.press("Control+KeyZ");
    await page.keyboard.press("Digit9");
    await klicke(page, [-4.5, 0, 2]);
    await expect(meldung(page)).toHaveText("");
    expect(await page.evaluate(() => window.oxydmare.kammer.roehren?.length)).toBe(1);
    expect(fehler).toEqual([]);
  });
});

// Weitere Eingaben der Tabelle „Bedienzustände des Editors“ (T249, Befund N3
// der Prüfung Phase 14) und Lage im Raster (Befund N5). Je Zelle ein Test (M45).
test.describe("Editor: weitere Eingaben und Lage im Raster (T249)", () => {
  const muschel0 = async (page: Page) => (await roh(page)).muscheln[0];

  /** Beginnt einen Zug an der Muschel bei (−3, 0, −3) bis (−2, 0, 0). */
  async function zugBegonnen(page: Page) {
    const a = await bildpunkt(page, [-3, 0, -3]);
    const b = await bildpunkt(page, [-2, 0, 0]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    expect(await muschel0(page)).toEqual({ auf: [-2, 0, 0] });
  }

  test("Fokus auf einem Knopf der Werkstatt: Pfeile verschieben, Entf löscht, Escape hebt die Auswahl auf", async ({
    page,
  }) => {
    await neueKammer(page);
    const raster = page.locator(`#werkstatt ${knopf("werkstatt-raster")}`);
    await klicke(page, [-3, 0, -3]);
    await raster.focus();
    await page.keyboard.press("ArrowLeft");
    expect(await muschel0(page)).toEqual({ auf: [-3.5, 0, -3] });
    await page.keyboard.press("Delete");
    expect((await roh(page)).muscheln).toEqual([{ auf: [3, 0, -3] }]);
    await page.keyboard.press("Digit2");
    await klicke(page, [-3, 0, -3]);
    expect(await mitte(page, "auswahl")).not.toBeNull();
    await raster.focus();
    await page.keyboard.press("Escape");
    expect(await mitte(page, "auswahl")).toBeNull();
    await expect(page.locator("#werkstatt")).toBeVisible();
  });

  test("Rechte Maustaste im Zug: die Kamera dreht, das Element folgt dem Zeiger; der Zug bleibt ein Schritt", async ({
    page,
  }) => {
    await neueKammer(page);
    const gier = () => page.evaluate(() => window.oxydmare.bauKamera!.gier);
    const vorher = await gier();
    await zugBegonnen(page);
    const b = await bildpunkt(page, [-2, 0, 0]);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(b.x + 40, b.y, { steps: 4 });
    expect(await gier()).not.toBe(vorher);
    expect(await muschel0(page)).not.toEqual({ auf: [-2, 0, 0] });
    await page.mouse.up({ button: "right" });
    await page.mouse.up();
    await page.keyboard.press("Control+KeyZ");
    expect(await muschel0(page)).toEqual({ auf: [-3, 0, -3] });
  });

  test("Mausrad beim Bauen ist ohne Wirkung: kein Schritt, keine Kamerabewegung", async ({
    page,
  }) => {
    await neueKammer(page);
    await klicke(page, [-3, 0, -3]);
    const kamera = () => page.evaluate(() => JSON.stringify(window.oxydmare.bauKamera));
    const k = await kamera();
    const t = await text(page).inputValue();
    await zeige(page, [-2, 0, 0]);
    await page.mouse.wheel(0, 300);
    await page.mouse.wheel(0, -600);
    await bilder(page, 3);
    expect(await kamera()).toBe(k);
    expect(await text(page).inputValue()).toBe(t);
    expect(await mitte(page, "auswahl")).toEqual([-3, 0, -3]);
  });

  test("Ein anderes Fenster ändert die Kammer im Zug: der Zug endet, der Text bleibt", async ({
    page,
  }) => {
    await neueKammer(page);
    await zugBegonnen(page);
    await page.evaluate(() => {
      const s = "oxydmare.eigene.v1";
      const b = JSON.parse(localStorage.getItem(s)!) as {
        stand: number;
        kammern: { text: string }[];
      };
      b.kammern[0]!.text = b.kammern[0]!.text.replace('"name": "', '"name": "Fremd ');
      localStorage.setItem(s, JSON.stringify({ ...b, stand: b.stand + 1 }));
      window.dispatchEvent(new StorageEvent("storage", { key: s }));
    });
    await expect(page.locator("#werkstatt .werkstatt-zustand")).toContainText(
      "anderen Fenster",
    );
    const t = await text(page).inputValue();
    const c = await bildpunkt(page, [-3, 0, 1]);
    await page.mouse.move(c.x, c.y, { steps: 3 });
    expect(await text(page).inputValue()).toBe(t);
    await page.mouse.up();
    expect(await text(page).inputValue()).toBe(t);
  });

  test("Fenster verborgen ohne Fokusverlust: der Zug endet als ein Schritt und ist gesichert", async ({
    page,
  }) => {
    await neueKammer(page);
    await zugBegonnen(page);
    const sichtbar = (s: string) =>
      page.evaluate((s) => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          get: () => s,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }, s);
    await sichtbar("hidden");
    const gesichert = await page.evaluate(
      () =>
        (
          JSON.parse(localStorage.getItem("oxydmare.eigene.v1")!) as {
            kammern: { text: string }[];
          }
        ).kammern[0]!.text,
    );
    expect(JSON.parse(gesichert).muscheln[0]).toEqual({ auf: [-2, 0, 0] });
    await sichtbar("visible");
    const c = await bildpunkt(page, [-3, 0, 1]);
    await page.mouse.move(c.x, c.y, { steps: 3 });
    expect(await muschel0(page)).toEqual({ auf: [-2, 0, 0] });
    await page.mouse.up();
    await page.keyboard.press("Control+KeyZ");
    expect(await muschel0(page)).toEqual({ auf: [-3, 0, -3] });
  });

  test("N5: Ein Block neben dem Raster rastet beim ersten Pfeilschritt und beim Ziehen ein", async ({
    page,
  }) => {
    const fehler = await neueKammer(page);
    const blockX = () =>
      page.evaluate(() => window.oxydmare.kammer.hindernisse[0]?.min.x);
    // Den Block über den gelesenen Kammertext setzen, nicht per Textersetzung:
    // Der Text ist mehrzeilig formatiert, eine Ersetzung lief dort ins Leere (T254).
    const mitBlock = async () => {
      const kammer = JSON.parse(await text(page).inputValue());
      kammer.hindernisse = [[-2.7, 0, -1, -0.7, 2, 1]];
      await text(page).fill(JSON.stringify(kammer, null, 2));
      expect((await roh(page)).hindernisse[0]).toEqual([-2.7, 0, -1, -0.7, 2, 1]);
      await expect.poll(blockX).toBeCloseTo(-2.7, 5);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    };
    await mitBlock();
    await klicke(page, [-1.7, 2, 0]);
    await page.keyboard.press("ArrowRight");
    expect((await roh(page)).hindernisse[0]).toEqual([-2.5, 0, -1, -0.5, 2, 1]);
    await page.keyboard.press("ArrowRight");
    expect((await roh(page)).hindernisse[0]).toEqual([-2, 0, -1, 0, 2, 1]);
    // Erst muss der Raum den Pfeilschritt zeigen, sonst bestätigt die Wartebedingung
    // in mitBlock einen veralteten Raum statt des neuen Texts (T254).
    await expect.poll(blockX).toBeCloseTo(-2, 5);
    // Wieder neben das Raster, dann ziehen: Die untere Ecke landet auf dem Raster.
    await mitBlock();
    const a = await bildpunkt(page, [-1.7, 2, 0]);
    const b = await bildpunkt(page, [-2.7, 2, 0.6]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.mouse.up();
    const [x0, , z0] = (await roh(page)).hindernisse[0]!;
    expect(x0).not.toBe(-2.7);
    expect(Number.isInteger(x0! * 2)).toBe(true);
    expect(Number.isInteger(z0! * 2)).toBe(true);
    expect(fehler).toEqual([]);
  });
});
