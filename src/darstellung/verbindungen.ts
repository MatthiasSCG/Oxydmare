import * as THREE from "three";
import { entsorge } from "./entsorgen";
import type { V3 } from "../physik/vektor";

// Verbindungen im Editor (F07-S04/AK3, T233): goldene Linien von jedem
// Schalter, Lichtauge und Sockel zu seinem Tor. Nur beim Bauen sichtbar, auch
// durch Wände, damit eine Verbindung hinter einer Trennwand zu erkennen ist.

const FARBE = 0xffd66b;

export class Verbindungslinien {
  private linien: THREE.LineSegments | null = null;
  /** Zahl der gezeigten Linien, für Tests. */
  anzahl = 0;

  constructor(private readonly szene: THREE.Scene) {}

  zeige(paare: readonly [V3, V3][]): void {
    if (this.linien) {
      this.szene.remove(this.linien);
      entsorge(this.linien, false);
      this.linien = null;
    }
    this.anzahl = paare.length;
    if (paare.length === 0) return;
    const punkte = paare.flatMap(([a, b]) => [a.x, a.y, a.z, b.x, b.y, b.z]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(punkte, 3));
    this.linien = new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({
        color: FARBE,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      }),
    );
    this.linien.renderOrder = 10;
    this.szene.add(this.linien);
  }
}
