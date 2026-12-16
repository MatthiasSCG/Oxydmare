import { readFileSync } from "node:fs";
import { expect, test } from "./testbasis";
import { oeffneSpiel } from "./hilfen";

// Spike S1 (T198, Risiken RE1 und RE9 im Editorkonzept): Startet ein in die
// eine HTML-Datei eingebetteter Web Worker, wenn die Datei wie beim
// Doppelklick über eine file://-Adresse geöffnet ist? Läuft die
// Lösbarkeitsprüfung darin, ohne den Hauptthread anzuhalten, und lässt sie
// sich abbrechen? Prüfkammer ist die teuerste Kammer des Spiels.
const LICHTGRUND = JSON.parse(
  readFileSync("kammern/5-06-lichtgrund.json", "utf-8"),
) as unknown;
const DATEI = "kammern/5-06-lichtgrund.json";

test("F07-S03/AK3: die Prüfung läuft im Hintergrund, der Hauptthread bleibt frei", async ({
  page,
}) => {
  const { fehler, fremdeAnfragen } = await oeffneSpiel(page);
  // Das Spiel selbst belegt den Hauptthread kurz nach dem Laden im Container
  // für etwa 2,5 s, rund eine Sekunde nach der Spielbereitschaft (Diagnose in
  // T198: auch ganz ohne Prüfung, vermutlich die erste Aufbereitung der
  // Darstellung im Software-Renderer). Gemessen wird erst, wenn diese Lücke
  // vorbei ist und der Hauptthread danach eine halbe Sekunde frei war; ohne
  // solche Lücke nach spätestens 8 s.
  await page.evaluate(async () => {
    const grenze = performance.now() + 15000;
    const spaetestens = performance.now() + 8000;
    let letzter = performance.now();
    let ruhigSeit = letzter;
    let lueckeVorbei = false;
    await new Promise<void>((fertig) => {
      const uhr = setInterval(() => {
        const jetzt = performance.now();
        if (jetzt - letzter > 1000) lueckeVorbei = true;
        if (jetzt - letzter > 60) ruhigSeit = jetzt;
        letzter = jetzt;
        const bereit = lueckeVorbei || jetzt > spaetestens;
        if ((bereit && jetzt - ruhigSeit > 500) || jetzt > grenze) {
          clearInterval(uhr);
          fertig();
        }
      }, 20);
    });
  });
  const messung = await page.evaluate(
    async ({ roh, datei }) => {
      const p = new window.oxydmareHintergrundpruefung();
      // Takte des Hauptthreads während der Prüfung; bei einer Prüfung im
      // Hauptthread kämen bis zu ihrem Ende keine.
      // Gemessen wird die längste Lücke zwischen zwei Takten: Das Zeichnen
      // im Container ohne Grafikkarte belegt den Hauptthread je Bild selbst
      // für einige Zehntelsekunden, eine Prüfung im Hauptthread aber für die
      // ganze Dauer.
      let takte = 0;
      let letzter = performance.now();
      let groessteLuecke = 0;
      const uhr = setInterval(() => {
        const jetzt = performance.now();
        groessteLuecke = Math.max(groessteLuecke, jetzt - letzter);
        letzter = jetzt;
        takte++;
      }, 20);
      const beginn = performance.now();
      const e = await p.pruefe(roh, datei);
      const dauer = performance.now() - beginn;
      clearInterval(uhr);
      // Auch die Lücke vom letzten Takt bis zum Ende zählt.
      groessteLuecke = Math.max(groessteLuecke, performance.now() - letzter);
      // Kontrollfall: Belegt etwas den Hauptthread 300 ms lang, wie eine
      // Prüfung im Hauptthread, erkennt die Messung die Lücke.
      let kontrolle = 0;
      let k0 = performance.now();
      const uhr2 = setInterval(() => {
        const jetzt = performance.now();
        kontrolle = Math.max(kontrolle, jetzt - k0);
        k0 = jetzt;
      }, 20);
      await new Promise((r) => setTimeout(r, 60));
      const ende = performance.now() + 300;
      while (performance.now() < ende);
      await new Promise((r) => setTimeout(r, 60));
      clearInterval(uhr2);
      kontrolle = Math.max(kontrolle, performance.now() - k0);
      return { e, dauer, takte, groessteLuecke, kontrolle };
    },
    { roh: LICHTGRUND, datei: DATEI },
  );
  test.info().annotations.push({
    type: "Messung",
    description: `Lichtgrund im Worker: ${messung.dauer.toFixed(0)} ms gesamt, ${
      messung.e.art === "abgebrochen" ? "-" : messung.e.ms.toFixed(0)
    } ms Prüfung, ${messung.takte} Takte des Hauptthreads, längste Lücke ${messung.groessteLuecke.toFixed(0)} ms`,
  });
  console.log(test.info().annotations.at(-1)?.description);
  expect(messung.e.art).toBe("ergebnis");
  if (messung.e.art !== "ergebnis") return;
  expect(messung.e.ergebnis.muscheln).toEqual([]);
  expect(messung.e.ergebnis.aussperrungen).toBe(0);
  expect(messung.e.ergebnis.zustaende).toBeGreaterThan(1);
  // Der Hauptthread blieb frei: Er tickte während der Prüfung weiter, und
  // keine Lücke erreichte auch nur die Hälfte ihrer Dauer.
  expect(messung.kontrolle).toBeGreaterThanOrEqual(290);
  expect(messung.takte).toBeGreaterThanOrEqual(5);
  expect(messung.groessteLuecke).toBeLessThan(messung.dauer / 2);
  expect(fehler).toEqual([]);
  expect(fremdeAnfragen).toEqual([]);
});

test("F07-S03/AK3: eine neue Prüfung bricht die laufende sofort ab", async ({ page }) => {
  const { fehler } = await oeffneSpiel(page);
  const r = await page.evaluate(
    async ({ roh, datei }) => {
      const p = new window.oxydmareHintergrundpruefung();
      const erste = p.pruefe(roh, datei);
      const beginn = performance.now();
      // Eine fehlerhafte Kammer antwortet schnell: Abbruch und Neustart des
      // Workers sind dann der wesentliche Teil der Dauer.
      const zweite = p.pruefe({ name: "kaputt" }, "kammern/9-01-kaputt.json");
      const e1 = await erste;
      const abbruch = performance.now() - beginn;
      const e2 = await zweite;
      return { e1: e1.art, abbruch, e2 };
    },
    { roh: LICHTGRUND, datei: DATEI },
  );
  expect(r.e1).toBe("abgebrochen");
  expect(r.abbruch).toBeLessThan(1000);
  expect(r.e2.art).toBe("fehler");
  if (r.e2.art === "fehler") expect(r.e2.meldung).toContain("kammern/9-01-kaputt.json");
  expect(fehler).toEqual([]);
});
