// Schlanke Vektorrechnung für die Physik. Bewusst unabhängig von Three.js,
// damit die Spiellogik ohne Darstellung testbar bleibt.

export interface V3 {
  x: number;
  y: number;
  z: number;
}

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const kopie = (a: V3): V3 => ({ x: a.x, y: a.y, z: a.z });
export const plus = (a: V3, b: V3): V3 => v3(a.x + b.x, a.y + b.y, a.z + b.z);
export const minus = (a: V3, b: V3): V3 => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const mal = (a: V3, s: number): V3 => v3(a.x * s, a.y * s, a.z * s);
export const punkt = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const laenge = (a: V3): number => Math.hypot(a.x, a.y, a.z);
export const abstand = (a: V3, b: V3): number => laenge(minus(a, b));

export function normiert(a: V3): V3 {
  const l = laenge(a);
  return l > 1e-12 ? mal(a, 1 / l) : v3();
}

/** Lineare Überblendung von a nach b mit Anteil t. */
export const mischen = (a: V3, b: V3, t: number): V3 =>
  v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);

/** Addiert b·s auf a (verändert a). */
export function addiereSkaliert(a: V3, b: V3, s: number): void {
  a.x += b.x * s;
  a.y += b.y * s;
  a.z += b.z * s;
}
