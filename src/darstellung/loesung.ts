import * as THREE from "three";
import type { V3 } from "../physik/vektor";
import { FARBE_GOLD_HELL, GRUNDLICHT, GRUNDNEBEL, type Grundszene } from "./szene";

// Inszenierung einer gelösten Kammer (F02-S03/AK2): ruhig, aber
// eindrucksvoll. Über einige Sekunden wird das Licht heller und der Nebel
// lichter, aus jeder Muschel steigen Sauerstoffbläschen auf. Bei „Ruhige
// Kamera“ entfallen die Bläschen, das Licht bleibt.

/** Dauer, bis die Kammer ganz erhellt ist, in Sekunden. */
export const LOESUNGSDAUER = 3;
const ZIELLICHT = 1.7;
const ZIELNEBEL = 0.012;
const BLASEN_JE_MUSCHEL = 40;

/** Weicher Verlauf 0 → 1 über die Dauer (Anfang und Ende sanft). */
export function verlauf(t: number): number {
  const x = Math.min(1, Math.max(0, t / LOESUNGSDAUER));
  return x * x * (3 - 2 * x);
}

export class Loesungsinszenierung {
  private zeit = -1;
  private blasen: THREE.Points | null = null;
  private geschwindigkeit: Float32Array = new Float32Array();

  constructor(private readonly g: Grundszene) {}

  get laeuft(): boolean {
    return this.zeit >= 0;
  }

  /** Startet die Inszenierung an den Plätzen der Muscheln. */
  starte(quellen: V3[], mitBlasen: boolean): void {
    this.zuruecksetzen();
    this.zeit = 0;
    if (!mitBlasen) return;
    const n = quellen.length * BLASEN_JE_MUSCHEL;
    const pos = new Float32Array(n * 3);
    this.geschwindigkeit = new Float32Array(n);
    quellen.forEach((q, i) => {
      for (let j = 0; j < BLASEN_JE_MUSCHEL; j++) {
        const k = i * BLASEN_JE_MUSCHEL + j;
        pos[k * 3] = q.x + (Math.random() - 0.5) * 0.8;
        pos[k * 3 + 1] = q.y - Math.random() * 2;
        pos[k * 3 + 2] = q.z + (Math.random() - 0.5) * 0.8;
        this.geschwindigkeit[k] = 1 + Math.random() * 1.5;
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.blasen = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: FARBE_GOLD_HELL,
        size: 0.09,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.g.szene.add(this.blasen);
  }

  aktualisiere(dt: number): void {
    if (this.zeit < 0) return;
    this.zeit += dt;
    const v = verlauf(this.zeit);
    this.g.himmel.intensity = GRUNDLICHT + (ZIELLICHT - GRUNDLICHT) * v;
    this.g.nebel.density = GRUNDNEBEL + (ZIELNEBEL - GRUNDNEBEL) * v;
    if (this.blasen) {
      const p = this.blasen.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        p.setY(k, p.getY(k) + this.geschwindigkeit[k]! * dt);
        p.setX(k, p.getX(k) + Math.sin(this.zeit * 3 + k) * 0.15 * dt);
      }
      p.needsUpdate = true;
      (this.blasen.material as THREE.PointsMaterial).opacity =
        0.85 * (1 - Math.min(1, this.zeit / (LOESUNGSDAUER * 2)));
    }
  }

  /** Stellt Licht und Nebel der Kammer wieder her und entfernt die Bläschen. */
  zuruecksetzen(): void {
    this.zeit = -1;
    this.g.himmel.intensity = GRUNDLICHT;
    this.g.nebel.density = GRUNDNEBEL;
    if (this.blasen) {
      this.g.szene.remove(this.blasen);
      this.blasen.geometry.dispose();
      (this.blasen.material as THREE.Material).dispose();
      this.blasen = null;
    }
  }
}
