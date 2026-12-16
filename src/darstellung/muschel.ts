import * as THREE from "three";
import type { MuschelZustand } from "../regeln/muscheln";
import type { MuschelPlatz } from "../welt/testkammer";
import { FARBE_GOLD, FARBE_GOLD_HELL } from "./szene";
import { zeichne } from "./zeichen";

// Darstellung einer Atemmuschel (F02-S01/AK1, F02-S02/AK3, AK4).
//   zu       Deckel geschlossen, Zeichen verborgen
//   offen    Deckel halb geöffnet, Zeichen golden sichtbar
//   erwacht  Deckel weit geöffnet, Zeichen hell leuchtend, Schale schimmert
// Schlichte Fassung für Phase 2; die gestaltete Form folgt in Phase 3.

const DECKELWINKEL: Record<MuschelZustand, number> = {
  zu: 0,
  offen: (65 * Math.PI) / 180,
  erwacht: (105 * Math.PI) / 180,
};

/** Rate, mit der der Deckel seinem Zielwinkel folgt, 1/s. */
const DECKELTEMPO = 7;

const texturen = new Map<number, THREE.CanvasTexture>();

/** Goldenes Zeichen auf transparentem Grund, je Zeichen einmal erzeugt. */
export function zeichentextur(nr: number): THREE.CanvasTexture {
  const vorhanden = texturen.get(nr);
  if (vorhanden) return vorhanden;
  const g = 256;
  const c = document.createElement("canvas");
  c.width = c.height = g;
  const k = c.getContext("2d")!;
  k.translate(g / 2, g / 2);
  k.strokeStyle = k.fillStyle = "#ecd28c";
  k.lineWidth = 16;
  k.lineCap = k.lineJoin = "round";
  zeichne(k, nr, g * 0.36);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.geteilt = true;
  texturen.set(nr, t);
  return t;
}

let leuchtTextur: THREE.CanvasTexture | null = null;

/** Weicher, runder Lichtfleck für das Leuchten der Muscheln. */
export function leuchttextur(): THREE.CanvasTexture {
  if (leuchtTextur) return leuchtTextur;
  const g = 128;
  const c = document.createElement("canvas");
  c.width = c.height = g;
  const k = c.getContext("2d")!;
  const v = k.createRadialGradient(g / 2, g / 2, 0, g / 2, g / 2, g / 2);
  v.addColorStop(0, "rgba(255,255,255,0.9)");
  v.addColorStop(0.35, "rgba(255,255,255,0.35)");
  v.addColorStop(1, "rgba(255,255,255,0)");
  k.fillStyle = v;
  k.fillRect(0, 0, g, g);
  leuchtTextur = new THREE.CanvasTexture(c);
  leuchtTextur.userData.geteilt = true;
  return leuchtTextur;
}

export class MuschelDarstellung {
  readonly gruppe = new THREE.Group();
  readonly leuchten: THREE.Sprite;
  private readonly deckel = new THREE.Group();
  private readonly zeichenflaeche: THREE.Mesh;
  private readonly schale: THREE.MeshStandardMaterial;
  private readonly rand: THREE.MeshBasicMaterial;
  private winkel = 0;
  private zustand: MuschelZustand = "zu";
  private zeit = Math.random() * 10;

  constructor(platz: MuschelPlatz, radius: number, zeichen: number) {
    this.schale = new THREE.MeshStandardMaterial({
      color: 0x3a3020,
      metalness: 0.85,
      roughness: 0.28,
      emissive: FARBE_GOLD,
      emissiveIntensity: 0,
      // Beim geöffneten Deckel ist die Innenseite der Schale zu sehen.
      side: THREE.DoubleSide,
    });
    this.rand = new THREE.MeshBasicMaterial({ color: FARBE_GOLD });

    // Unterschale: flache Halbkugel nach unten
    const halb = new THREE.SphereGeometry(radius, 40, 16, 0, 2 * Math.PI, 0, Math.PI / 2);
    const unten = new THREE.Mesh(halb, this.schale);
    unten.scale.set(1, -0.45, 1);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.035, 8, 48), this.rand);
    ring.rotation.x = Math.PI / 2;

    // Deckel: flache Halbkugel nach oben, Gelenk am hinteren Rand (lokal −z)
    const oben = new THREE.Mesh(halb, this.schale);
    oben.scale.set(1, 0.45, 1);
    oben.position.z = radius;
    const deckelrand = ring.clone();
    deckelrand.position.z = radius;
    this.deckel.add(oben, deckelrand);
    this.deckel.position.z = -radius;

    // Zeichen auf der Innenseite der Unterschale
    this.zeichenflaeche = new THREE.Mesh(
      new THREE.CircleGeometry(radius * 0.8, 48),
      new THREE.MeshBasicMaterial({
        map: zeichentextur(zeichen),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    this.zeichenflaeche.rotation.x = -Math.PI / 2;
    this.zeichenflaeche.position.y = 0.02;

    // Leuchten für die Fernsicht (F02-S04/AK1): unabhängig vom Nebel, damit
    // auch weit entfernte Muscheln erkennbar bleiben. Verdeckung durch Wände
    // bleibt erhalten.
    this.leuchten = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: leuchttextur(),
        color: FARBE_GOLD,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.leuchten.position.y = radius * 0.5;
    this.leuchten.scale.setScalar(radius * 3.2);

    this.gruppe.add(unten, ring, this.zeichenflaeche, this.deckel, this.leuchten);
    this.gruppe.position.set(platz.pos.x, platz.pos.y, platz.pos.z);
    // Lokale y-Achse zeigt in Öffnungsrichtung
    this.gruppe.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(platz.normale.x, platz.normale.y, platz.normale.z),
    );
    this.gruppe.userData.muschel = this;
  }

  setzeZeichen(nr: number): void {
    (this.zeichenflaeche.material as THREE.MeshBasicMaterial).map = zeichentextur(nr);
  }

  setzeZustand(z: MuschelZustand): void {
    this.zustand = z;
  }

  get aktuellerZustand(): MuschelZustand {
    return this.zustand;
  }

  /** Öffnungswinkel des Deckels in Grad (für Tests). */
  get deckelGrad(): number {
    return (this.winkel * 180) / Math.PI;
  }

  aktualisiere(dt: number): void {
    this.zeit += dt;
    const ziel = DECKELWINKEL[this.zustand];
    this.winkel += (ziel - this.winkel) * (1 - Math.exp(-DECKELTEMPO * dt));
    this.deckel.rotation.x = -this.winkel;
    const sichtbar = Math.min(1, this.winkel / DECKELWINKEL.offen);
    const z = this.zeichenflaeche.material as THREE.MeshBasicMaterial;
    z.opacity = sichtbar;
    const erwacht = this.zustand === "erwacht";
    z.color.set(erwacht ? 0xffffff : FARBE_GOLD_HELL);
    // Erwachte Muscheln schimmern gleichmäßig, einzeln offene pulsieren leicht.
    this.schale.emissiveIntensity = erwacht
      ? 0.35
      : this.zustand === "offen"
        ? 0.12 + 0.06 * Math.sin(this.zeit * 4)
        : 0;
    this.rand.color.set(erwacht ? FARBE_GOLD_HELL : FARBE_GOLD);
    // Geschlossene Muscheln leuchten ruhig pulsierend, offene stärker,
    // erwachte hell und gleichmäßig.
    const l = this.leuchten.material;
    l.opacity =
      this.zustand === "zu"
        ? 0.45 + 0.15 * Math.sin(this.zeit * 1.6)
        : this.zustand === "offen"
          ? 0.6
          : 0.85;
    l.color.set(erwacht ? FARBE_GOLD_HELL : FARBE_GOLD);
  }
}
