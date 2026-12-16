import * as THREE from "three";
import type { Quader } from "../physik/kollision";
import type { SchalterPlatz, Tor } from "../welt/testkammer";
import { leuchttextur } from "./muschel";

// Schalter und Tore (F06-S02/AK1, AK3).
// Jedes Paar aus Schalter und Tor trägt eine eigene Leuchtfarbe, damit
// zusammengehörige Teile auf einen Blick erkennbar sind. Die Farben sind
// gedeckte Akzente, die sich vom Gold der Kammer und der Muscheln abheben.
// Ein Tor ist ein Gitter aus Stäben in einem leuchtenden Rahmen mit einem
// schwachen Schimmer dazwischen. Beim Öffnen versinken die Stäbe, der
// Schimmer erlischt, der Rahmen bleibt gedämpft als Markierung stehen.

// Reihenfolge nach Abstand zum Gold: das erste Paar hebt sich am deutlichsten ab.
export const TORFARBEN = [0x4fc4bb, 0xd97c8a, 0x9d8cf0, 0xe39a3b] as const;

export function torfarbe(i: number): number {
  return TORFARBEN[i % TORFARBEN.length]!;
}

/** Dauer der Öffnung in Sekunden. */
export const OEFFNUNGSDAUER = 0.8;

/** Abstand der Gitterstäbe in Einheiten. */
const STABABSTAND = 0.45;
const STABDICKE = 0.1;

const ACHSEN = ["x", "y", "z"] as const;
type Achse = (typeof ACHSEN)[number];

function ausdehnung(q: Quader, a: Achse): number {
  return q.max[a] - q.min[a];
}

export class TorDarstellung {
  readonly gruppe = new THREE.Group();
  private readonly gitter = new THREE.Group();
  private readonly stabachse: Achse;
  private readonly rahmen: THREE.LineBasicMaterial;
  private readonly schimmer: THREE.MeshBasicMaterial;
  private readonly staebe: THREE.MeshStandardMaterial;
  /** Fortschritt der Öffnung, 0 = zu, 1 = offen. */
  private anteil = 0;
  private offen = false;
  private zeit = Math.random() * 10;

  constructor(tor: Tor, farbe: number) {
    const q = tor.bereich;
    const groesse = new THREE.Vector3(
      ausdehnung(q, "x"),
      ausdehnung(q, "y"),
      ausdehnung(q, "z"),
    );
    // Die dünnste Achse ist die Durchgangsrichtung. Bei einem Tor in einer
    // Wand stehen die Stäbe senkrecht, bei einer Luke im Boden liegen sie.
    const duenn = ACHSEN.reduce((a, b) => (ausdehnung(q, b) < ausdehnung(q, a) ? b : a));
    this.stabachse = duenn === "y" ? "x" : "y";
    const verteilung: Achse = ACHSEN.find((a) => a !== duenn && a !== this.stabachse)!;

    this.staebe = new THREE.MeshStandardMaterial({
      color: 0x3a3020,
      metalness: 0.9,
      roughness: 0.3,
      emissive: farbe,
      emissiveIntensity: 0.55,
    });
    const laenge = ausdehnung(q, this.stabachse);
    const breite = ausdehnung(q, verteilung);
    const anzahl = Math.max(2, Math.round(breite / STABABSTAND));
    const masse = { x: STABDICKE, y: STABDICKE, z: STABDICKE };
    masse[this.stabachse] = laenge;
    const stabform = new THREE.BoxGeometry(masse.x, masse.y, masse.z);
    for (let i = 0; i < anzahl; i++) {
      const stab = new THREE.Mesh(stabform, this.staebe);
      const p = { x: 0, y: 0, z: 0 };
      p[this.stabachse] = laenge / 2;
      p[verteilung] = ((i + 0.5) / anzahl) * breite;
      p[duenn] = ausdehnung(q, duenn) / 2;
      stab.position.set(p.x, p.y, p.z);
      this.gitter.add(stab);
    }
    // Das Gitter wächst vom Mindestpunkt aus; beim Öffnen schrumpft es dorthin.
    this.gitter.position.set(q.min.x, q.min.y, q.min.z);

    const koerper = new THREE.BoxGeometry(groesse.x, groesse.y, groesse.z);
    this.schimmer = new THREE.MeshBasicMaterial({
      color: farbe,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const feld = new THREE.Mesh(koerper, this.schimmer);
    this.rahmen = new THREE.LineBasicMaterial({ color: farbe, transparent: true });
    const kanten = new THREE.LineSegments(new THREE.EdgesGeometry(koerper), this.rahmen);
    const mitte = new THREE.Group();
    mitte.position.set(
      (q.min.x + q.max.x) / 2,
      (q.min.y + q.max.y) / 2,
      (q.min.z + q.max.z) / 2,
    );
    mitte.add(feld, kanten);
    this.gruppe.add(this.gitter, mitte);
    this.gruppe.userData.tor = this;
  }

  get istOffen(): boolean {
    return this.offen;
  }

  /** Sind die Gitterstäbe noch zu sehen (sichtbar und nicht versunken)? */
  get gitterSichtbar(): boolean {
    return this.gitter.visible && this.gitter.scale[this.stabachse] > 0.01;
  }

  /** Öffnungsfortschritt 0 bis 1 (für Tests). */
  get oeffnung(): number {
    return this.anteil;
  }

  oeffne(): void {
    this.offen = true;
  }

  /** Sofort geschlossen, ohne Bewegung (Neubeginn der Kammer). */
  schliesse(): void {
    this.offen = false;
    this.anteil = 0;
    this.aktualisiere(0);
  }

  /** Schließt sichtbar: Die Stäbe wachsen wieder aus dem Boden (Wechselschalter, F06-S06/AK1). */
  zu(): void {
    this.offen = false;
  }

  aktualisiere(dt: number): void {
    this.zeit += dt;
    const ziel = this.offen ? 1 : 0;
    const schritt = dt / OEFFNUNGSDAUER;
    this.anteil =
      ziel > this.anteil
        ? Math.min(ziel, this.anteil + schritt)
        : Math.max(ziel, this.anteil - schritt);
    // Weicher Verlauf: langsam anlaufen, sanft auslaufen.
    const a = this.anteil * this.anteil * (3 - 2 * this.anteil);
    this.gitter.scale[this.stabachse] = Math.max(0.001, 1 - a);
    this.gitter.visible = a < 0.999;
    this.schimmer.opacity = (0.1 + 0.04 * Math.sin(this.zeit * 2)) * (1 - a);
    this.rahmen.opacity = 0.9 - 0.65 * a;
    this.staebe.emissiveIntensity = 0.55 + 0.6 * Math.sin(Math.PI * a);
  }
}

export class SchalterDarstellung {
  readonly gruppe = new THREE.Group();
  private readonly knopf: THREE.Mesh;
  private readonly knopfstoff: THREE.MeshStandardMaterial;
  private readonly leuchten: THREE.Sprite;
  private gedrueckt = false;
  private anteil = 0;
  private zeit = Math.random() * 10;
  /** Aufleuchten nach dem Auslösen eines Wechselschalters, 1 bis 0. */
  private puls = 0;
  /** Wechselschalter (F06-S06/AK2): spitzer Knopf, je Tor ein Farbring. */
  readonly istWechsel: boolean;

  /**
   * `wechselfarben`: bei einem Wechselschalter die Farben aller seiner Tore.
   * Er erhält einen spitzen statt runden Knopf und je Tor einen Ring, damit er
   * von einem gewöhnlichen Schalter zu unterscheiden und die Zuordnung zu
   * mehreren Toren sichtbar ist ([[Elementkatalog]], K5).
   */
  constructor(
    platz: SchalterPlatz,
    radius: number,
    farbe: number,
    wechselfarben?: readonly number[],
  ) {
    this.istWechsel = wechselfarben !== undefined;
    const sockel = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.35, radius * 1.5, 0.12, 40),
      new THREE.MeshStandardMaterial({ color: 0x3a3020, metalness: 0.9, roughness: 0.3 }),
    );
    // Der Mittelpunkt liegt 0,3 über der Fläche (Einsatz wie bei den Muscheln).
    sockel.position.y = -0.24;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.42, 0.035, 8, 48),
      new THREE.MeshBasicMaterial({ color: farbe }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.18;
    this.knopfstoff = new THREE.MeshStandardMaterial({
      color: farbe,
      metalness: 0.6,
      roughness: 0.25,
      emissive: farbe,
      emissiveIntensity: 0.25,
    });
    this.knopf = new THREE.Mesh(
      this.istWechsel
        ? new THREE.OctahedronGeometry(radius * 0.9)
        : new THREE.SphereGeometry(radius * 0.85, 32, 16),
      this.knopfstoff,
    );
    this.knopf.scale.y = this.istWechsel ? 0.75 : 0.6;
    // Je Tor ein weiterer Ring über dem Grundring, in der Farbe des Tors.
    (wechselfarben ?? []).forEach((f, i) => {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(radius * (1.12 - 0.16 * i), 0.03, 8, 40),
        new THREE.MeshBasicMaterial({ color: f }),
      );
      r.rotation.x = Math.PI / 2;
      r.position.y = -0.15 + 0.03 * i;
      this.gruppe.add(r);
    });
    this.leuchten = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: leuchttextur(),
        color: farbe,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.leuchten.scale.setScalar(radius * 3.4);
    this.gruppe.add(sockel, ring, this.knopf, this.leuchten);
    this.gruppe.position.set(platz.pos.x, platz.pos.y, platz.pos.z);
    this.gruppe.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(platz.normale.x, platz.normale.y, platz.normale.z),
    );
    this.gruppe.userData.schalter = this;
  }

  get istGedrueckt(): boolean {
    return this.gedrueckt;
  }

  setze(gedrueckt: boolean): void {
    this.gedrueckt = gedrueckt;
    if (!gedrueckt) this.anteil = 0;
  }

  /** Stärke des Aufleuchtens nach dem Auslösen (für Tests). */
  get aufleuchten(): number {
    return this.puls;
  }

  /** Wechselschalter: kurz eindrücken und aufleuchten; er bleibt nicht gedrückt. */
  ausloesen(): void {
    this.puls = 1;
  }

  aktualisiere(dt: number): void {
    this.zeit += dt;
    this.puls = Math.max(0, this.puls - dt / 0.6);
    const ziel = this.gedrueckt ? 1 : this.puls;
    this.anteil += (ziel - this.anteil) * (1 - Math.exp(-10 * dt));
    this.knopf.position.y = -0.12 * this.anteil;
    this.knopfstoff.emissiveIntensity = 0.25 + 0.9 * this.anteil;
    // Wechselschalter drehen sich langsam um sich selbst: umschaltbar.
    if (this.istWechsel) this.knopf.rotation.y += dt * 0.8;
    // Unbetätigt pulsiert der Schalter leicht und lädt zum Anstoßen ein.
    this.leuchten.material.opacity = this.gedrueckt
      ? 0.85
      : Math.max(this.puls, 0.4 + 0.2 * Math.sin(this.zeit * 2.4));
  }
}
