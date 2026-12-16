import type { Gamepad } from "../../src/gamepad";
import type { Spiel } from "../../src/spiel";
import type { Steuerung } from "../../src/steuerung";
import type { leseKammer } from "../../src/welt/kammerformat";
import type { Kammer } from "../../src/welt/testkammer";
import type { Hintergrundpruefung } from "../../src/werkstatt/hintergrundpruefung";

// main.ts legt das Spielobjekt unter window.oxydmare ab, auch in der Spielfassung (T164).
declare global {
  interface Window {
    oxydmare: Spiel;
    oxydmareSteuerung: Steuerung;
    oxydmareLeseKammer: typeof leseKammer;
    oxydmareKammern: Kammer[];
    oxydmareHintergrundpruefung: typeof Hintergrundpruefung;
    oxydmareGamepad: Gamepad;
  }
}
