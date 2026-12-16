import * as THREE from "three";
import type { Quader } from "../physik/kollision";
import type { Kammer } from "../welt/testkammer";
import { FARBE_GOLD } from "./szene";

// Darstellung der Kammer. Ein feines goldenes Raster auf Wänden, Boden und
// Decke macht Bewegung, Richtung und Höhe im dunklen Raum erkennbar. Jede
// vierte Linie ist kräftiger. Die Textur entsteht im Programm.

const RASTER_EINHEITEN = 4;

function rastertextur(): THREE.CanvasTexture {
  const g = 256;
  const c = document.createElement("canvas");
  c.width = c.height = g;
  const k = c.getContext("2d")!;
  k.fillStyle = "#000000";
  k.fillRect(0, 0, g, g);
  const feld = g / RASTER_EINHEITEN;
  for (let i = 0; i < RASTER_EINHEITEN; i++) {
    const kraeftig = i === 0;
    k.fillStyle = kraeftig ? "rgba(236,210,140,0.9)" : "rgba(201,162,74,0.35)";
    const dicke = kraeftig ? 3 : 1.5;
    k.fillRect(i * feld, 0, dicke, g);
    k.fillRect(0, i * feld, g, dicke);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function flaeche(
  breite: number,
  hoehe: number,
  textur: THREE.Texture,
  position: THREE.Vector3,
  drehung: THREE.Euler,
): THREE.Mesh {
  const t = textur.clone();
  t.needsUpdate = true;
  t.repeat.set(breite / RASTER_EINHEITEN, hoehe / RASTER_EINHEITEN);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(breite, hoehe),
    // Dunkle, matt polierte Flächen: Sie spiegeln das Licht nur weich.
    new THREE.MeshStandardMaterial({
      color: 0x0b0a08,
      roughness: 0.6,
      metalness: 0.35,
      emissive: FARBE_GOLD,
      emissiveMap: t,
      emissiveIntensity: 0.45,
    }),
  );
  m.position.copy(position);
  m.rotation.copy(drehung);
  return m;
}

/**
 * Setzt die Texturkoordinaten eines Quaders auf Weltmaß: eine Rasterzelle
 * der Textur entspricht wie bei den Kammerflächen `RASTER_EINHEITEN`
 * Einheiten, und die Linien liegen auf demselben Weltraster. So wirkt eine
 * große Trennwand wie eine Wand und nicht wie eine Lücke im Raum.
 */
function weltraster(geo: THREE.BoxGeometry, mitte: THREE.Vector3): void {
  const pos = geo.getAttribute("position");
  const normale = geo.getAttribute("normal");
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + mitte.x;
    const y = pos.getY(i) + mitte.y;
    const z = pos.getZ(i) + mitte.z;
    const nx = Math.abs(normale.getX(i));
    const ny = Math.abs(normale.getY(i));
    const [u, v] = nx > 0.5 ? [z, y] : ny > 0.5 ? [x, z] : [x, y];
    uv.setXY(i, u / RASTER_EINHEITEN, v / RASTER_EINHEITEN);
  }
  uv.needsUpdate = true;
}

function hindernis(q: Quader, raster: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const groesse = new THREE.Vector3(
    q.max.x - q.min.x,
    q.max.y - q.min.y,
    q.max.z - q.min.z,
  );
  const mitte = new THREE.Vector3(
    (q.min.x + q.max.x) / 2,
    (q.min.y + q.max.y) / 2,
    (q.min.z + q.max.z) / 2,
  );
  const geo = new THREE.BoxGeometry(groesse.x, groesse.y, groesse.z);
  weltraster(geo, mitte);
  const koerper = new THREE.Mesh(
    geo,
    // Polierter, dunkler Metallkörper mit goldenen Lichtkanten (F03-S01/AK2).
    // Bei Metall färbt die Grundfarbe die Spiegelung: dunkles Bronze statt Schwarz.
    // Das Raster ist schwächer als auf den Kammerflächen, damit Hindernisse
    // sich vom Raum abheben.
    new THREE.MeshStandardMaterial({
      color: 0x3a3020,
      roughness: 0.34,
      metalness: 0.92,
      emissive: FARBE_GOLD,
      emissiveMap: raster,
      emissiveIntensity: 0.28,
    }),
  );
  const kanten = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color: FARBE_GOLD, transparent: true, opacity: 0.6 }),
  );
  g.add(koerper, kanten);
  g.position.copy(mitte);
  return g;
}

export function erzeugeKammer(k: Kammer): THREE.Group {
  const g = new THREE.Group();
  g.name = k.name;
  const { min, max } = k.raum;
  const b = max.x - min.x;
  const h = max.y - min.y;
  const t = max.z - min.z;
  const mx = (min.x + max.x) / 2;
  const my = (min.y + max.y) / 2;
  const mz = (min.z + max.z) / 2;
  const tex = rastertextur();
  const V = THREE.Vector3;
  const E = THREE.Euler;
  const hp = Math.PI / 2;
  g.add(
    flaeche(b, t, tex, new V(mx, min.y, mz), new E(-hp, 0, 0)), // Boden
    flaeche(b, t, tex, new V(mx, max.y, mz), new E(hp, 0, 0)), // Decke
    flaeche(b, h, tex, new V(mx, my, min.z), new E(0, 0, 0)), // hinten
    flaeche(b, h, tex, new V(mx, my, max.z), new E(0, Math.PI, 0)), // vorn
    flaeche(t, h, tex, new V(min.x, my, mz), new E(0, hp, 0)), // links
    flaeche(t, h, tex, new V(max.x, my, mz), new E(0, -hp, 0)), // rechts
  );
  // Eine gemeinsame Textur für alle Hindernisse; die Wiederholung steckt in
  // den Texturkoordinaten.
  const raster = tex.clone();
  raster.needsUpdate = true;
  // Röhrenwände zeichnet die Röhre selbst als Glas (F06-S04/AK2).
  const roehrenwaende = new Set((k.roehren ?? []).flatMap((r) => r.waende));
  for (const q of k.hindernisse) if (!roehrenwaende.has(q)) g.add(hindernis(q, raster));
  return g;
}
