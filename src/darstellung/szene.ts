import * as THREE from "three";
import { goldeneUmgebung } from "./umgebung";

// Grundaufbau der Darstellung: Renderer, Szene, Nebel, Licht, Spiegelungen.
// Gestaltung in Schwarz und Gold (Phase 3, F03-S01).

export const FARBE_SCHWARZ = 0x050505;
/** Sehr dunkles Tiefseeblau für Hintergrund und Wassertrübung (F03-S02/AK1). */
export const FARBE_WASSER = 0x04080a;
export const FARBE_GOLD = 0xc9a24a;
export const FARBE_GOLD_HELL = 0xecd28c;

/** Ausgangswerte von Grundlicht und Nebeldichte einer Kammer. */
export const GRUNDLICHT = 0.6;
export const GRUNDNEBEL = 0.03;

export interface Grundszene {
  renderer: THREE.WebGLRenderer;
  szene: THREE.Scene;
  kamera: THREE.PerspectiveCamera;
  /** Grundlicht der Kammer; wird bei der Lösung einer Kammer heller. */
  himmel: THREE.HemisphereLight;
  nebel: THREE.FogExp2;
}

export function erzeugeGrundszene(leinwand: HTMLCanvasElement): Grundszene {
  const renderer = new THREE.WebGLRenderer({ canvas: leinwand, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const szene = new THREE.Scene();
  szene.background = new THREE.Color(FARBE_WASSER);
  const nebel = new THREE.FogExp2(FARBE_WASSER, GRUNDNEBEL);
  szene.fog = nebel;

  // Weiche Spiegelungen für die polierte Perle.
  // Spiegelungen einer goldenen Lichtszene (F03-S01/AK2, AK3)
  szene.environment = goldeneUmgebung(renderer);
  szene.environmentIntensity = 1.1;

  const himmel = new THREE.HemisphereLight(0x3a3326, 0x050505, GRUNDLICHT);
  szene.add(himmel);
  const oben = new THREE.DirectionalLight(FARBE_GOLD_HELL, 0.8);
  oben.position.set(4, 10, 6);
  szene.add(oben);

  const kamera = new THREE.PerspectiveCamera(60, 1, 0.05, 120);
  return { renderer, szene, kamera, himmel, nebel };
}

export function passeGroesseAn(g: Grundszene): void {
  const b = window.innerWidth;
  const h = window.innerHeight;
  g.renderer.setSize(b, h, false);
  g.kamera.aspect = b / h;
  g.kamera.updateProjectionMatrix();
}
