import * as THREE from "three";

// Spiegelungsumgebung im schwarz-goldenen Stil (F03-S01/AK2, AK3).
//
// Polierte Flächen und die Perle spiegeln eine unsichtbare Lichtszene: ein
// dunkler Raum mit wenigen warmgoldenen Lichtflächen. So erscheinen auf
// schwarzen, glänzenden Oberflächen goldene Lichtkanten statt weißer
// Reflexe. Die Szene wird einmal vorberechnet und nicht gezeichnet.

export function goldeneUmgebung(renderer: THREE.WebGLRenderer): THREE.Texture {
  const raum = new THREE.Scene();
  raum.background = new THREE.Color(0x020202);

  const flaeche = (
    breite: number,
    hoehe: number,
    farbe: number,
    staerke: number,
    pos: [number, number, number],
  ) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(breite, hoehe),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(farbe).multiplyScalar(staerke),
        side: THREE.DoubleSide,
      }),
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    raum.add(m);
  };

  // Große, weiche Fläche oben: gibt der Perle ihren goldenen Glanzbogen.
  flaeche(8, 3, 0xecd28c, 3.2, [0, 6, -2]);
  // Seitliche Streiflichter für Kanten an Säulen und Muscheln.
  flaeche(1.2, 6, 0xc9a24a, 2.4, [-6, 1, 1]);
  flaeche(1.2, 6, 0xc9a24a, 1.6, [6, 2, -3]);
  // Schwaches goldenes Horizontband: weiche Spiegelung auf Metallflächen.
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(9, 9, 2.5, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x8a6a2a).multiplyScalar(0.9),
      side: THREE.BackSide,
    }),
  );
  band.position.y = 0.5;
  raum.add(band);
  // Schwacher Gegenschein von unten, damit Unterseiten nicht ganz schwarz sind.
  flaeche(10, 10, 0x3a2c12, 0.6, [0, -6, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const textur = pmrem.fromScene(raum, 0.02).texture;
  pmrem.dispose();
  raum.traverse((o) => {
    const k = o as THREE.Mesh;
    k.geometry?.dispose();
    (k.material as THREE.Material | undefined)?.dispose();
  });
  return textur;
}
