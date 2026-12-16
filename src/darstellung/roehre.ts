import * as THREE from "three";
import type { Quader } from "../physik/kollision";
import type { Bewegungswerte } from "../physik/perle";
import { wirksameStaerke, type Stroemung } from "../physik/stroemung";
import type { Achse, Roehre } from "../welt/roehre";
import { StroemungsDarstellung } from "./stroemung";
import { FARBE_GOLD } from "./szene";

// Darstellung einer Strömungsröhre (F06-S04/AK2). Die Wände sind aus
// dunklem, durchscheinendem Glas, damit die Perle im Kanal sichtbar bleibt
// und die Kamera nicht vor einer blinden Wand steht. Goldene Fassungen an
// den Öffnungen und in regelmäßigen Abständen machen den Kanal als Kanal
// lesbar, goldene Pfeilwinkel auf den Außenseiten zeigen die Fließrichtung.
// Im Inneren ziehen dichte Strömungsstriche, außerhalb keine.

/** Abstand der Fassungen entlang der Röhre, Einheiten. */
const FASSUNG_ABSTAND = 2.5;

/** Striche je Kubikeinheit im Kanal (die freie Strömung hat 0,3). */
const STRICHDICHTE = 2.4;

const ACHSEN: readonly Achse[] = ["x", "y", "z"];

function mitte(q: Quader): THREE.Vector3 {
  return new THREE.Vector3(
    (q.min.x + q.max.x) / 2,
    (q.min.y + q.max.y) / 2,
    (q.min.z + q.max.z) / 2,
  );
}

/** Punkt aus Koordinaten je Achse. */
function punkt(werte: Record<Achse, number>): THREE.Vector3 {
  return new THREE.Vector3(werte.x, werte.y, werte.z);
}

/** Lage der Fassungen entlang der Achse, einschließlich beider Öffnungen. */
export function fassungen(lo: number, hi: number): number[] {
  const anzahl = Math.max(1, Math.round((hi - lo) / FASSUNG_ABSTAND));
  return Array.from({ length: anzahl + 1 }, (_, i) => lo + ((hi - lo) * i) / anzahl);
}

export class RoehrenDarstellung {
  readonly gruppe = new THREE.Group();
  readonly striche: StroemungsDarstellung;
  /** Zahl der Fassungen und Pfeilwinkel (für Tests). */
  readonly anzahlFassungen: number;
  readonly anzahlPfeile: number;

  private readonly stroemung: Stroemung;

  constructor(r: Roehre) {
    this.stroemung = r.stroemung;
    const { achse } = r;
    const [b, c] = ACHSEN.filter((a) => a !== achse) as [Achse, Achse];
    const a = r.aussen;

    // Glaswände: Rückseiten mitzeichnen, damit sie auch von innen sichtbar sind.
    const glas = new THREE.MeshStandardMaterial({
      color: 0x1c1810,
      roughness: 0.15,
      metalness: 0.5,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      side: THREE.DoubleSide,
      emissive: FARBE_GOLD,
      emissiveIntensity: 0.05,
    });
    for (const w of r.waende) {
      const g = new THREE.BoxGeometry(
        w.max.x - w.min.x,
        w.max.y - w.min.y,
        w.max.z - w.min.z,
      );
      const m = new THREE.Mesh(g, glas);
      m.position.copy(mitte(w));
      this.gruppe.add(m);
    }

    // Fassungen: Quadrate um den Außenquerschnitt; an den Öffnungen kräftiger.
    const lo = a.min[achse];
    const hi = a.max[achse];
    const lagen = fassungen(lo, hi);
    const ringe: number[] = [];
    const muendungen: number[] = [];
    const quadrat = (t: number, ziel: number[]) => {
      const ecke = (u: number, v: number) => {
        const p = { x: 0, y: 0, z: 0 };
        p[achse] = t;
        p[b] = u;
        p[c] = v;
        return punkt(p);
      };
      const e = [
        ecke(a.min[b], a.min[c]),
        ecke(a.max[b], a.min[c]),
        ecke(a.max[b], a.max[c]),
        ecke(a.min[b], a.max[c]),
      ];
      for (let i = 0; i < 4; i++)
        ziel.push(...e[i]!.toArray(), ...e[(i + 1) % 4]!.toArray());
    };
    lagen.forEach((t, i) =>
      quadrat(t, i === 0 || i === lagen.length - 1 ? muendungen : ringe),
    );
    const linie = (punkte: number[], deckkraft: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(punkte, 3));
      return new THREE.LineSegments(
        g,
        new THREE.LineBasicMaterial({
          color: FARBE_GOLD,
          transparent: true,
          opacity: deckkraft,
        }),
      );
    };
    this.gruppe.add(linie(muendungen, 0.95), linie(ringe, 0.6));
    this.anzahlFassungen = lagen.length;

    // Pfeilwinkel zwischen den Fassungen auf allen vier Außenseiten, Spitze
    // in Fließrichtung. Leicht vor der Wand, damit sie nicht flimmern.
    const pfeile: number[] = [];
    const spanne = Math.min(0.45 * (a.max[b] - a.min[b]), 0.9);
    const tiefe = 0.35 * r.vorzeichen;
    for (let i = 0; i + 1 < lagen.length; i++) {
      const t = (lagen[i]! + lagen[i + 1]!) / 2;
      for (const quer of [b, c]) {
        const laengs = quer === b ? c : b;
        const m = (a.min[laengs] + a.max[laengs]) / 2;
        for (const seite of [a.min[quer] - 0.01, a.max[quer] + 0.01]) {
          const p = (dt: number, dq: number) => {
            const w = { x: 0, y: 0, z: 0 };
            w[achse] = t + dt;
            w[quer] = seite;
            w[laengs] = m + dq;
            return punkt(w).toArray();
          };
          pfeile.push(...p(-tiefe, -spanne / 2), ...p(tiefe, 0));
          pfeile.push(...p(tiefe, 0), ...p(-tiefe, spanne / 2));
        }
      }
    }
    this.anzahlPfeile = pfeile.length / 12;
    if (pfeile.length > 0) this.gruppe.add(linie(pfeile, 0.85));

    // Dichte Striche nur im Kanal.
    this.striche = new StroemungsDarstellung(r.stroemung, {
      bereich: r.innen,
      dichte: STRICHDICHTE,
      deckkraft: 0.7,
    });
    this.gruppe.add(this.striche.striche);
  }

  /** Mit den aktuellen Bewegungswerten ziehen die Striche so schnell wie das Wasser. */
  aktualisiere(dt: number, w?: Bewegungswerte): void {
    this.striche.aktualisiere(dt, wirksameStaerke(this.stroemung, w));
  }
}
