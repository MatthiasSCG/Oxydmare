// Gemeinsame Hilfen der Browsertests (T038).
//
// Grundregel (Lernlog L006): Tests warten auf die Wirkung einer Eingabe,
// nicht auf eine feste Zeit. Der Software-Renderer zeichnet im Testlauf unter
// Last nur wenige Bilder pro Sekunde, feste Wartezeiten machen Tests
// unzuverlässig.

import { expect, type ConsoleMessage, type Page } from "@playwright/test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { kapitelAus, kennungAus, ordneKammerdateien } from "../../src/welt/kammerformat";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type Achse = "x" | "y" | "z";
export type Pos = { x: number; y: number; z: number };

/**
 * Kammerfolge wie im Spiel, gelesen aus den Kammerdateien (T113). Tests
 * sprechen damit von „erster“ und „zweiter“ Kammer statt von festen Namen
 * und bleiben gültig, wenn Kapitel umgebaut werden.
 */
export const FOLGE = ordneKammerdateien(
  readdirSync("kammern")
    .filter((d) => /^\d/.test(d))
    .map((d) => `kammern/${d}`),
).map((pfad) => {
  const roh = JSON.parse(readFileSync(pfad, "utf-8")) as {
    name: string;
    muscheln: unknown[];
  };
  return {
    kennung: kennungAus(pfad),
    kapitel: kapitelAus(pfad),
    name: roh.name,
    paare: roh.muscheln.length / 2,
  };
});

/**
 * Höchste Wartezeit auf eine Wirkung im Spiel (seit T155 20 s statt 8 s).
 * Fast jede Wirkung läuft in Spielzeit: Bewegung, Fahrt, Lichtauslösung. Je
 * Bild zählen höchstens 0,1 s Spielzeit; unter der Volllast des Prüftors
 * zeichnet der Software-Renderer im Container so wenige Bilder, dass die
 * Spielzeit langsamer vergeht als die Echtzeit. Viermal brach deshalb ein
 * Test ab, ohne dass das Spiel fehlerhaft war (T110, T144, T148, T155).
 * Eine Abfrage endet, sobald die Wirkung eintritt; die längere Grenze macht
 * bestehende Tests also nicht langsamer, nur fehlschlagende.
 */
export const WARTEZEIT = 20000;

/**
 * Höchste Wartezeit auf die Lösungsinszenierung (T110). Sie läuft in
 * Spielzeit; je Bild zählen höchstens 0,1 s, unter 10 Bildern pro Sekunde
 * vergeht die Spielzeit also langsamer als die Echtzeit. Gemessen wurden
 * 2,6 bis 3,8 s bis zur Tafel bei 12 bis 24 Bildern pro Sekunde; 8 s ließen
 * bei einem Einbruch der Bildrate zu wenig Spielraum.
 */
export const INSZENIERUNG_WARTEZEIT = 20000;

/** file://-Adresse der gebauten Einzeldatei, wie beim Doppelklick. */
export function spielAdresse(): string {
  const pfad = resolve("dist/index.html");
  if (!existsSync(pfad)) throw new Error("dist/index.html fehlt, zuerst npm run build");
  return pathToFileURL(pfad).href;
}

/**
 * Öffnet das Spiel und sammelt Konsolenfehler, Seitenfehler und alle
 * Netzwerkanfragen, die nicht die Datei selbst betreffen.
 */
export async function oeffneSpiel(page: Page) {
  const fehler: string[] = [];
  const fremdeAnfragen: string[] = [];
  const adresse = spielAdresse();
  page.on("console", (m: ConsoleMessage) => {
    if (m.type() === "error") fehler.push(m.text());
  });
  page.on("pageerror", (e) => fehler.push(String(e)));
  page.on("request", (r) => {
    const url = r.url();
    if (url !== adresse && !url.startsWith("data:") && !url.startsWith("blob:")) {
      fremdeAnfragen.push(url);
    }
  });
  await page.goto(adresse);
  await expect(page.locator("body")).toHaveAttribute("data-bereit", "true");
  return { fehler, fremdeAnfragen };
}

/**
 * Öffnet das Spiel und lässt es sofort laufen, ohne Zeigerfang und mit
 * fester Zeichenverteilung der Muscheln (wiederholbar).
 */
export async function starteDirekt(page: Page) {
  const ergebnis = await oeffneSpiel(page);
  await page.evaluate(() => {
    const s = window.oxydmare;
    let saat = 1;
    s.zufall = () => ((saat = (saat * 16807) % 2147483647) - 1) / 2147483646;
    s.neustart();
    s.pausiert = false;
    document.getElementById("tafel")!.hidden = true;
  });
  return ergebnis;
}

export const pos = (page: Page): Promise<Pos> =>
  page.evaluate(() => ({ ...window.oxydmare.perle.pos }));
export const pausiert = (page: Page) => page.evaluate(() => window.oxydmare.pausiert);
export const gefangen = (page: Page) =>
  page.evaluate(() => document.pointerLockElement !== null);
export const anhalten = (page: Page) =>
  page.evaluate(() => window.oxydmare.stoesse({ x: 0, y: 0, z: 0 }));

/**
 * Hält eine Eingabe, bis sich die Perle entlang der Achse um mindestens 0,3
 * Einheiten in die erwartete Richtung bewegt hat.
 */
export async function haltenBis(
  page: Page,
  druecken: () => Promise<void>,
  loslassen: () => Promise<void>,
  achse: Achse,
  richtung: 1 | -1,
) {
  const start = (await pos(page))[achse];
  await druecken();
  await expect
    .poll(async () => ((await pos(page))[achse] - start) * richtung, {
      timeout: WARTEZEIT,
    })
    .toBeGreaterThan(0.3);
  await loslassen();
}

export const taste = (page: Page, t: string, achse: Achse, richtung: 1 | -1) =>
  haltenBis(
    page,
    () => page.keyboard.down(t),
    () => page.keyboard.up(t),
    achse,
    richtung,
  );

export const maustaste = (
  page: Page,
  t: "left" | "right",
  achse: Achse,
  richtung: 1 | -1,
) =>
  haltenBis(
    page,
    () => page.mouse.down({ button: t }),
    () => page.mouse.up({ button: t }),
    achse,
    richtung,
  );

/**
 * Lässt die Perle aus kurzem Abstand gegen Muschel i treiben und wartet, bis
 * das Spiel eine neue Berührung gezählt hat (auch wenn sie ohne Wirkung ist).
 */
export async function stosse(page: Page, i: number) {
  // Unter einer geschlossenen Glocke (F06-S07): erst sanft anstoßen, bis sie
  // sich hebt; der Stoß unten wäre zu schnell und ließe das Glas springen (T124).
  if (await page.evaluate((i) => window.oxydmare.glocken.geschlossen(i), i)) {
    await page.evaluate((i) => {
      const s = window.oxydmare;
      const m = s.kammer.muscheln![i]!;
      const d = 1.1 + 0.5 + 0.15;
      s.perle.pos = {
        x: m.pos.x + m.normale.x * d,
        y: m.pos.y + m.normale.y * d,
        z: m.pos.z + m.normale.z * d,
      };
      s.stoesse({ x: -m.normale.x * 0.8, y: -m.normale.y * 0.8, z: -m.normale.z * 0.8 });
    }, i);
    await expect
      .poll(() => page.evaluate((i) => window.oxydmare.glocken.geschlossen(i), i), {
        timeout: WARTEZEIT,
      })
      .toBe(false);
  }
  const vorher = await page.evaluate(() => window.oxydmare.beruehrungen);
  await page.evaluate((i) => {
    const s = window.oxydmare;
    const m = s.kammer.muscheln![i]!;
    const d = 0.7 + 0.5 + 0.5;
    s.perle.pos = {
      x: m.pos.x + m.normale.x * d,
      y: m.pos.y + m.normale.y * d,
      z: m.pos.z + m.normale.z * d,
    };
    s.stoesse({ x: -m.normale.x * 2, y: -m.normale.y * 2, z: -m.normale.z * 2 });
  }, i);
  await expect
    .poll(() => page.evaluate(() => window.oxydmare.beruehrungen), { timeout: WARTEZEIT })
    .toBeGreaterThan(vorher);
}

export const zustand = (page: Page, i: number) =>
  page.evaluate((i) => window.oxydmare.muschelspiel!.muscheln[i]!.zustand, i);

/** Indizes der beiden Muscheln mit Zeichen z. */
export const paar = (page: Page, z: number): Promise<number[]> =>
  page.evaluate(
    (z) =>
      window.oxydmare.muschelspiel!.muscheln.flatMap((m, i) =>
        m.zeichen === z ? [i] : [],
      ),
    z,
  );

/**
 * Wartet, bis das Spiel `n` Bilder gezeichnet hat. Ersetzt feste Wartezeiten,
 * wo eine Wirkung ausbleiben soll (Befund N5 der Prüfung Phase 3).
 */
export async function bilder(page: Page, n: number) {
  await page.evaluate(async (n) => {
    for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r));
  }, n);
}

/** Stand der Gamepad-Attrappe: Achsen und gedrückte Tasten (Standardbelegung). */
export interface PadStand {
  /** linker Stick x, y, rechter Stick x, y; y nach vorn negativ. */
  achsen?: number[];
  /** Index der Taste → Wert 0 bis 1; ab 0,5 gilt sie als gedrückt. */
  tasten?: Record<number, number>;
  mapping?: string;
  /** false: kein Gamepad angeschlossen. */
  verbunden?: boolean;
  /** true: Das Gerät kann rütteln; jede Anforderung landet in `window.__ruetteln`. */
  vibration?: boolean;
}

/** Tasten der Standardbelegung für Tests. */
export const PAD = {
  a: 0,
  b: 1,
  lt: 6,
  rt: 7,
  ansicht: 8,
  menue: 9,
  hoch: 12,
  runter: 13,
  links: 14,
  rechts: 15,
} as const;

/**
 * Ersetzt `navigator.getGamepads` vor dem Laden der Seite durch eine
 * Attrappe (F01-S09, T214). Ohne Aufruf von `padSetzen` ist kein Gamepad
 * angeschlossen. Ein echtes Gamepad gibt es im Container nicht; die
 * Attrappe liefert dieselben Felder, die das Spiel liest.
 */
export async function gamepadAttrappe(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __pad: unknown };
    w.__pad = null;
    Object.defineProperty(Navigator.prototype, "getGamepads", {
      configurable: true,
      value: () => [w.__pad],
    });
  });
}

/**
 * Setzt den Stand der Attrappe; wirkt ab dem nächsten Bild. Mit `nurEinBild`
 * lässt die Seite diese Taste im nächsten Bild selbst wieder los, nach der
 * Abfrage des Spiels.
 */
export async function padSetzen(page: Page, s: PadStand, nurEinBild?: number) {
  await page.evaluate(
    ([s, nurEinBild]) => {
      const w = window as unknown as {
        __pad: { buttons: { pressed: boolean; value: number }[] } | null;
        __ruetteln?: unknown[];
      };
      if (s.verbunden === false) {
        w.__pad = null;
        return;
      }
      w.__ruetteln ??= [];
      const protokoll = w.__ruetteln;
      const pad = {
        vibrationActuator: s.vibration
          ? {
              playEffect: (art: string, werte: unknown) => {
                protokoll.push({ art, werte });
                return Promise.resolve("complete");
              },
            }
          : null,
        connected: true,
        mapping: s.mapping ?? "standard",
        axes: s.achsen ?? [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, (_, i) => {
          const v = s.tasten?.[i] ?? 0;
          return { pressed: v >= 0.5, value: v };
        }),
      };
      w.__pad = pad;
      if (nurEinBild === undefined) return;
      return new Promise<void>((fertig) => {
        requestAnimationFrame(() => {
          const buttons = pad.buttons.slice();
          buttons[nurEinBild] = { pressed: false, value: 0 };
          w.__pad = { ...pad, buttons };
          fertig();
        });
      });
    },
    [s, nurEinBild] as const,
  );
}

/**
 * Drückt eine Taste der Attrappe für genau eine Abfrage und lässt sie wieder
 * los. Die Abfrage des Spiels ist vor jedem anderen Bildaufruf angemeldet;
 * nach einem Bild hat sie den Stand also gesehen. Gedrückt bleibt die Taste
 * nur dieses eine Bild: Unter der Volllast des Prüftors dauerte ein Bild
 * länger als die Pause bis zur Wiederholung einer Richtung, und ein Druck über
 * zwei Bilder zählte doppelt (T216).
 *
 * Losgelassen wird deshalb in der Seite selbst, im Bildaufruf desselben
 * Bilds, nach der Abfrage des Spiels (T243). Drücken und Loslassen stehen in
 * einem einzigen Aufruf: Solange es zwei waren, verging dazwischen unter Last
 * manchmal mehr als die Pause bis zur Wiederholung, und eine Richtung zählte
 * doppelt (T304, Gamepad-Test des Umkehrschalters im Prüftor).
 */
export async function padDruecken(page: Page, taste: number, s: PadStand = {}) {
  await padSetzen(page, { ...s, tasten: { ...s.tasten, [taste]: 1 } }, taste);
  await bilder(page, 1);
}

/** Schließt ein Gamepad in Ruhe an und wartet, bis das Spiel es erkannt hat. */
export async function padAnschliessen(page: Page) {
  await padSetzen(page, {});
  await expect
    .poll(() => page.evaluate(() => window.oxydmareGamepad.verbunden))
    .toBe(true);
}

/** Öffnet das Spiel, schließt das Gamepad an und startet mit A; die Perle ruht danach. */
export async function starteMitGamepad(page: Page) {
  const r = await oeffneSpiel(page);
  await padAnschliessen(page);
  await padDruecken(page, PAD.a);
  await expect.poll(() => pausiert(page)).toBe(false);
  await anhalten(page);
  return r;
}

/** Kennung des Bedienelements mit dem Fokus. */
export const fokus = (page: Page) =>
  page.evaluate(
    () => (document.activeElement as HTMLElement | null)?.dataset.aktion ?? null,
  );

/** Löst die geladene Kammer, indem alle Paare nacheinander angestoßen werden. */
export async function loese(page: Page) {
  const gesamt = await page.evaluate(() => window.oxydmare.muschelspiel!.paareGesamt);
  for (let z = 0; z < gesamt; z++) {
    const [a, b] = await paar(page, z);
    await stosse(page, a!);
    await stosse(page, b!);
  }
}
