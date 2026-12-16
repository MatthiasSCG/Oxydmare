import * as THREE from "three";
import { HOECHSTE_REFLEXIONEN } from "../physik/strahl";
import type { V3 } from "../physik/vektor";
import {
  AUGE_RADIUS,
  SPIEGEL_RADIUS,
  type Lichtauge,
  type Lichtquelle,
  type SpiegelPlatz,
} from "../welt/testkammer";
import { leuchttextur } from "./muschel";
import { FARBE_GOLD, FARBE_GOLD_HELL } from "./szene";

// Lichtstrahl, Spiegelmuscheln und Lichtaugen im Spiel (F06-S09, T134),
// aufbauend auf der Darstellung des Spikes (T072): ein heller Kern mit
// weichem Schein je Strahlabschnitt. Die Abschnitte werden einmal angelegt
// und je Bild nur verschoben und gestreckt, weil die Perle den Strahl
// laufend unterbrechen kann.

const OBEN = new THREE.Vector3(0, 1, 0);
const vec = (p: V3) => new THREE.Vector3(p.x, p.y, p.z);

/** Ein Strahl als Kette wiederverwendbarer Abschnitte. */
class StrahlKette {
  readonly gruppe = new THREE.Group();
  private readonly abschnitte: [THREE.Mesh, THREE.Mesh][] = [];
  /** Zahl der sichtbaren Abschnitte (für Tests). */
  sichtbar = 0;

  constructor(kern: THREE.Material, schein: THREE.Material) {
    const kernGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 10, 1, true);
    const scheinGeo = new THREE.CylinderGeometry(0.14, 0.14, 1, 12, 1, true);
    for (let i = 0; i < HOECHSTE_REFLEXIONEN + 1; i++) {
      // Alle Abschnitte teilen sich Geometrie und Material.
      const a = new THREE.Mesh(i === 0 ? kernGeo : kernGeo, kern);
      const b = new THREE.Mesh(scheinGeo, schein);
      a.visible = b.visible = false;
      this.abschnitte.push([a, b]);
      this.gruppe.add(a, b);
    }
  }

  setze(punkte: readonly V3[]): void {
    this.sichtbar = Math.min(this.abschnitte.length, Math.max(0, punkte.length - 1));
    this.abschnitte.forEach(([a, b], i) => {
      const an = i < this.sichtbar;
      a.visible = b.visible = an;
      if (!an) return;
      const p = vec(punkte[i]!);
      const q = vec(punkte[i + 1]!);
      const l = Math.max(1e-4, p.distanceTo(q));
      for (const m of [a, b]) {
        m.position.copy(p).add(q).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(OBEN, q.clone().sub(p).normalize());
        m.scale.set(1, l, 1);
      }
    });
  }
}

export class LichtDarstellung {
  readonly gruppe = new THREE.Group();
  private readonly ketten: StrahlKette[];
  private readonly deckel: THREE.Mesh[] = [];
  private readonly augenstoff: THREE.MeshStandardMaterial[] = [];
  private readonly augenschein: THREE.Sprite[] = [];
  private zeit = 0;

  constructor(
    lichter: readonly Lichtquelle[],
    spiegel: readonly SpiegelPlatz[],
    augen: readonly Lichtauge[],
    /** Weitere Strahlen ohne Qualle, etwa aus Lichtsockeln (F06-S10, T136). */
    zusatzstrahlen = 0,
  ) {
    const kern = new THREE.MeshBasicMaterial({
      color: FARBE_GOLD_HELL,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const schein = new THREE.MeshBasicMaterial({
      color: FARBE_GOLD,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.ketten = Array.from(
      { length: lichter.length + zusatzstrahlen },
      () => new StrahlKette(kern, schein),
    );
    for (const k of this.ketten) this.gruppe.add(k.gruppe);

    // Leuchtquallen: heller Körper mit weichem Leuchten.
    for (const l of lichter) {
      const qualle = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
        new THREE.MeshStandardMaterial({
          color: 0x2a2010,
          emissive: FARBE_GOLD_HELL,
          emissiveIntensity: 0.9,
          transparent: true,
          opacity: 0.85,
        }),
      );
      qualle.position.set(l.pos.x, l.pos.y, l.pos.z);
      qualle.quaternion.setFromUnitVectors(OBEN, vec(l.richtung).negate().normalize());
      const leuchten = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: leuchttextur(),
          color: FARBE_GOLD_HELL,
          transparent: true,
          opacity: 0.7,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      leuchten.scale.setScalar(1.6);
      qualle.add(leuchten);
      this.gruppe.add(qualle);
    }

    // Spiegelmuscheln: polierte Scheibe mit Goldrand; zugeklappt deckt eine
    // dunkle Schale die Vorderseite ab.
    const glanz = new THREE.MeshStandardMaterial({
      color: 0xb8c4c8,
      metalness: 1,
      roughness: 0.06,
    });
    const rand = new THREE.MeshBasicMaterial({ color: FARBE_GOLD });
    const schale = new THREE.MeshStandardMaterial({
      color: 0x14100a,
      metalness: 0.6,
      roughness: 0.4,
      emissive: FARBE_GOLD,
      emissiveIntensity: 0.08,
    });
    for (const s of spiegel) {
      const g = new THREE.Group();
      const scheibe = new THREE.Mesh(
        new THREE.CylinderGeometry(SPIEGEL_RADIUS, SPIEGEL_RADIUS, 0.06, 40),
        glanz,
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(SPIEGEL_RADIUS, 0.04, 8, 48),
        rand,
      );
      ring.rotation.x = Math.PI / 2;
      const deckel = new THREE.Mesh(
        new THREE.SphereGeometry(
          SPIEGEL_RADIUS * 1.02,
          32,
          12,
          0,
          Math.PI * 2,
          0,
          Math.PI / 2,
        ),
        schale,
      );
      deckel.scale.y = 0.35;
      deckel.visible = !s.offen;
      this.deckel.push(deckel);
      g.add(scheibe, ring, deckel);
      g.position.set(s.pos.x, s.pos.y, s.pos.z);
      g.quaternion.setFromUnitVectors(OBEN, vec(s.normale));
      this.gruppe.add(g);
    }

    // Lichtaugen: dunkle Kugel, die aufleuchtet, sobald der Strahl sie trifft.
    for (const a of augen) {
      const stoff = new THREE.MeshStandardMaterial({
        color: 0x1a140a,
        emissive: FARBE_GOLD,
        emissiveIntensity: 0.15,
      });
      const auge = new THREE.Mesh(new THREE.SphereGeometry(AUGE_RADIUS, 24, 16), stoff);
      auge.position.set(a.pos.x, a.pos.y, a.pos.z);
      const leuchten = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: leuchttextur(),
          color: FARBE_GOLD,
          transparent: true,
          opacity: 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      leuchten.scale.setScalar(AUGE_RADIUS * 5);
      auge.add(leuchten);
      this.augenstoff.push(stoff);
      this.augenschein.push(leuchten);
      this.gruppe.add(auge);
    }
  }

  /** Weg des Strahls von Leuchtqualle i. */
  setzeStrahl(i: number, punkte: readonly V3[]): void {
    this.ketten[i]?.setze(punkte);
  }

  setzeSpiegel(j: number, offen: boolean): void {
    const d = this.deckel[j];
    if (d) d.visible = !offen;
  }

  setzeAuge(k: number, getroffen: boolean): void {
    const s = this.augenstoff[k];
    const l = this.augenschein[k];
    if (!s || !l) return;
    s.emissive.setHex(getroffen ? FARBE_GOLD_HELL : FARBE_GOLD);
    s.emissiveIntensity = getroffen ? 1.4 : 0.15;
    l.material.opacity = getroffen ? 0.9 : 0.2;
  }

  /** Für Tests: sichtbare Abschnitte je Strahl und Deckel je Spiegel. */
  get stand(): { abschnitte: number[]; zugeklappt: boolean[] } {
    return {
      abschnitte: this.ketten.map((k) => k.sichtbar),
      zugeklappt: this.deckel.map((d) => d.visible),
    };
  }

  aktualisiere(dt: number): void {
    this.zeit += dt;
  }
}
