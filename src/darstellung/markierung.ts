import * as THREE from "three";
import { entsorge } from "./entsorgen";
import type { Ort } from "../werkstatt/meldungen";

// Hervorhebung einer fehlerhaften Stelle in der Werkstatt (F07-S03/AK1,
// T204): ein goldener Kantenrahmen mit leicht durchscheinender Füllung um den
// Ort des betroffenen Elements, der langsam pulsiert. Er ist auch durch Wände
// sichtbar, denn ein fehlerhaftes Element steckt oft gerade in einem
// Hindernis. Ohne Farbe verständlich (F07-S03/AK8): Der Rahmen pulsiert, und
// die Meldung nennt das Element.

const FARBE = 0xffe08a;
/** Pulsdauer in Sekunden. */
const PULS = 1.2;

/**
 * Aussehen einer Markierung. Dieselbe Form dient im Editor (T229) für das
 * gewählte Element (ruhig, hell, ohne Füllung) und die Vorschau eines neuen
 * Elements (ruhig, schwach); ohne Farbe unterscheidbar an Füllung und Stärke.
 */
export interface Markierungsart {
  farbe: number;
  /** Deckkraft der Kanten und der Füllung, wenn sie nicht pulsiert. */
  kanten: number;
  fuellung: number;
  pulsiert: boolean;
}

export const FEHLERSTELLE: Markierungsart = {
  farbe: FARBE,
  kanten: 1,
  fuellung: 0.18,
  pulsiert: true,
};
export const AUSWAHL: Markierungsart = {
  farbe: 0xfff4d6,
  kanten: 1,
  fuellung: 0,
  pulsiert: false,
};
export const VORSCHAU: Markierungsart = {
  farbe: 0xc9a24a,
  kanten: 0.55,
  fuellung: 0.12,
  pulsiert: false,
};

export class Markierung {
  private gruppe: THREE.Group | null = null;
  private kanten: THREE.LineBasicMaterial | null = null;
  private flaeche: THREE.MeshBasicMaterial | null = null;
  /** Ort der aktuellen Markierung, für Tests und Fehlersuche. */
  ort: Ort | null = null;

  constructor(
    private readonly szene: THREE.Scene,
    private readonly art: Markierungsart = FEHLERSTELLE,
  ) {}

  /** Zeigt die Hervorhebung um `ort` oder entfernt sie (null). */
  zeige(ort: Ort | null): void {
    if (this.gruppe) {
      this.szene.remove(this.gruppe);
      entsorge(this.gruppe, false);
      this.gruppe = this.kanten = this.flaeche = null;
    }
    this.ort = ort;
    if (!ort) return;
    const g = new THREE.BoxGeometry(
      Math.max(ort.max.x - ort.min.x, 0.1) + 0.1,
      Math.max(ort.max.y - ort.min.y, 0.1) + 0.1,
      Math.max(ort.max.z - ort.min.z, 0.1) + 0.1,
    );
    this.kanten = new THREE.LineBasicMaterial({
      color: this.art.farbe,
      transparent: true,
      opacity: this.art.kanten,
      depthTest: false,
    });
    this.flaeche = new THREE.MeshBasicMaterial({
      color: this.art.farbe,
      transparent: true,
      opacity: this.art.fuellung,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rahmen = new THREE.LineSegments(new THREE.EdgesGeometry(g), this.kanten);
    const koerper = new THREE.Mesh(g, this.flaeche);
    rahmen.renderOrder = koerper.renderOrder = 10;
    this.gruppe = new THREE.Group();
    this.gruppe.add(koerper, rahmen);
    this.gruppe.position.set(
      (ort.min.x + ort.max.x) / 2,
      (ort.min.y + ort.max.y) / 2,
      (ort.min.z + ort.max.z) / 2,
    );
    this.szene.add(this.gruppe);
  }

  /** Pulsieren nach der Uhrzeit in Sekunden; ruhig bei „Ruhige Kamera“. */
  aktualisiere(zeit: number, ruhig: boolean): void {
    if (!this.kanten || !this.flaeche || !this.art.pulsiert) return;
    const puls = ruhig ? 1 : 0.5 + 0.5 * Math.sin((zeit * 2 * Math.PI) / PULS);
    this.kanten.opacity = 0.6 + 0.4 * puls;
    this.flaeche.opacity = 0.1 + 0.15 * puls;
  }
}
