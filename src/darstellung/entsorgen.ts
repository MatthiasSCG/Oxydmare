import * as THREE from "three";

// Gibt Speicher auf der Grafikkarte frei (Befund M3 der Prüfung Phase 2).
// Three.js räumt Geometrien, Materialien und Texturen nicht von selbst ab,
// wenn Objekte aus der Szene entfernt werden.

/**
 * Entsorgt Geometrien und Materialien eines Objekts samt Kindern.
 * @param texturen true: auch Texturen der Materialien freigeben. false für
 *   Objekte, die gemeinsam genutzte, zwischengespeicherte Texturen verwenden.
 *   Texturen mit `userData.geteilt` bleiben in jedem Fall erhalten, damit
 *   eine gemischte Gruppe sicher freigegeben werden kann (Befund N4, Phase 4).
 */
export function entsorge(wurzel: THREE.Object3D, texturen: boolean): void {
  wurzel.traverse((o) => {
    const k = o as THREE.Mesh;
    // Sprites teilen sich eine gemeinsame Geometrie von Three.js, sie bleibt.
    if (k.geometry && !(o instanceof THREE.Sprite)) k.geometry.dispose();
    const m = k.material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) {
      if (texturen) {
        for (const wert of Object.values(mat)) {
          if (wert instanceof THREE.Texture && !wert.userData.geteilt) wert.dispose();
        }
      }
      mat.dispose();
    }
  });
}
