import * as THREE from "three";
import type { Spiegel, Strahlweg } from "../physik/strahl";
import type { Kugel } from "../physik/kollision";
import { normiert } from "../physik/vektor";
import { leuchttextur } from "./muschel";
import { FARBE_GOLD, FARBE_GOLD_HELL } from "./szene";

// Spike-Darstellung für den Lichtstrahl (T072): ein heller Kern mit weichem
// Schein je Strahlabschnitt, Spiegelmuscheln als polierte Scheiben mit
// goldenem Rand, Lichtaugen als leuchtende Kugeln. Das Spiel zeichnet den
// Strahl seit Kapitel 5 mit src/darstellung/licht.ts; diese Fassung bleibt
// nur über den Testzugang erreichbar (T176).

const OBEN = new THREE.Vector3(0, 1, 0);

function abschnitt(
  a: THREE.Vector3,
  b: THREE.Vector3,
  r: number,
  m: THREE.Material,
): THREE.Mesh {
  const l = a.distanceTo(b);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 12, 1, true), m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(OBEN, b.clone().sub(a).normalize());
  return mesh;
}

export class StrahlDarstellung {
  readonly gruppe = new THREE.Group();

  constructor(
    weg: Strahlweg,
    spiegel: readonly Spiegel[],
    ziele: readonly Kugel[],
    getroffen: boolean,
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
    const p = weg.punkte.map((q) => new THREE.Vector3(q.x, q.y, q.z));
    for (let i = 0; i + 1 < p.length; i++) {
      this.gruppe.add(
        abschnitt(p[i]!, p[i + 1]!, 0.03, kern),
        abschnitt(p[i]!, p[i + 1]!, 0.14, schein),
      );
    }
    const glanz = new THREE.MeshStandardMaterial({
      color: 0x2a2418,
      metalness: 1,
      roughness: 0.08,
    });
    const rand = new THREE.MeshBasicMaterial({ color: FARBE_GOLD });
    for (const s of spiegel) {
      const g = new THREE.Group();
      const scheibe = new THREE.Mesh(
        new THREE.CylinderGeometry(s.radius, s.radius, 0.06, 40),
        glanz,
      );
      const ring = new THREE.Mesh(new THREE.TorusGeometry(s.radius, 0.035, 8, 48), rand);
      ring.rotation.x = Math.PI / 2;
      g.add(scheibe, ring);
      g.position.set(s.mitte.x, s.mitte.y, s.mitte.z);
      const n = normiert(s.normale);
      g.quaternion.setFromUnitVectors(OBEN, new THREE.Vector3(n.x, n.y, n.z));
      this.gruppe.add(g);
    }
    for (const z of ziele) {
      const auge = new THREE.Mesh(
        new THREE.SphereGeometry(z.radius, 24, 16),
        new THREE.MeshStandardMaterial({
          color: 0x1a140a,
          emissive: getroffen ? FARBE_GOLD_HELL : FARBE_GOLD,
          emissiveIntensity: getroffen ? 1.4 : 0.15,
        }),
      );
      auge.position.set(z.mitte.x, z.mitte.y, z.mitte.z);
      const leuchten = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: leuchttextur(),
          color: FARBE_GOLD,
          transparent: true,
          opacity: getroffen ? 0.9 : 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      leuchten.scale.setScalar(z.radius * 5);
      auge.add(leuchten);
      this.gruppe.add(auge);
    }
  }
}
