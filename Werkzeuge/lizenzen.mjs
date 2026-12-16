// Lizenzprüfung der Laufzeitabhängigkeiten (F05-S04/AK1, AK2).
//
// Prüft für jedes Paket, das in die ausgelieferte Datei eingeht (alle
// Nicht-Entwicklungsabhängigkeiten laut package-lock.json):
//   1. Die Lizenz steht auf der Liste der erlaubten freien Lizenzen.
//   2. Das Paket ist in Lizenzen-Dritter.md mit Version und Lizenz aufgeführt.
// Exportiert außerdem die Lizenztexte für den Build (vite.config.ts), damit
// sie in der ausgelieferten HTML-Datei mitgeliefert werden.
//
// Aufruf: node Werkzeuge/lizenzen.mjs   (Rückgabewert 1 bei Befund)

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Lizenzen, die eine freie Veröffentlichung erlauben (SPDX-Kennungen). */
export const ERLAUBT = ["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "0BSD"];

/** Laufzeitabhängigkeiten mit Version, Lizenz und Lizenztext. */
export function laufzeitPakete() {
  const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf-8"));
  const pakete = [];
  for (const [pfad, info] of Object.entries(lock.packages)) {
    if (!pfad || info.dev || info.devOptional) continue;
    const name = pfad.replace(/^.*node_modules\//, "");
    const ordner = join(ROOT, pfad);
    const datei = ["LICENSE", "LICENSE.md", "LICENSE.txt", "license"]
      .map((n) => join(ordner, n))
      .find((p) => existsSync(p));
    pakete.push({
      name,
      version: info.version,
      lizenz: info.license,
      text: datei ? readFileSync(datei, "utf-8").trim() : null,
    });
  }
  return pakete;
}

/**
 * Vite ist ein Entwicklungswerkzeug, fügt beim Build aber einen kleinen
 * Rahmen in die Auslieferung ein, etwa für den eingebetteten Worker der
 * Prüfung (Befund N15, Prüfung Phase 13). Deshalb gehört seine Lizenz in den
 * Hinweis; nur der Teil für Vite selbst, ohne die Lizenzen der in Vite
 * gebündelten Pakete, die nicht in die Auslieferung gelangen.
 */
export function viteLizenz() {
  const paket = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf-8"));
  const text = readFileSync(join(ROOT, "node_modules", "vite", "LICENSE.md"), "utf-8");
  const kern = text.split("# Licenses of bundled dependencies")[0].trim();
  return { name: "vite", version: paket.devDependencies.vite, lizenz: "MIT", text: kern };
}

/**
 * Eigene Lizenz des Spiels. Im Arbeitsstand liegt sie als Vorlage der
 * Veröffentlichung, in der Veröffentlichung selbst im Wurzelordner (T304).
 */
export function eigeneLizenz() {
  const datei = ["LICENSE", "Werkzeuge/veroeffentlichung/LICENSE"]
    .map((n) => join(ROOT, n))
    .find((p) => existsSync(p));
  if (!datei) throw new Error("LICENSE fehlt");
  return readFileSync(datei, "utf-8").replaceAll("\r\n", "\n").trim();
}

/** Lizenzhinweis als HTML-Kommentar für den Kopf der ausgelieferten Datei. */
export function lizenzKommentar() {
  const teile = [...laufzeitPakete(), viteLizenz()].map(
    (p) => `${p.name} ${p.version} (${p.lizenz})\n\n${p.text ?? ""}`,
  );
  const inhalt = [
    "Oxydmare steht unter der MIT-Lizenz.",
    eigeneLizenz(),
    "Oxydmare enthält folgende fremde Bestandteile.",
    "Herkunft und Lizenzen: Lizenzen-Dritter.md im Projekt.",
    ...teile,
  ].join("\n\n====\n\n");
  return `<!--\n${inhalt.replaceAll("--", "- -")}\n-->`;
}

function pruefe() {
  const befunde = [];
  const doku = readFileSync(join(ROOT, "Lizenzen-Dritter.md"), "utf-8");
  for (const p of laufzeitPakete()) {
    if (!ERLAUBT.includes(p.lizenz)) {
      befunde.push(`${p.name}: Lizenz ${p.lizenz} nicht auf der Liste der erlaubten`);
    }
    if (!p.text) befunde.push(`${p.name}: kein Lizenztext gefunden`);
    const zeile = new RegExp(
      `^\\|\\s*${p.name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}\\s*\\|\\s*${p.version}\\s*\\|\\s*${p.lizenz}\\s*\\|`,
      "m",
    );
    if (!zeile.test(doku)) {
      befunde.push(`${p.name} ${p.version} (${p.lizenz}) fehlt in Lizenzen-Dritter.md`);
    }
  }
  return befunde;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const befunde = pruefe();
  for (const b of befunde) console.log("Befund:", b);
  const anzahl = laufzeitPakete().length;
  console.log(
    befunde.length
      ? `${befunde.length} Befund(e)`
      : `Lizenzen in Ordnung (${anzahl} Laufzeitpaket(e))`,
  );
  process.exit(befunde.length ? 1 : 0);
}
