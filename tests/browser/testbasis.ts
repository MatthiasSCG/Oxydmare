// Gemeinsame Grundlage aller Browsertests (T111).
//
// Jede Testdatei bezieht `test` und `expect` von hier, nicht direkt aus
// @playwright/test. Grund: Der Zeigerfang (Pointer Lock) des Spiels wird in
// allen Tests durch eine Attrappe ersetzt. Ein echter Zeigerfang hielte auf
// einem Rechner mit Oberfläche den Mauszeiger fest; im Container wäre er
// harmlos, aber die Tests sollen von ihm grundsätzlich unabhängig sein.
//
// Die Attrappe bildet nach, was das Spiel vom Browser erwartet:
// requestPointerLock setzt document.pointerLockElement und meldet
// „pointerlockchange“, exitPointerLock gibt frei und meldet ebenso. Escape
// bei gefangenem Zeiger gibt frei wie im Browser und erreicht die Seite dann
// nicht, wie dort.

import { test as grundlage, expect } from "@playwright/test";

export { expect };
export type { Page } from "@playwright/test";

function zeigerfangAttrappe(): void {
  let gefangen: Element | null = null;
  const melde = () =>
    queueMicrotask(() => document.dispatchEvent(new Event("pointerlockchange")));
  Object.defineProperty(Document.prototype, "pointerLockElement", {
    configurable: true,
    get: () => gefangen,
  });
  Element.prototype.requestPointerLock = function (this: Element) {
    gefangen = this;
    melde();
    return Promise.resolve();
  } as typeof Element.prototype.requestPointerLock;
  Document.prototype.exitPointerLock = function () {
    if (!gefangen) return;
    gefangen = null;
    melde();
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code !== "Escape" || !gefangen) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      document.exitPointerLock();
    },
    { capture: true },
  );
}

/**
 * Ohne Attrappe, mit dem echten Zeigerfang des Browsers (Befund M2 der
 * Prüfung Phase 7): nur für den Test, der den Zeigerfang selbst belegt
 * (Risiko R4, F01-S02/AK2). Vertretbar, weil Browsertests ausschließlich im
 * Playwright-Container laufen (T111); dort gibt es keinen Desktop, den der
 * Fang erreichen könnte. Ein Unit-Test erlaubt diese Variante nur in
 * tests/browser/lokale-datei.spec.ts.
 */
export const testMitEchtemZeigerfang = grundlage;

export const test = grundlage.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(zeigerfangAttrappe);
    await use(page);
  },
});
