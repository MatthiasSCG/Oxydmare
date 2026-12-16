import * as THREE from "three";
import type { Quader } from "../physik/kollision";
import type { V3 } from "../physik/vektor";
import { leuchttextur } from "./muschel";
import { FARBE_GOLD } from "./szene";

// Tiefsee-Atmosphäre (F03-S02):
//   - Schwebeteilchen in einem Würfel um die Kamera machen das Wasser und die
//     eigene Bewegung sichtbar (AK2).
//   - Goldene Lichtakzente an Wänden und in den oberen Ecken dienen der
//     Orientierung (AK3).
//   - Die Perle hinterlässt eine dezente Spur aus Bläschen (AK4).
// Die Wassertrübung mit der Entfernung (AK1) entsteht durch den Nebel der
// Grundszene.

/** Kantenlänge des Würfels um die Kamera, in dem die Schwebeteilchen liegen. */
export const TEILCHENWUERFEL = 18;
/** Ab diesem Tempo hinterlässt die Perle eine Spur, Einheiten/s. */
export const SPUR_AB = 0.6;
/** Bläschen je Sekunde und Einheit Tempo über der Schwelle. */
export const SPUR_DICHTE = 5;
export const SPUR_LEBEN = 1.2;

/** Hält einen Wert im Bereich mitte ± kante/2, indem er am Rand umklappt. */
export function umklappen(w: number, mitte: number, kante: number): number {
  const h = kante / 2;
  let x = w;
  while (x < mitte - h) x += kante;
  while (x > mitte + h) x -= kante;
  return x;
}

/** Zahl neuer Bläschen in einem Bildschritt; `rest` trägt Bruchteile weiter. */
export function neueBlasen(tempo: number, dt: number, rest: number): [number, number] {
  const menge = rest + Math.max(0, tempo - SPUR_AB) * SPUR_DICHTE * dt;
  const ganz = Math.floor(menge);
  return [ganz, menge - ganz];
}

/** Orte der Lichtakzente: obere Ecken und Wandmitten in zwei Dritteln Höhe. */
export function lichtorte(raum: Quader): V3[] {
  const { min, max } = raum;
  const oben = max.y - 0.8;
  const mitte = min.y + (max.y - min.y) * 0.66;
  const r = 0.6;
  const mx = (min.x + max.x) / 2;
  const mz = (min.z + max.z) / 2;
  return [
    { x: min.x + r, y: oben, z: min.z + r },
    { x: max.x - r, y: oben, z: min.z + r },
    { x: min.x + r, y: oben, z: max.z - r },
    { x: max.x - r, y: oben, z: max.z - r },
    { x: mx, y: mitte, z: min.z + r },
    { x: mx, y: mitte, z: max.z - r },
    { x: min.x + r, y: mitte, z: mz },
    { x: max.x - r, y: mitte, z: mz },
  ];
}

export class Tiefsee {
  readonly gruppe = new THREE.Group();
  private teilchen: THREE.Points;
  private readonly spur: THREE.Points;
  private readonly spurPos: Float32Array;
  private readonly spurAlter: Float32Array;
  private naechste = 0;
  private rest = 0;
  private lichter = new THREE.Group();
  /** Spur und Teilchenbewegung abgeschaltet (ruhige Kamera). */
  ruhig = false;

  constructor(
    teilchenzahl: number,
    private readonly spurmenge = 300,
  ) {
    this.teilchen = this.erzeugeTeilchen(teilchenzahl);
    this.spurPos = new Float32Array(spurmenge * 3).fill(1e6);
    this.spurAlter = new Float32Array(spurmenge).fill(SPUR_LEBEN);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.spurPos, 3));
    this.spur = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        // Weiche, runde Teilchen statt Quadrate
        map: leuchttextur(),
        color: 0xecd28c,
        size: 0.12,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.spur.frustumCulled = false;
    this.gruppe.add(this.teilchen, this.spur, this.lichter);
  }

  private erzeugeTeilchen(zahl: number): THREE.Points {
    const pos = new Float32Array(zahl * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = (Math.random() - 0.5) * TEILCHENWUERFEL;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        // Weiche, runde Teilchen statt Quadrate
        map: leuchttextur(),
        color: 0xd8c08a,
        size: 0.07,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );
    p.frustumCulled = false;
    return p;
  }

  /** Ändert die Zahl der Schwebeteilchen (Grafikqualität, T045). */
  setzeTeilchenzahl(zahl: number): void {
    this.gruppe.remove(this.teilchen);
    this.teilchen.geometry.dispose();
    (this.teilchen.material as THREE.Material).dispose();
    this.teilchen = this.erzeugeTeilchen(zahl);
    this.gruppe.add(this.teilchen);
  }

  get teilchenzahl(): number {
    return this.teilchen.geometry.getAttribute("position").count;
  }

  /** Setzt die Lichtakzente für eine Kammer. */
  setzeLichter(raum: Quader): void {
    for (const s of this.lichter.children)
      ((s as THREE.Sprite).material as THREE.Material).dispose();
    this.lichter.clear();
    for (const o of lichtorte(raum)) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: leuchttextur(),
          color: FARBE_GOLD,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      s.position.set(o.x, o.y, o.z);
      s.scale.setScalar(1.4);
      this.lichter.add(s);
    }
  }

  /** Erste Teilchenposition (für Tests der Drift). */
  get erstesTeilchen(): [number, number, number] {
    const a = this.teilchen.geometry.getAttribute("position").array as Float32Array;
    return [a[0]!, a[1]!, a[2]!];
  }

  get anzahlKinder(): number {
    return this.gruppe.children.length;
  }

  get anzahlLichter(): number {
    return this.lichter.children.length;
  }

  get aktiveBlasen(): number {
    let n = 0;
    for (const a of this.spurAlter) if (a < SPUR_LEBEN) n++;
    return n;
  }

  aktualisiere(kamera: V3, perle: V3, tempo: number, dt: number): void {
    // Schwebeteilchen bleiben im Würfel um die Kamera; das Wasser wirkt endlos.
    const p = this.teilchen.geometry.getAttribute("position") as THREE.BufferAttribute;
    const a = p.array as Float32Array;
    const drift = this.ruhig ? 0 : 0.05 * dt;
    for (let i = 0; i < a.length; i += 3) {
      a[i] = umklappen(a[i]! + Math.sin(i) * drift, kamera.x, TEILCHENWUERFEL);
      a[i + 1] = umklappen(a[i + 1]! + drift, kamera.y, TEILCHENWUERFEL);
      a[i + 2] = umklappen(a[i + 2]! + Math.cos(i) * drift, kamera.z, TEILCHENWUERFEL);
    }
    p.needsUpdate = true;

    // Spur der Perle
    const [neu, rest] = this.ruhig ? [0, 0] : neueBlasen(tempo, dt, this.rest);
    this.rest = rest;
    for (let k = 0; k < neu; k++) {
      const i = this.naechste;
      this.naechste = (i + 1) % this.spurmenge;
      this.spurPos[i * 3] = perle.x + (Math.random() - 0.5) * 0.5;
      this.spurPos[i * 3 + 1] = perle.y + (Math.random() - 0.5) * 0.5;
      this.spurPos[i * 3 + 2] = perle.z + (Math.random() - 0.5) * 0.5;
      this.spurAlter[i] = 0;
    }
    for (let i = 0; i < this.spurmenge; i++) {
      if (this.spurAlter[i]! >= SPUR_LEBEN) continue;
      this.spurAlter[i] = this.spurAlter[i]! + dt;
      this.spurPos[i * 3 + 1] = this.spurPos[i * 3 + 1]! + 0.5 * dt;
      if (this.spurAlter[i]! >= SPUR_LEBEN) this.spurPos[i * 3 + 1] = 1e6;
    }
    (this.spur.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate =
      true;
  }
}
