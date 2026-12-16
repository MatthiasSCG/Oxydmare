import {
  drehungAus,
  hebungAus,
  schubAus,
  stossAus,
  type Eingabe,
  type Funktion,
} from "./eingabe";
import { RUHE, type Lage, type Taste } from "./gamepad";
import { neigungsversatz } from "./kamera";
import { v3 } from "./physik/vektor";
import { T } from "./texte";
import type { Spiel } from "./spiel";
import type { Tafel } from "./ui/tafel";

const GRAD = Math.PI / 180;

/**
 * Tempo des Hebens und Senkens im Verhältnis zum Drehtempo (T253). Der Weg
 * von unten nach oben ist kürzer als eine Umdrehung; mit vollem Drehtempo
 * schösse der Blick in unter einer Sekunde von Grenze zu Grenze.
 */
export const HEBETEMPO_ANTEIL = 0.6;

/**
 * Verbindet Eingabe, Spiel und Tafel: Start, Pause, Zeigerfang, Antrieb der
 * Perle und Drehen der Blickrichtung (F01-S02, F01-S03, F01-S04).
 */
export class Steuerung {
  /** Weitere Funktionstasten (Hilfe, Einstellungen), angeschlossen in E04. */
  beiFunktion: (f: Funktion) => void = () => {};
  /** Solange true, führt das Freigeben des Zeigers nicht zur Pause. */
  zeigerBewusstFrei = false;
  /** Wird beim Starten oder Fortsetzen aufgerufen (schließt z. B. das Einstellungsfeld). */
  beiWeiter: () => void = () => {};
  /** Abgelehnte Zeigerfänge in Folge. */
  private ablehnungen = 0;
  /** Lädt nach einer gelösten Kammer die nächste (F02-S03/AK3). */
  naechsteKammer: () => void = () => {};
  /** true, solange die Tafel nach einer gelösten Kammer steht. */
  private nachLoesung = false;
  /**
   * Eigene Kammern (F07-S01/AK3): Ist gesetzt, führt „weiter“ nach der
   * Lösung hierhin statt zur nächsten Kammer der Folge; das Spiel bleibt
   * dabei pausiert, der Aufruf öffnet selbst das Menü.
   */
  nachLoesungZurListe: (() => void) | null = null;
  /**
   * Zustand der Werkstatt (F07-S02/AK3, Übergangstabelle im Editorkonzept):
   * Beim Bauen wirken Eingabetaste und N nicht, Escape ruft
   * `beiWerkstattEscape`; in der Probe gilt die Steuerung des Spiels.
   */
  werkstatt: "aus" | "bauen" | "probe" = "aus";
  beiWerkstattEscape: () => void = () => {};
  /**
   * true nach dem Spielende, bis eine andere Kammer geladen ist (Befund M1,
   * Phase 9): Wer aus dem Abschlussbild ins Menü geht und dort weiterspielt,
   * kehrt ins Abschlussbild zurück statt in die gelöste letzte Kammer.
   */
  private nachSpielende = false;
  /** Pausenmenü; ohne Menü zeigt die Pause die schlichte Tafel. */
  menue: { zeige(hinweis?: string): void; verberge(): void } | null = null;
  /** Abschlussbild nach der letzten Kammer (F04-S05). */
  abschluss: { zeige(): void; verberge(): void; readonly offen: boolean } | null = null;
  /** Stand des Gamepads (F01-S09); ohne Gamepad in Ruhe. */
  gamepad: { readonly lage: Lage } | null = null;
  /**
   * true, solange eine Bedienung des Gamepads verarbeitet wird. Dann fordert
   * `weiter()` keinen Zeigerfang an (F01-S09/AK6, Entscheidung in E44): Ob
   * der Browser einen Tastendruck am Gamepad als Bedienung gelten lässt, ist
   * nicht gesichert, und eine Ablehnung hielte das Spiel mit Hinweis an.
   */
  private durchGamepad = false;
  /** Das laufende Spiel wurde mit dem Gamepad gestartet, ohne Zeigerfang. */
  private gamepadSpiel = false;

  constructor(
    private readonly spiel: Spiel,
    private readonly eingabe: Eingabe,
    private readonly tafel: Tafel,
  ) {
    tafel.beiStart = () => this.weiter();
    eingabe.bedienungHatVorrang = () => spiel.pausiert;
    eingabe.beiZeigerfang = (gefangen) => {
      if (!gefangen && !this.zeigerBewusstFrei && !spiel.pausiert) this.pause();
    };
    eingabe.beiEscape = () => {
      if (this.werkstatt === "bauen") this.beiWerkstattEscape();
      else if (!spiel.pausiert) this.pause();
      // Übergangstabelle im Editorkonzept (Befund M2, Prüfung Phase 13):
      // Escape in der Pause aus der Probe spielt die Probe weiter, nach einer
      // Lösung in der Probe führt es zurück ins Bauen (über „weiter“ und
      // `nachLoesungZurListe`). Im Spiel bleibt Escape in der Pause ohne Wirkung.
      else if (this.werkstatt === "probe" && !this.abschluss?.offen) this.weiter();
    };
    // Verliert das Spielfenster den Fokus, pausiert das Spiel (F04-S03/AK3).
    const fokusVerloren = () => {
      if (!spiel.pausiert && !this.zeigerBewusstFrei) this.pause();
    };
    window.addEventListener("blur", fokusVerloren);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) fokusVerloren();
    });
    eingabe.beiFunktion = (f) => {
      if (this.werkstatt === "bauen" && (f === "start" || f === "neustart")) return;
      // Übergangstabelle (Befund M2): In der Pause aus der Probe und nach einer
      // Lösung in der Probe wirkt N nicht; nach der Lösung auch H und F1 nicht.
      if (this.werkstatt === "probe" && spiel.pausiert && f === "neustart") return;
      if (this.werkstatt === "probe" && this.nachLoesung && f === "hilfe") return;
      if (f === "start") {
        // Im Abschlussbild wirkt die Eingabetaste nur auf dessen Knöpfe;
        // ohne Fokus darauf geht es nicht unbeabsichtigt weiter (F04-S05).
        if (spiel.pausiert && !this.abschluss?.offen) this.weiter();
      } else if (f === "neustart") {
        // Nach der Lösung bleibt die Kammer gelöst; N wirkt erst wieder in
        // der nächsten Kammer (Befunde N1, N2 der Prüfung Phase 2).
        if (!spiel.muschelspiel?.geloest) spiel.neustart();
      } else {
        this.beiFunktion(f);
      }
    };

    spiel.vorPhysik = (dt) => {
      const w = spiel.werte;
      // Ruhige Kamera (F05-S03/AK3): halbes Drehtempo
      const tempo = w.kameraDrehtempo * (w.ruhigeKamera ? 0.5 : 1);
      const b = eingabe.belegung;
      spiel.gier -= drehungAus(eingabe.gedrueckt, this.padLage(), b) * tempo * GRAD * dt;
      spiel.gier -= eingabe.rastenAbholen() * w.kameraRadSchritt * GRAD;
      // Blick heben senkt die Kamera, also die Neigung (F01-S09/AK2, AK11,
      // F01-S03/AK5).
      const heben = hebungAus(
        this.padLage(),
        w.gamepadBlickUmkehren,
        eingabe.gedrueckt,
        b,
      );
      spiel.neigungVersatz = neigungsversatz(
        spiel.neigungVersatz - heben * tempo * HEBETEMPO_ANTEIL * dt,
        w.kameraNeigung,
      );
    };
    // Die Zeigerbewegung eines Bildes wird gleichmäßig auf seine
    // Physikschritte verteilt. So wirkt schnelles Rollen gegen eine Wand
    // bei jeder Bildrate gleich (F01-S01/AK5).
    let stossJeSchritt = v3();
    spiel.antriebQuelle = (_dt, nr, anzahl) => {
      const w = spiel.werte;
      const schub = schubAus(
        eingabe.gedrueckt,
        eingabe.maus,
        spiel.gier,
        this.padLage(),
        eingabe.belegung,
      );
      if (nr === 0) {
        const { dx, dy } = eingabe.zeigerAbholen();
        const s = stossAus(dx, dy, spiel.gier, w.empfindlichkeit, w.achseUmkehren);
        stossJeSchritt = v3(s.x / anzahl, s.y / anzahl, s.z / anzahl);
      }
      return { schub, stoss: stossJeSchritt };
    };
    tafel.zeige("start");
  }

  /** Startet oder setzt das Spiel fort. Muss aus einer Nutzeraktion kommen. */
  weiter(): void {
    if (this.nachSpielende && this.spiel.muschelspiel?.geloest) {
      this.menue?.verberge();
      this.spiel.pausiert = true;
      this.spiel.abschluss = true;
      this.abschluss?.zeige();
      return;
    }
    this.nachSpielende = false;
    // Beim Fortsetzen gehört der Zeiger wieder dem Spiel, ein offenes
    // Einstellungsfeld wird geschlossen. Sonst würde Escape danach nicht
    // mehr pausieren (Befund M1 der Prüfung Phase 1).
    this.zeigerBewusstFrei = false;
    this.beiWeiter();
    this.abschluss?.verberge();
    this.spiel.abschluss = false;
    if (this.nachLoesung) {
      this.nachLoesung = false;
      if (this.nachLoesungZurListe) {
        this.nachLoesungZurListe();
        return;
      }
      this.naechsteKammer();
    }
    this.spiel.klang.aktivieren();
    this.eingabe.zeigerAbholen();
    this.spiel.pausiert = false;
    this.tafel.verberge();
    this.menue?.verberge();
    // Start mit dem Gamepad: kein Zeigerfang, der Zeiger wird ausgeblendet
    // (F01-S09/AK6). Ein Start mit Maus oder Tastatur fängt ihn wie bisher.
    this.gamepadSpiel = this.durchGamepad;
    if (this.gamepadSpiel) return;
    void this.eingabe.zeigerFangen().then((ok) => {
      if (ok) this.ablehnungen = 0;
      else this.zeigerAbgelehnt();
    });
  }

  /**
   * Läuft das Spiel und wurde es mit dem Gamepad gestartet? Die Bildschleife
   * des Gamepads blendet danach den Mauszeiger aus; eine einzige Stelle statt
   * eines Aufrufs in jedem Weg in die Pause, die Lösung oder die Werkstatt.
   */
  get spieltMitGamepad(): boolean {
    return this.gamepadSpiel && !this.spiel.pausiert && this.werkstatt !== "bauen";
  }

  /** Gamepad-Stand für die Perle. */
  private padLage(): Lage {
    return this.gamepad?.lage ?? RUHE;
  }

  /**
   * Taste am Gamepad (F01-S09/AK4). Führt die Wirkung so aus, als käme sie
   * vom Gamepad: `weiter()` fängt dann keinen Zeiger. Menüs und Abschlussbild
   * bedient `beiMenueTaste`; die Werkstatt beim Bauen nimmt keine Taste an,
   * wie Eingabetaste und N dort (Übergangstabelle im Editorkonzept).
   */
  /**
   * Verarbeitet eine Taste des Gamepads; true, wenn sie Menü oder Tafel galt
   * (dann taucht sie, falls dafür belegt, erst nach dem Loslassen, Befund N6
   * der Prüfung Phase 15).
   */
  gamepadTaste(t: Taste): boolean {
    const imMenue = this.werkstatt !== "bauen" && this.spiel.pausiert;
    this.durchGamepad = true;
    try {
      this.gamepadWirkung(t);
    } finally {
      this.durchGamepad = false;
    }
    return imMenue;
  }

  /** Menü und Abschlussbild bedienen; true, wenn die Taste dort verarbeitet wurde. */
  beiMenueTaste: (t: Taste) => boolean = () => false;

  private gamepadWirkung(t: Taste): void {
    if (this.werkstatt === "bauen") return;
    if (!this.spiel.pausiert) {
      if (t === "menue") this.pause();
      else if (t === "ansicht") this.beiFunktion("hilfe");
      return;
    }
    if (this.beiMenueTaste(t)) return;
    // Wie H und F1: nach einer Lösung in der Probe ohne Wirkung (Befund M2).
    if (t === "ansicht") {
      if (!(this.werkstatt === "probe" && this.nachLoesung)) this.beiFunktion("hilfe");
    }
    // Start- und Lösungstafel: A oder Menü-Taste wie die Eingabetaste.
    else if ((t === "a" || t === "menue") && this.tafel.sichtbar) this.weiter();
  }

  /**
   * Der Browser hat den Zeigerfang abgelehnt, meist kurz nach Escape. Beim
   * ersten Mal bleibt das Spiel mit Hinweis in der Pause, damit Trackball
   * und Maus nicht unbemerkt ohne Wirkung sind. Lehnt der Browser erneut
   * ab, geht es ohne Zeigerfang weiter (Steuerung per Tastatur).
   */
  private zeigerAbgelehnt(): void {
    this.ablehnungen++;
    if (this.ablehnungen >= 2 || this.spiel.pausiert || this.zeigerBewusstFrei) return;
    this.pause(T.tafel.zeigerAbgelehnt);
  }

  /**
   * Verwirft eine stehende Lösung, ohne „weiter“ auszuführen: beim Wechsel aus
   * der Lösung in der Probe zurück ins Bauen mit P. Sonst sähe der nächste
   * Start der Probe die alte Lösung und kehrte sofort ins Bauen zurück
   * (Befund M1, Prüfung Phase 13).
   */
  loesungVerwerfen(): void {
    this.nachLoesung = false;
  }

  /** Die Kammer ist gelöst: Tafel zeigen, weiter führt zur nächsten Kammer. */
  kammerGeloest(hinweis?: string): void {
    this.nachLoesung = true;
    this.spiel.pausiert = true;
    this.eingabe.loslassen();
    this.eingabe.zeigerFreigeben();
    this.menue?.verberge();
    this.tafel.zeige("geloest", hinweis);
  }

  /**
   * Die letzte Kammer ist gelöst (F04-S05/AK1): Abschlussbild statt
   * Lösungstafel. Anders als nach einer gewöhnlichen Kammer lädt „weiter“
   * danach keine Folgekammer; das Abschlussbild bietet die Kammerwahl und den
   * Neubeginn selbst an (AK2), sonst landete eine gewählte Kammer um eins
   * verschoben.
   */
  spielende(): void {
    this.nachLoesung = false;
    this.nachSpielende = true;
    this.spiel.pausiert = true;
    this.spiel.abschluss = true;
    this.eingabe.loslassen();
    this.eingabe.zeigerFreigeben();
    this.menue?.verberge();
    this.tafel.verberge();
    this.abschluss?.zeige();
  }

  pause(hinweis?: string): void {
    this.spiel.pausiert = true;
    this.eingabe.loslassen();
    this.eingabe.zeigerFreigeben();
    if (this.menue) {
      this.tafel.verberge();
      this.menue.zeige(hinweis);
    } else {
      this.tafel.zeige("pause", hinweis);
    }
  }

  /** Beginnt die Kammer neu und spielt weiter (Menüpunkt, F04-S03/AK2). */
  neuBeginnen(): void {
    if (!this.spiel.muschelspiel?.geloest) this.spiel.neustart();
    this.weiter();
  }
}
