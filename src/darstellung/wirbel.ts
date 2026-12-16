import * as THREE from "three";
import type { Quader } from "../physik/kollision";
import type { Bewegungswerte } from "../physik/perle";
import {
  querachsen,
  wirbelhuelle,
  wirbelprofil,
  wirksameWirbelstaerke,
  type Wirbel,
} from "../physik/wirbel";
import { strichlaenge, teilchentempo } from "./stroemung";

// Sichtbarer Wirbel (F06-S05/AK2): kurze Striche ziehen auf Kreisbahnen um
// die Achse, schnell bei halbem Radius, langsam in der Mitte und am Rand.
// Farbe und Strichart wie bei Strömungen, damit der Wirbel als Spielart der
// Strömung erkennbar ist.

/** Striche je Kubikeinheit, höchstens `HOECHSTZAHL` je Wirbel. */
const DICHTE = 0.45;
const HOECHSTZAHL = 600;

export class WirbelDarstellung {
  readonly striche: THREE.LineSegments;
  /** Je Strich: Abstand zur Achse, Winkel, Lage entlang der Achse. */
  private readonly radien: Float32Array;
  private readonly winkel: Float32Array;
  private readonly lage: Float32Array;
  private readonly achsen: ["x" | "y" | "z", "x" | "y" | "z"];

  constructor(
    private readonly wb: Wirbel,
    raum: Quader,
  ) {
    const h = wirbelhuelle(wb, raum);
    const l = h.max[wb.achse] - h.min[wb.achse];
    const volumen = Math.PI * wb.radius * wb.radius * l;
    const zahl = Math.min(HOECHSTZAHL, Math.max(30, Math.round(volumen * DICHTE)));
    this.achsen = querachsen(wb.achse);
    this.radien = new Float32Array(zahl);
    this.winkel = new Float32Array(zahl);
    this.lage = new Float32Array(zahl);
    for (let i = 0; i < zahl; i++) {
      // Gleichmäßig über die Kreisfläche verteilt, ohne die leere Mitte.
      this.radien[i] = wb.radius * Math.sqrt(0.02 + 0.93 * Math.random());
      this.winkel[i] = Math.random() * Math.PI * 2;
      this.lage[i] = h.min[wb.achse] + Math.random() * l;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(zahl * 6), 3),
    );
    this.striche = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({
        color: 0xa8d0d4,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.schreibeStriche();
  }

  /** Anzahl der Striche (für Tests). */
  get anzahl(): number {
    return this.radien.length;
  }

  /** Winkelgeschwindigkeit eines Strichs im Abstand r, rad/s, mit Drehsinn. */
  // Tempo proportional zum Profil: Wo der Wirbel nicht wirkt (Mitte, Rand),
  // stehen die Striche fast still. So zeigt das Bild, wo es trägt.
  // `staerke`: wirksame Stärke nach den aktuellen Reglern (Befund N3, Phase 7).
  drehtempo(r: number, staerke = this.wb.staerke): number {
    const f = wirbelprofil(r, this.wb.radius);
    return (this.wb.drehsinn * teilchentempo(staerke) * f) / Math.max(r, 0.1);
  }

  /** Mit den aktuellen Bewegungswerten kreisen die Striche so schnell wie das Wasser. */
  aktualisiere(dt: number, w?: Bewegungswerte): void {
    const staerke = wirksameWirbelstaerke(this.wb, w);
    for (let i = 0; i < this.radien.length; i++) {
      this.winkel[i] =
        (this.winkel[i]! + this.drehtempo(this.radien[i]!, staerke) * dt) % (Math.PI * 2);
    }
    this.schreibeStriche();
  }

  private schreibeStriche(): void {
    const p = this.striche.geometry.getAttribute("position") as THREE.BufferAttribute;
    const z = p.array as Float32Array;
    const [u, v] = this.achsen;
    const m = this.wb.mitte;
    const ort = (r: number, w: number, lage: number, ziel: number) => {
      const punkt = { x: 0, y: 0, z: 0 };
      punkt[this.wb.achse] = lage;
      punkt[u] = m[u] + r * Math.cos(w);
      punkt[v] = m[v] + r * Math.sin(w);
      z[ziel] = punkt.x;
      z[ziel + 1] = punkt.y;
      z[ziel + 2] = punkt.z;
    };
    for (let i = 0; i < this.radien.length; i++) {
      const r = this.radien[i]!;
      const w = this.winkel[i]!;
      // Strichlänge nach der örtlichen Stärke, als Bogen in Drehrichtung.
      const f = wirbelprofil(r, this.wb.radius);
      const bogen =
        (this.wb.drehsinn * strichlaenge(this.wb.staerke) * (0.4 + 0.6 * f)) /
        Math.max(r, 0.1);
      ort(r, w, this.lage[i]!, i * 6);
      ort(r, w + bogen, this.lage[i]!, i * 6 + 3);
    }
    p.needsUpdate = true;
  }
}
