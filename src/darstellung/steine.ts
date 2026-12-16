import * as THREE from "three";
import type { V3 } from "../physik/vektor";
import { SOCKEL_RADIUS, STEIN_RADIUS, type SockelPlatz } from "../welt/testkammer";
import { leuchttextur } from "./muschel";
import { FARBE_GOLD, FARBE_GOLD_HELL } from "./szene";

// Leuchtsteine und Sockel (F06-S10, T136). Ein Stein ist eine kleine,
// warm leuchtende Kugel; getragen schwebt er hinter der Perle her. Ein Sockel
// ist eine dunkle Säule mit goldenem Ring und einer Mulde, die aufleuchtet,
// sobald ein Stein darin liegt.

export class SteinDarstellung {
  readonly gruppe = new THREE.Group();
  private readonly steine: THREE.Mesh[] = [];
  private readonly mulden: THREE.MeshStandardMaterial[] = [];

  constructor(steine: readonly V3[], sockel: readonly SockelPlatz[]) {
    const steinstoff = new THREE.MeshStandardMaterial({
      color: 0x3a2c10,
      emissive: FARBE_GOLD_HELL,
      emissiveIntensity: 1.1,
      roughness: 0.3,
    });
    for (const p of steine) {
      const stein = new THREE.Mesh(
        new THREE.IcosahedronGeometry(STEIN_RADIUS, 1),
        steinstoff,
      );
      stein.position.set(p.x, p.y, p.z);
      const leuchten = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: leuchttextur(),
          color: FARBE_GOLD_HELL,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      leuchten.scale.setScalar(STEIN_RADIUS * 6);
      stein.add(leuchten);
      this.steine.push(stein);
      this.gruppe.add(stein);
    }
    const saeule = new THREE.MeshStandardMaterial({
      color: 0x1a150c,
      metalness: 0.7,
      roughness: 0.35,
    });
    const ring = new THREE.MeshBasicMaterial({ color: FARBE_GOLD });
    for (const s of sockel) {
      const g = new THREE.Group();
      const koerper = new THREE.Mesh(
        new THREE.CylinderGeometry(
          SOCKEL_RADIUS,
          SOCKEL_RADIUS * 1.2,
          SOCKEL_RADIUS * 1.6,
          24,
        ),
        saeule,
      );
      const rand = new THREE.Mesh(
        new THREE.TorusGeometry(SOCKEL_RADIUS, 0.04, 8, 40),
        ring,
      );
      rand.rotation.x = Math.PI / 2;
      rand.position.y = SOCKEL_RADIUS * 0.8;
      const muldenstoff = new THREE.MeshStandardMaterial({
        color: 0x0a0805,
        emissive: FARBE_GOLD,
        emissiveIntensity: 0.1,
      });
      const mulde = new THREE.Mesh(
        new THREE.CircleGeometry(SOCKEL_RADIUS * 0.7, 24),
        muldenstoff,
      );
      mulde.rotation.x = -Math.PI / 2;
      mulde.position.y = SOCKEL_RADIUS * 0.81;
      this.mulden.push(muldenstoff);
      g.add(koerper, rand, mulde);
      g.position.set(s.pos.x, s.pos.y, s.pos.z);
      this.gruppe.add(g);
    }
  }

  setzeStein(i: number, p: V3): void {
    this.steine[i]?.position.set(p.x, p.y, p.z);
  }

  setzeSockel(j: number, belegt: boolean): void {
    const m = this.mulden[j];
    if (!m) return;
    m.emissive.setHex(belegt ? FARBE_GOLD_HELL : FARBE_GOLD);
    m.emissiveIntensity = belegt ? 1.2 : 0.1;
  }

  /** Für Tests: Leuchtet die Mulde des Sockels (belegt, F05-S05/AK4)? */
  get sockelLeuchten(): boolean[] {
    return this.mulden.map((m) => m.emissiveIntensity > 0.5);
  }

  /** Für Tests: angezeigte Orte der Steine. */
  get orte(): V3[] {
    return this.steine.map((s) => ({
      x: s.position.x,
      y: s.position.y,
      z: s.position.z,
    }));
  }
}
