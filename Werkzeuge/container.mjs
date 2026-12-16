// Führt einen Befehl im Playwright-Container aus (T111).
//
// Aufruf: node Werkzeuge/container.mjs <Befehl> [Argumente ...]
// Beispiel: node Werkzeuge/container.mjs npm run test:e2e:innen
//
// Browser laufen in diesem Projekt nur im Container, nie direkt auf dem
// Entwicklungsrechner: Der Zeigerfang des Spiels (Pointer Lock) hielte dort
// den echten Mauszeiger im Browserfenster fest. Der Container hat keinen Zugriff auf Desktop, Maus und
// Tastatur des Rechners.
//
// Ablauf: Abbild bauen (zwischengespeichert, nach dem ersten Mal schnell),
// dann `docker run --rm --ipc=host` mit dem Projekt als Volume unter /app.
// /app/node_modules wird durch ein anonymes Volume aus dem Abbild überdeckt,
// damit die Windows-Module des Projektordners unberührt bleiben; --rm
// entfernt es nach dem Lauf wieder.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const befehl = process.argv.slice(2);
if (befehl.length === 0) {
  console.error("Aufruf: node Werkzeuge/container.mjs <Befehl> [Argumente ...]");
  process.exit(2);
}

// Abbild und Projekt müssen dieselbe Playwright-Version haben, sonst passen
// die Browser im Abbild nicht zur Bibliothek.
const paket = JSON.parse(readFileSync("package.json", "utf-8"));
const version = paket.devDependencies?.["@playwright/test"];
const dockerfile = readFileSync("Werkzeuge/container/Dockerfile", "utf-8");
const basis = /^FROM mcr\.microsoft\.com\/playwright:v([^\s-]+)-noble\s*$/m.exec(dockerfile);
if (!basis || basis[1] !== version) {
  console.error(
    `Versionen passen nicht: @playwright/test ${version}, Abbild ${basis?.[1] ?? "unbekannt"}. ` +
      "Werkzeuge/container/Dockerfile anpassen.",
  );
  process.exit(2);
}
const bild = `oxydmare-pruefung:${version}`;

const lauf = (args, stdio) => spawnSync("docker", args, { stdio });

const gebaut = lauf(
  ["build", "--quiet", "-t", bild, "-f", "Werkzeuge/container/Dockerfile", "."],
  ["ignore", "ignore", "inherit"],
);
if (gebaut.error || gebaut.status !== 0) {
  console.error(
    "Abbild ließ sich nicht bauen. Läuft Docker Desktop? " + (gebaut.error?.message ?? ""),
  );
  process.exit(gebaut.status || 1);
}

const ergebnis = lauf(
  [
    "run",
    "--rm",
    "--ipc=host",
    "-v",
    `${process.cwd()}:/app`,
    "-v",
    "/app/node_modules",
    "-w",
    "/app",
    bild,
    ...befehl,
  ],
  "inherit",
);
process.exit(ergebnis.status ?? 1);
