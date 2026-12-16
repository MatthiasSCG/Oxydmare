import * as THREE from "three";
import type { Quader } from "../physik/kollision";
import type { V3 } from "../physik/vektor";
import { leuchttextur } from "./muschel";
import { FARBE_WASSER } from "./szene";

// Dunkelzone (F06-S08, T122).
//
// In der Zone ist das Wasser so trüb, dass Muscheln, Schalter und Wände erst
// aus der Nähe der Perle zu sehen sind (AK1). Umgesetzt je Bildpunkt: Alle
// Materialien der Kammer erhalten eine kleine Erweiterung ihres Shaders, die
// einen Bildpunkt in der Zone abhängig von seinem Abstand zur Perle ins Dunkel
// des Wassers blendet. Je Bildpunkt, weil große Wände in die Zone hineinragen
// und nur ihr Teil darin verschwinden soll. Die Perle selbst gehört nicht zur
// Kammer und bleibt sichtbar; ihr Lichtschein hellt die Nähe auf.
//
// Von außen ist die Zone als trübes Wasser erkennbar (AK2): ein halb
// durchsichtiger, dunkler Körper mit langsam treibenden Schwebstoffen. Er
// zeigt nur seine Außenseiten; wer in der Zone ist, sieht ihn nicht.

/** Bis zu diesem Abstand von der Perle ist alles klar zu sehen. */
export const SICHT_KLAR = 2;
/** Ab diesem Abstand von der Perle ist in der Zone nichts mehr zu sehen. */
export const SICHT_DUNKEL = 3.6;
/** Breite des weichen Übergangs am Rand der Zone. */
export const ZONENRAND = 0.6;

const glatt = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Anteil der Verdunkelung eines Punkts, 0 klar bis 1 unsichtbar; dieselbe
 * Formel wie im Shader (für Tests und die Spiellogik).
 */
export function verdunkelung(punkt: V3, zone: Quader, perle: V3): number {
  const aussen = Math.hypot(
    Math.max(zone.min.x - punkt.x, 0, punkt.x - zone.max.x),
    Math.max(zone.min.y - punkt.y, 0, punkt.y - zone.max.y),
    Math.max(zone.min.z - punkt.z, 0, punkt.z - zone.max.z),
  );
  const drin = 1 - glatt(0, ZONENRAND, aussen);
  const d = Math.hypot(punkt.x - perle.x, punkt.y - perle.y, punkt.z - perle.z);
  return drin * glatt(SICHT_KLAR, SICHT_DUNKEL, d);
}

/** Gemeinsame Uniforms aller verdunkelbaren Materialien. */
const uniforms = {
  dunkelMin: { value: new THREE.Vector3() },
  dunkelMax: { value: new THREE.Vector3() },
  dunkelPerle: { value: new THREE.Vector3() },
  dunkelFarbe: { value: new THREE.Color(FARBE_WASSER) },
};

const VERTEX_KOPF = "varying vec3 vDunkelWelt;\n";
const FRAGMENT_KOPF = `varying vec3 vDunkelWelt;
uniform vec3 dunkelMin;
uniform vec3 dunkelMax;
uniform vec3 dunkelPerle;
uniform vec3 dunkelFarbe;
`;
const FRAGMENT_WIRKUNG = `
{
  vec3 dunkelAussen = max(max(dunkelMin - vDunkelWelt, vDunkelWelt - dunkelMax), 0.0);
  float dunkelDrin = 1.0 - smoothstep(0.0, ${ZONENRAND.toFixed(3)}, length(dunkelAussen));
  float dunkel = dunkelDrin * smoothstep(${SICHT_KLAR.toFixed(3)}, ${SICHT_DUNKEL.toFixed(3)}, distance(vDunkelWelt, dunkelPerle));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, dunkelFarbe, dunkel);
  gl_FragColor.a *= 1.0 - 0.9 * dunkel;
}
`;

/** Erweitert ein Material um die Verdunkelung; mehrfacher Aufruf schadet nicht. */
function verdunkelbar(m: THREE.Material): void {
  if (m.userData.dunkel) return;
  m.userData.dunkel = true;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const mitVertex = shader.vertexShader.includes("#include <begin_vertex>");
    // Weltlage des Bildpunkts; Sprites haben keinen transformierten Eckpunkt,
    // für sie zählt ihr Mittelpunkt.
    const lage = mitVertex
      ? `{
  vec4 dunkelLage = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  dunkelLage = instanceMatrix * dunkelLage;
  #endif
  vDunkelWelt = (modelMatrix * dunkelLage).xyz;
}`
      : "vDunkelWelt = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;";
    shader.vertexShader = (VERTEX_KOPF + shader.vertexShader).replace(
      "#include <fog_vertex>",
      `#include <fog_vertex>\n${lage}`,
    );
    shader.fragmentShader = (FRAGMENT_KOPF + shader.fragmentShader).replace(
      "#include <fog_fragment>",
      `#include <fog_fragment>${FRAGMENT_WIRKUNG}`,
    );
  };
  m.customProgramCacheKey = () => "dunkelzone";
  m.needsUpdate = true;
}

/** Macht alle Materialien eines Objekts samt Kindern verdunkelbar. */
export function macheVerdunkelbar(wurzel: THREE.Object3D): void {
  wurzel.traverse((o) => {
    if (o.userData.dunkelzone) return;
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) verdunkelbar(mat);
  });
}

/** Trübes Wasser als sichtbarer Körper der Zone, mit Schwebstoffen (AK2). */
/** Deckkraft der trüben Hülle, von außen gesehen. */
const HUELLE_DECKKRAFT = 0.6;

export class DunkelzonenDarstellung {
  readonly gruppe = new THREE.Group();
  private readonly huelle: THREE.Mesh;
  private readonly huellstoff: THREE.MeshBasicMaterial;
  private readonly schwebstoffe: THREE.Points;
  private readonly start: Float32Array;
  private zeit = 0;

  constructor(readonly zone: Quader) {
    uniforms.dunkelMin.value.set(zone.min.x, zone.min.y, zone.min.z);
    uniforms.dunkelMax.value.set(zone.max.x, zone.max.y, zone.max.z);
    const b = zone.max.x - zone.min.x;
    const h = zone.max.y - zone.min.y;
    const t = zone.max.z - zone.min.z;
    // Graugrünes, mattes Trübwasser: heller als das Schwarz der Tiefe, damit
    // es als Wasser und nicht als Loch gelesen wird.
    this.huellstoff = new THREE.MeshBasicMaterial({
      color: 0x1c2a2a,
      transparent: true,
      opacity: HUELLE_DECKKRAFT,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    this.huelle = new THREE.Mesh(new THREE.BoxGeometry(b, h, t), this.huellstoff);
    // Schwebstoffe: feine, matte Teilchen, gleichmäßig im Volumen verteilt.
    const anzahl = Math.min(500, Math.round(b * h * t * 0.9));
    this.start = new Float32Array(anzahl * 3);
    let s = 12345;
    const zufall = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < anzahl; i++) {
      this.start[i * 3] = (zufall() - 0.5) * b;
      this.start[i * 3 + 1] = (zufall() - 0.5) * h;
      this.start[i * 3 + 2] = (zufall() - 0.5) * t;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.start.slice(), 3));
    this.schwebstoffe = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        // Weiche, runde Teilchen statt Quadrate, wie die Schwebeteilchen der Tiefsee.
        map: leuchttextur(),
        color: 0x56706a,
        size: 0.1,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );
    this.gruppe.add(this.huelle, this.schwebstoffe);
    this.gruppe.position.set(
      (zone.min.x + zone.max.x) / 2,
      (zone.min.y + zone.max.y) / 2,
      (zone.min.z + zone.max.z) / 2,
    );
    // Die Zone selbst wird nicht verdunkelt.
    this.gruppe.traverse((o) => (o.userData.dunkelzone = true));
  }

  /**
   * Lage der Perle für die Verdunkelung; einmal je Bild. Die trübe Hülle
   * blendet aus, wenn die Perle eintaucht: Von außen gesehen läge sie sonst
   * auch vor der Perle, und im Inneren übernimmt die Verdunkelung je Bildpunkt.
   */
  setzePerle(p: V3): void {
    uniforms.dunkelPerle.value.set(p.x, p.y, p.z);
    const z = this.zone;
    const aussen = Math.hypot(
      Math.max(z.min.x - p.x, 0, p.x - z.max.x),
      Math.max(z.min.y - p.y, 0, p.y - z.max.y),
      Math.max(z.min.z - p.z, 0, p.z - z.max.z),
    );
    this.huellstoff.opacity = HUELLE_DECKKRAFT * glatt(0.2, 1.5, aussen);
    this.huelle.visible = this.huellstoff.opacity > 0.005;
  }

  /** Deckkraft der Hülle (für Tests). */
  get huellDeckkraft(): number {
    return this.huelle.visible ? this.huellstoff.opacity : 0;
  }

  aktualisiere(dt: number): void {
    this.zeit += dt;
    const pos = this.schwebstoffe.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const z = this.zeit;
    for (let i = 0; i < pos.count; i++) {
      const p = i * 3;
      // Langsames, gleichmäßiges Treiben um die Ausgangslage.
      pos.setXYZ(
        i,
        this.start[p]! + 0.15 * Math.sin(z * 0.3 + i),
        this.start[p + 1]! + 0.1 * Math.sin(z * 0.23 + i * 1.7),
        this.start[p + 2]! + 0.15 * Math.cos(z * 0.27 + i * 0.6),
      );
    }
    pos.needsUpdate = true;
  }
}
