import * as THREE from "three";
import type { Kontakt } from "../physik/kollision";
import type { V3 } from "../physik/vektor";
import { FARBE_GOLD, FARBE_GOLD_HELL } from "./szene";

// Darstellung der Perle mit Lichtschein, Höhenmarke und Aufprallpuls.
//   - Lichtschein: warmes Licht an der Perle, beleuchtet die nahe Umgebung
//     und gibt Tiefe im dunklen Raum.
//   - Höhenmarke: feines Lot zum Boden und ein Ring auf dem Boden. Zeigt,
//     wo die Perle über dem Boden steht (Orientierung im Raum, F01-S05).
//   - Aufprallpuls: goldener Ring an der Wand, der sich ausdehnt und
//     verblasst (F01-S06/AK4).

const PULS_DAUER = 0.45;

interface Puls {
  mesh: THREE.Mesh;
  alter: number;
  staerke: number;
}

export class PerlenDarstellung {
  readonly gruppe = new THREE.Group();
  private readonly kugel: THREE.Mesh;

  /** Schimmer an oder aus (Grafikqualität, F05-S02/AK3). */
  setzeSchimmer(an: boolean): void {
    const m = this.kugel.material as THREE.MeshPhysicalMaterial;
    m.sheen = an ? 0.4 : 0;
    m.iridescence = an ? 0.15 : 0;
  }
  private readonly lot: THREE.Line;
  private readonly bodenring: THREE.Mesh;
  private readonly pulse: Puls[] = [];
  /** Zahl aller bisher ausgelösten Pulse (für Tests). */
  pulseGesamt = 0;

  constructor(
    private readonly szene: THREE.Scene,
    radius: number,
  ) {
    this.kugel = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 64, 48),
      // Schwarze, glänzende Perle mit goldenem Schimmer (F03-S01/AK3):
      // Klarlack für den Glanz, goldener Schimmer an den Rändern (sheen),
      // dazu die goldenen Spiegelungen der Umgebung.
      new THREE.MeshPhysicalMaterial({
        color: 0x030303,
        roughness: 0.1,
        metalness: 0.0,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        sheen: 0.4,
        sheenColor: new THREE.Color(FARBE_GOLD),
        sheenRoughness: 0.35,
        iridescence: 0.15,
      }),
    );
    const schein = new THREE.PointLight(FARBE_GOLD_HELL, 6, 14, 1.6);
    schein.position.set(0, radius * 1.6, 0);
    this.kugel.add(schein);

    const lotGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -1, 0),
    ]);
    this.lot = new THREE.Line(
      lotGeo,
      new THREE.LineBasicMaterial({
        color: FARBE_GOLD,
        transparent: true,
        opacity: 0.35,
      }),
    );
    this.bodenring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.8, radius, 48),
      new THREE.MeshBasicMaterial({
        color: FARBE_GOLD_HELL,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.bodenring.rotation.x = -Math.PI / 2;
    this.gruppe.add(this.kugel, this.lot, this.bodenring);
    szene.add(this.gruppe);
  }

  /** Setzt Perle und Höhenmarke; `boden` ist die Höhe des Bodens unter der Perle. */
  setze(pos: V3, boden: number, radius: number): void {
    this.kugel.position.set(pos.x, pos.y, pos.z);
    const hoehe = Math.max(0, pos.y - radius - boden);
    this.lot.position.set(pos.x, pos.y - radius, pos.z);
    this.lot.scale.y = Math.max(hoehe, 1e-3);
    this.lot.visible = hoehe > 0.05;
    this.bodenring.position.set(pos.x, boden + 0.01, pos.z);
    // Der Ring wird mit zunehmender Höhe größer und blasser.
    const s = 1 + hoehe * 0.15;
    this.bodenring.scale.set(s, s, s);
    (this.bodenring.material as THREE.MeshBasicMaterial).opacity =
      0.6 / (1 + hoehe * 0.25);
  }

  /** Lässt die Perle dem Rollen folgend drehen, als Bewegungshinweis. */
  rolle(vel: V3, radius: number, dt: number): void {
    const achse = new THREE.Vector3(vel.z, 0, -vel.x);
    const tempo = achse.length();
    if (tempo < 1e-6) return;
    this.kugel.rotateOnWorldAxis(achse.normalize(), (tempo / radius) * dt);
  }

  puls(k: Kontakt, staerke: number): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.42, 48),
      new THREE.MeshBasicMaterial({
        color: FARBE_GOLD_HELL,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const n = new THREE.Vector3(k.normale.x, k.normale.y, k.normale.z);
    mesh.position.set(k.punkt.x, k.punkt.y, k.punkt.z).addScaledVector(n, 0.02);
    mesh.lookAt(mesh.position.clone().add(n));
    this.szene.add(mesh);
    this.pulse.push({ mesh, alter: 0, staerke });
    this.pulseGesamt++;
  }

  aktualisiere(dt: number): void {
    for (let i = this.pulse.length - 1; i >= 0; i--) {
      const p = this.pulse[i]!;
      p.alter += dt;
      const t = p.alter / PULS_DAUER;
      if (t >= 1) {
        this.szene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.pulse.splice(i, 1);
        continue;
      }
      const s = 1 + t * (1 + 2 * p.staerke);
      p.mesh.scale.set(s, s, s);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity =
        0.9 * (1 - t) * (0.4 + p.staerke);
    }
  }

  get anzahlPulse(): number {
    return this.pulseGesamt;
  }
}
