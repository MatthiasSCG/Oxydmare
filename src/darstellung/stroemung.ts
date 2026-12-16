import * as THREE from "three";
import type { Quader } from "../physik/kollision";
import type { Stroemung } from "../physik/stroemung";
import { normiert } from "../physik/vektor";

// Sichtbare Strömung (F06-S01/AK2): kurze Striche im Strömungsbereich ziehen
// in Strömungsrichtung und tauchen am anderen Ende des Bereichs wieder auf.
// Striche statt Punkte, damit sich die Strömung deutlich von den ruhig
// schwebenden Teilchen der Tiefsee abhebt und ihre Richtung lesbar ist.
// Je stärker die Strömung, desto schneller und länger die Striche.

/** Striche je Kubikeinheit, höchstens `HOECHSTZAHL` je Strömung. */
const DICHTE = 0.3;
const HOECHSTZAHL = 500;

/** Geschwindigkeit der Striche zur Strömungsstärke, Einheiten/s. */
export function teilchentempo(staerke: number): number {
  return Math.min(8, 0.6 + staerke * 0.35);
}

/** Länge eines Strichs zur Strömungsstärke, Einheiten. */
export function strichlaenge(staerke: number): number {
  return 0.25 + teilchentempo(staerke) * 0.1;
}

/** Hält einen Wert im Bereich [a, b], indem er am Rand umklappt. */
function klappe(w: number, a: number, b: number): number {
  const l = b - a;
  let x = w;
  while (x < a) x += l;
  while (x > b) x -= l;
  return x;
}

/** Abweichende Darstellung, etwa nur im Inneren einer Strömungsröhre (F06-S04/AK2). */
export interface StrichOptionen {
  /** Bereich, in dem die Striche ziehen; Standard ist der Strömungsbereich. */
  bereich?: Quader;
  /** Striche je Kubikeinheit. */
  dichte?: number;
  /** Deckkraft der Striche. */
  deckkraft?: number;
}

export class StroemungsDarstellung {
  readonly striche: THREE.LineSegments;
  /** Anfangspunkte der Striche; die Endpunkte folgen in Strömungsrichtung. */
  private readonly anfang: Float32Array;
  private readonly richtung: THREE.Vector3;
  private readonly tempo: number;
  private readonly laenge: number;
  /** Bereich, in dem die Striche ziehen. */
  readonly bereich: Quader;

  constructor(s: Stroemung, optionen: StrichOptionen = {}) {
    this.bereich = optionen.bereich ?? s.bereich;
    const { min, max } = this.bereich;
    const volumen = (max.x - min.x) * (max.y - min.y) * (max.z - min.z);
    const dichte = optionen.dichte ?? DICHTE;
    const zahl = Math.min(HOECHSTZAHL, Math.max(20, Math.round(volumen * dichte)));
    this.anfang = new Float32Array(zahl * 3);
    for (let i = 0; i < zahl; i++) {
      this.anfang[i * 3] = min.x + Math.random() * (max.x - min.x);
      this.anfang[i * 3 + 1] = min.y + Math.random() * (max.y - min.y);
      this.anfang[i * 3 + 2] = min.z + Math.random() * (max.z - min.z);
    }
    const r = normiert(s.richtung);
    this.richtung = new THREE.Vector3(r.x, r.y, r.z);
    this.tempo = teilchentempo(s.staerke);
    this.laenge = strichlaenge(s.staerke);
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
        opacity: optionen.deckkraft ?? 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.schreibeStriche();
  }

  /** Anzahl der Striche (für Tests). */
  get anzahl(): number {
    return this.anfang.length / 3;
  }

  /**
   * `staerke`: wirksame Stärke, wenn sie den Bewegungsreglern folgt (Röhre);
   * ohne Angabe das Tempo der festen Stärke (Befund N3 der Prüfung Phase 7).
   */
  aktualisiere(dt: number, staerke?: number): void {
    const a = this.anfang;
    const { min, max } = this.bereich;
    const d = (staerke === undefined ? this.tempo : teilchentempo(staerke)) * dt;
    for (let i = 0; i < a.length; i += 3) {
      a[i] = klappe(a[i]! + this.richtung.x * d, min.x, max.x);
      a[i + 1] = klappe(a[i + 1]! + this.richtung.y * d, min.y, max.y);
      a[i + 2] = klappe(a[i + 2]! + this.richtung.z * d, min.z, max.z);
    }
    this.schreibeStriche();
  }

  private schreibeStriche(): void {
    const p = this.striche.geometry.getAttribute("position") as THREE.BufferAttribute;
    const z = p.array as Float32Array;
    const a = this.anfang;
    const { x, y, z: rz } = this.richtung;
    const l = this.laenge;
    for (let i = 0, j = 0; i < a.length; i += 3, j += 6) {
      z[j] = a[i]!;
      z[j + 1] = a[i + 1]!;
      z[j + 2] = a[i + 2]!;
      z[j + 3] = a[i]! + x * l;
      z[j + 4] = a[i + 1]! + y * l;
      z[j + 5] = a[i + 2]! + rz * l;
    }
    p.needsUpdate = true;
  }
}
