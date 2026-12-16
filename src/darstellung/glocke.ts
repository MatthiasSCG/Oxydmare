import * as THREE from "three";
import type { GlockenZustand } from "../regeln/glocken";
import type { MuschelPlatz } from "../welt/testkammer";
import { FARBE_GOLD, FARBE_GOLD_HELL } from "./szene";

// Darstellung einer Glasglocke (F06-S07/AK1 bis AK3, T121).
// Eine durchsichtige Kuppel über der Muschel, unten von einem goldenen Ring
// gefasst, oben ein kleiner goldener Knauf. Gesprungen zeigt sie helle
// Risse, die mit der Heilung verblassen. Gehoben steigt sie auf und
// verblasst; die Muschel liegt dann frei.

/** Abstand des Muschelmittelpunkts von der Fläche (wie EINSATZ im Kammerformat). */
const EINSATZ = 0.3;

/** Höhe, um die eine gehobene Glocke aufsteigt, und Dauer in Sekunden. */
const HUB = 2.4;
const HUBDAUER = 1.2;

/** Risse als Linienzüge auf der Kuppel, mit fester Saat je Glocke. */
function risse(radius: number, saat: number): THREE.BufferGeometry {
  let s = (Math.floor(Math.abs(saat) * 9973) % 2147483646) + 1;
  const zufall = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const punkte: number[] = [];
  const aufKuppel = (theta: number, phi: number) => {
    const r = radius * 1.01;
    return [
      r * Math.sin(theta) * Math.cos(phi),
      r * Math.cos(theta),
      r * Math.sin(theta) * Math.sin(phi),
    ];
  };
  // Vom Aufprallgebiet seitlich oben laufen fünf verzweigte Risse aus.
  const mitteTheta = 0.7;
  const mittePhi = zufall() * Math.PI * 2;
  for (let a = 0; a < 5; a++) {
    let theta = mitteTheta;
    let phi = mittePhi;
    const richtung = (a / 5) * Math.PI * 2 + zufall() * 0.6;
    for (let i = 0; i < 5; i++) {
      const t2 = theta + Math.cos(richtung) * 0.16 + (zufall() - 0.5) * 0.12;
      const p2 =
        phi +
        (Math.sin(richtung) * 0.16 + (zufall() - 0.5) * 0.12) /
          Math.max(0.3, Math.sin(theta));
      punkte.push(...aufKuppel(theta, phi), ...aufKuppel(t2, p2));
      theta = t2;
      phi = p2;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(punkte, 3));
  return g;
}

export class GlockenDarstellung {
  readonly gruppe = new THREE.Group();
  private readonly glas: THREE.MeshStandardMaterial;
  private readonly rissstoff: THREE.LineBasicMaterial;
  private readonly fassung: THREE.MeshStandardMaterial;
  private zustand: GlockenZustand = "zu";
  private heil = 1;
  /** Fortschritt des Hebens, 0 bis 1. */
  private hub = 0;
  private readonly grundhoehe: number;
  /** Zittern nach einem Sprung, 1 bis 0. */
  private zittern = 0;

  constructor(platz: MuschelPlatz, radius: number) {
    // Kuppel vom Scheitel bis zur Fläche, auf der die Muschel sitzt.
    const unten = Math.acos(-EINSATZ / radius);
    this.glas = new THREE.MeshStandardMaterial({
      color: 0xcfe6ee,
      metalness: 0.1,
      roughness: 0.05,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
      emissive: 0x4a6a78,
      emissiveIntensity: 0.25,
    });
    const kuppel = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 40, 20, 0, Math.PI * 2, 0, unten),
      this.glas,
    );
    this.fassung = new THREE.MeshStandardMaterial({
      color: FARBE_GOLD,
      metalness: 0.9,
      roughness: 0.3,
      emissive: FARBE_GOLD,
      emissiveIntensity: 0.15,
    });
    const randRadius = Math.sqrt(radius * radius - EINSATZ * EINSATZ);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(randRadius, 0.06, 10, 56),
      this.fassung,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -EINSATZ + 0.03;
    const knauf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 10), this.fassung);
    knauf.position.y = radius + 0.06;
    this.rissstoff = new THREE.LineBasicMaterial({
      color: FARBE_GOLD_HELL,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const riss = new THREE.LineSegments(
      risse(radius, platz.pos.x * 3.1 + platz.pos.z * 7.3 + platz.pos.y),
      this.rissstoff,
    );
    this.gruppe.add(kuppel, ring, knauf, riss);
    this.grundhoehe = platz.pos.y;
    this.gruppe.position.set(platz.pos.x, platz.pos.y, platz.pos.z);
    this.gruppe.userData.glocke = this;
  }

  /** Zustand und Heilung (0 frisch gesprungen bis 1 heil) aus der Spielregel. */
  setze(zustand: GlockenZustand, heilung: number): void {
    if (zustand === "gesprungen" && this.zustand !== "gesprungen") this.zittern = 1;
    if (zustand !== "gehoben" && this.zustand === "gehoben") this.hub = 0;
    this.zustand = zustand;
    this.heil = heilung;
  }

  /** Für Tests: aktueller Zustand, Sichtbarkeit der Risse und Hubanteil. */
  get stand(): {
    zustand: GlockenZustand;
    risse: number;
    hub: number;
    sichtbar: boolean;
  } {
    return {
      zustand: this.zustand,
      risse: this.rissstoff.opacity,
      hub: this.hub,
      sichtbar: this.gruppe.visible,
    };
  }

  aktualisiere(dt: number): void {
    this.zittern = Math.max(0, this.zittern - dt / 0.4);
    if (this.zustand === "gehoben") this.hub = Math.min(1, this.hub + dt / HUBDAUER);
    // Sanft anfahren und abbremsen.
    const h = this.hub * this.hub * (3 - 2 * this.hub);
    this.gruppe.position.y = this.grundhoehe + HUB * h;
    this.gruppe.visible = this.hub < 1;
    const sprung = this.zustand === "gesprungen" ? 1 - this.heil : 0;
    this.rissstoff.opacity = 0.95 * Math.min(1, sprung * 1.5);
    this.glas.opacity = (0.2 + 0.1 * sprung) * (1 - h);
    this.fassung.opacity = 1 - h;
    this.fassung.transparent = h > 0;
    // Kurzes Zittern nach dem Klirren.
    this.gruppe.rotation.z = 0.06 * this.zittern * Math.sin(this.zittern * 60);
  }
}
