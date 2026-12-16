import * as THREE from "three";
import { entsorge } from "./darstellung/entsorgen";
import { GlockenDarstellung } from "./darstellung/glocke";
import { AUSWAHL, Markierung, VORSCHAU } from "./darstellung/markierung";
import { Verbindungslinien } from "./darstellung/verbindungen";
import { erzeugeKammer } from "./darstellung/kammer";
import { PerlenDarstellung } from "./darstellung/perle";
import { erzeugeGrundszene, passeGroesseAn, type Grundszene } from "./darstellung/szene";
import { qualitaet, standardwerte, type Werte } from "./einstellungen";
import { folgeBewegung, fuehreKamera, neueKamera, type KameraZustand } from "./kamera";
import { Klang } from "./klang";
import { LOESUNGSDAUER, Loesungsinszenierung } from "./darstellung/loesung";
import { MuschelDarstellung } from "./darstellung/muschel";
import { RoehrenDarstellung } from "./darstellung/roehre";
import { StroemungsDarstellung } from "./darstellung/stroemung";
import { Tiefsee } from "./darstellung/tiefsee";
import { SchalterDarstellung, TorDarstellung, torfarbe } from "./darstellung/tor";
import { WirbelDarstellung } from "./darstellung/wirbel";
import { DunkelzonenDarstellung, macheVerdunkelbar } from "./darstellung/dunkelzone";
import { LichtDarstellung } from "./darstellung/licht";
import { SteinDarstellung } from "./darstellung/steine";
import { verfolgeStrahl, type Strahlweg } from "./physik/strahl";
import {
  BERUEHRUNG,
  beruehrteKugeln,
  bewege,
  bodenUnter,
  naechsterPunkt,
  type Kontakt,
  type Welt,
} from "./physik/kollision";
import { Beruehrungswaechter, LOESEABSTAND } from "./regeln/beruehrung";
import { Glocken } from "./regeln/glocken";
import { Muschelspiel, mischeZeichen, type Ereignis } from "./regeln/muscheln";
import {
  beschleunige,
  neuePerle,
  ohneAntrieb,
  type Antrieb,
  type PerleZustand,
} from "./physik/perle";
import { stroemungAn } from "./physik/stroemung";
import { Takt } from "./physik/takt";
import {
  kopie,
  laenge,
  mal,
  minus,
  mischen,
  plus,
  punkt,
  v3,
  type V3,
} from "./physik/vektor";
import { wirbelAn } from "./physik/wirbel";
import {
  alsWelt,
  GLOCKE_RADIUS,
  MUSCHEL_RADIUS,
  PERLE_RADIUS,
  SCHALTER_RADIUS,
  SOCKEL_RADIUS,
  STEIN_RADIUS,
  type Kammer,
} from "./welt/testkammer";
import { lichtquellen, lichtwelt } from "./welt/lichtwelt";

/** Ab dieser Aufprallgeschwindigkeit gibt es Ton und Lichtpuls. */
const SPUERBARER_AUFPRALL = 0.4;

/**
 * Drehtempo der Kamera im Abschlussbild (F04-S05/AK1), Bogenmaß je Sekunde:
 * eine Umrundung in etwa 50 Sekunden. Bei „Ruhige Kamera“ steht sie still (AK3).
 */
export const ABSCHLUSS_DREHTEMPO = 0.125;

/**
 * Physikschritte ohne Berührung, nach denen ein Schalter erneut auslöst
 * (0,2 s bei 120 Schritten je Sekunde). Gegen Prellen, wenn die Perle auf
 * einem Wechselschalter aufliegt oder abprallt (F06-S06/AK3).
 */
export const SCHALTER_PAUSE = 24;

/**
 * Spielzustand und Bildschleife. Verbindet Physik, Kamera, Darstellung und
 * Klang. Die Eingabe wird über `vorPhysik` und `antriebQuelle` angeschlossen.
 */
export class Spiel {
  readonly g: Grundszene;
  readonly takt = new Takt();
  readonly klang = new Klang();
  werte: Werte = standardwerte();
  perle: PerleZustand;
  /** Zustand vor dem letzten Physikschritt, für die Überblendung. */
  private vorher: V3;
  /** Überblendete Position, die gerade gezeigt wird. */
  angezeigt: V3;
  pausiert = true;
  private readonly darstellung: PerlenDarstellung;
  /** Zuletzt angewendete Grafikqualität, −1 = noch keine. */
  private angewendeteQualitaet = -1;
  private uhr = new THREE.Timer();
  letzteKontakte: Kontakt[] = [];
  aufprallZaehler = 0;
  /** Zeitpunkt (Spielzeit) und Stärke des letzten Aufprallsignals. */
  private letztesSignal = { zeit: -1, staerke: 0 };
  private spielzeit = 0;

  /** Blickrichtung um die senkrechte Achse (Bogenmaß), 0 blickt nach −z. */
  gier = 0;
  /**
   * Versatz zur Grundneigung der Kamera in Grad, verstellt mit dem rechten
   * Stick des Gamepads (F01-S09/AK2, T253); negativ hebt den Blick.
   */
  neigungVersatz = 0;
  /** Abschlussbild nach der letzten Kammer: Die Kamera umkreist die Perle langsam. */
  abschluss = false;
  /** Geglättete Bildrate in Bildern pro Sekunde (Anzeige im Einstellungsfeld). */
  bildrate = 60;

  /** Liefert den Antrieb für den nächsten Physikschritt. */
  antriebQuelle: (dt: number, schrittNr: number, anzahl: number) => Antrieb = () =>
    ohneAntrieb();
  /** Wird je Bild vor der Physik aufgerufen (Blickrichtung aus der Eingabe). */
  vorPhysik: (dt: number) => void = () => {};
  /** Wird bei jeder wirksamen Berührung einer Atemmuschel aufgerufen. */
  beiMuschel: (e: Ereignis) => void = () => {};
  /** Meldet gelöste und gesamte Paare (Fortschrittsanzeige, F02-S04/AK2). */
  beiFortschritt: (geloest: number, gesamt: number) => void = () => {};
  /** Wird aufgerufen, wenn die Inszenierung einer gelösten Kammer weit genug ist. */
  beiKammerGeloest: () => void = () => {};
  kamera: KameraZustand;

  kammer!: Kammer;
  /** Welt der Physik: Kammer samt Muscheln als feste Körper. */
  welt!: Welt;
  /** Spielregel der Atemmuscheln, null in Kammern ohne Muscheln. */
  muschelspiel: Muschelspiel | null = null;
  muscheln: MuschelDarstellung[] = [];
  /** Sichtbare Strömungen der Kammer (F06-S01/AK2). */
  stroemungen: StroemungsDarstellung[] = [];
  /** Strömungsröhren der Kammer (F06-S04/AK2). */
  roehren: RoehrenDarstellung[] = [];
  /** Wirbel der Kammer (F06-S05/AK2). */
  wirbel: WirbelDarstellung[] = [];
  /** Dunkelzone der Kammer (F06-S08), sonst null. */
  dunkelzone: DunkelzonenDarstellung | null = null;
  /** Lichtstrahl, Spiegelmuscheln und Lichtaugen (F06-S09), sonst null. */
  licht: LichtDarstellung | null = null;
  /** Stellung je Spiegelmuschel: true aufgeklappt. */
  spiegelOffen: boolean[] = [];
  /** Lichtaugen, die der Strahl seit dem Neubeginn getroffen hat. */
  readonly augenGetroffen = new Set<number>();
  /** Zuletzt berechneter Weg je Leuchtqualle (für Tests). */
  strahlwege: Strahlweg[] = [];
  /** Leuchtsteine und Sockel (F06-S10). */
  steinbild: SteinDarstellung | null = null;
  /** Aktueller Ort je Stein. */
  steinOrte: V3[] = [];
  /** Index des getragenen Steins oder null. */
  getragen: number | null = null;
  /** Stein je Sockel oder null. */
  sockelStein: (number | null)[] = [];
  private steinRichtung = v3(0, 0, -1);
  /** Tore und Schalter der Kammer (F06-S02). */
  tore: TorDarstellung[] = [];
  schalter: SchalterDarstellung[] = [];
  /**
   * Indizes der geöffneten Tore. Gewöhnliche Schalter öffnen bis zum Neubeginn
   * (F06-S02/AK4), Wechselschalter schalten um (F06-S06/AK1).
   */
  readonly toreOffen = new Set<number>();
  /** Tore, die sich schließen sollen, sobald die Perle sie verlassen hat (F06-S06/AK3). */
  readonly schliessenAusstehend = new Set<number>();
  /** Physikschritt der letzten Berührung je Schalter, gegen Prellen beim Aufliegen. */
  private readonly schalterZuletzt = new Map<number, number>();
  private physikschritt = 0;
  /** Spielzeit der Physik in Sekunden; steht in der Pause still (Heilung der Glocken). */
  physikzeit = 0;
  /** Glasglocken über Muscheln (F06-S07); Index wie in `kammer.muscheln`. */
  glocken = new Glocken(new Set());
  readonly glockenBilder = new Map<number, GlockenDarstellung>();
  /** Zufallsgeber für die Verteilung der Zeichen (für Tests austauschbar). */
  zufall: () => number = Math.random;
  /** Muscheln, die die Perle im letzten Physikschritt berührt hat. */
  private readonly waechter = new Beruehrungswaechter();
  /** Zahl aller Berührungsbeginne an Muscheln, auch ohne Wirkung (für Tests). */
  beruehrungen = 0;
  private kammerGruppe = new THREE.Group();
  private loesung!: Loesungsinszenierung;
  /** Schwebeteilchen, Lichtakzente und Spur (F03-S02). */
  tiefsee!: Tiefsee;
  /**
   * Draufsicht für die Kammergestaltung (T089): senkrecht von oben ohne
   * Perspektive und ohne Wassertrübung. Nur über den Testzugang erreichbar
   * (Bildschirmfotos im Container), keine Taste in der Spielfassung (T164).
   */
  draufsicht = false;
  private readonly draufKamera = new THREE.OrthographicCamera();
  /**
   * Bau-Kamera der Werkstatt (F07-S02/AK4, T202): Ist sie gesetzt, folgt die
   * Kamera nicht der Perle, sondern steht frei an `pos` mit Blickrichtung
   * nach Gier und Neigung (Grad), ohne seitliches Kippen (F05-S03/AK1).
   */
  bauKamera: { pos: V3; gier: number; neigung: number } | null = null;
  private readonly zeigerstrahl = new THREE.Raycaster();
  /** Art der Kamera, mit der zuletzt gezeichnet wurde (für Tests). */
  zuletztGezeichnetMit = "";
  /** Spielzeit, zu der die Kammer gelöst wurde, sonst −1. */
  private geloestSeit = -1;
  /** Hervorhebung einer fehlerhaften Stelle in der Werkstatt (F07-S03/AK1). */
  readonly markierung: Markierung;
  /** Gewähltes Element und Vorschau eines neuen Elements im Editor (F07-S04, T229). */
  readonly auswahl: Markierung;
  readonly vorschau: Markierung;
  /** Verbindungen von Schaltern, Lichtaugen und Sockeln zu ihren Toren im Editor (T233). */
  readonly verbindungen: Verbindungslinien;

  constructor(leinwand: HTMLCanvasElement, kammer: Kammer) {
    this.g = erzeugeGrundszene(leinwand);
    this.loesung = new Loesungsinszenierung(this.g);
    this.tiefsee = new Tiefsee(900);
    this.g.szene.add(this.tiefsee.gruppe);
    this.g.szene.add(this.kammerGruppe);
    this.markierung = new Markierung(this.g.szene);
    this.auswahl = new Markierung(this.g.szene, AUSWAHL);
    this.vorschau = new Markierung(this.g.szene, VORSCHAU);
    this.verbindungen = new Verbindungslinien(this.g.szene);
    this.darstellung = new PerlenDarstellung(this.g.szene, PERLE_RADIUS);
    this.perle = neuePerle(kammer.start);
    this.vorher = kopie(kammer.start);
    this.angezeigt = kopie(kammer.start);
    this.kamera = neueKamera(kammer.start, this.gier, this.werte.kameraAbstand);
    this.ladeKammer(kammer);
    passeGroesseAn(this.g);
    window.addEventListener("resize", () => passeGroesseAn(this.g));
  }

  /** Baut eine Kammer auf und setzt Perle und Muscheln an den Anfang. */
  ladeKammer(kammer: Kammer): void {
    this.kammer = kammer;
    this.abschluss = false;
    // Alte Muscheln (gemeinsame Texturen bleiben) und alte Kammer freigeben.
    this.entsorgeMuscheln();
    this.g.szene.remove(this.kammerGruppe);
    entsorge(this.kammerGruppe, true);
    this.kammerGruppe = new THREE.Group();
    this.kammerGruppe.add(erzeugeKammer(kammer));
    // Strömungsteilchen gehören zur Kammergruppe und werden mit ihr freigegeben.
    // Röhren zeichnen ihre Strömung selbst, nur im Kanal (F06-S04/AK2).
    const roehren = kammer.roehren ?? [];
    const roehrenstroeme = new Set(roehren.map((r) => r.stroemung));
    this.stroemungen = (kammer.stroemungen ?? [])
      .filter((s) => !roehrenstroeme.has(s))
      .map((s) => new StroemungsDarstellung(s));
    for (const s of this.stroemungen) this.kammerGruppe.add(s.striche);
    this.roehren = roehren.map((r) => new RoehrenDarstellung(r));
    for (const r of this.roehren) this.kammerGruppe.add(r.gruppe);
    this.wirbel = (kammer.wirbel ?? []).map((w) => new WirbelDarstellung(w, kammer.raum));
    for (const w of this.wirbel) this.kammerGruppe.add(w.striche);
    this.tore = (kammer.tore ?? []).map((t, i) => new TorDarstellung(t, torfarbe(i)));
    this.schalter = (kammer.schalter ?? []).map(
      (s) =>
        new SchalterDarstellung(
          s,
          SCHALTER_RADIUS,
          torfarbe(s.tor),
          s.wechselt?.map((t) => torfarbe(t)),
        ),
    );
    for (const d of [...this.tore, ...this.schalter]) this.kammerGruppe.add(d.gruppe);
    // Lichtstrahl (F06-S09): Darstellung gehört zur Kammergruppe.
    const lichtsockel = (kammer.sockel ?? []).filter((s) => s.richtung).length;
    this.licht =
      (kammer.lichter ?? []).length + lichtsockel > 0
        ? new LichtDarstellung(
            kammer.lichter ?? [],
            kammer.spiegel ?? [],
            kammer.augen ?? [],
            lichtsockel,
          )
        : null;
    if (this.licht) this.kammerGruppe.add(this.licht.gruppe);
    // Leuchtsteine und Sockel (F06-S10).
    this.steinbild =
      (kammer.steine ?? []).length > 0
        ? new SteinDarstellung(kammer.steine!, kammer.sockel ?? [])
        : null;
    if (this.steinbild) this.kammerGruppe.add(this.steinbild.gruppe);
    // Dunkelzone (F06-S08): Die Kammergruppe wird samt Zone mit ihr freigegeben.
    this.dunkelzone = kammer.dunkelzone
      ? new DunkelzonenDarstellung(kammer.dunkelzone)
      : null;
    if (this.dunkelzone) {
      macheVerdunkelbar(this.kammerGruppe);
      this.kammerGruppe.add(this.dunkelzone.gruppe);
    }
    this.tiefsee.setzeLichter(kammer.raum);
    this.g.szene.add(this.kammerGruppe);
    this.neustart();
  }

  /** Mischt die Zeichen neu und schließt alle Muscheln. */
  private entsorgeMuscheln(): void {
    for (const m of this.muscheln) {
      this.kammerGruppe.remove(m.gruppe);
      entsorge(m.gruppe, false);
    }
    this.muscheln = [];
    for (const g of this.glockenBilder.values()) {
      this.kammerGruppe.remove(g.gruppe);
      entsorge(g.gruppe, false);
    }
    this.glockenBilder.clear();
  }

  private setzeMuschelnZurueck(): void {
    this.entsorgeMuscheln();
    this.waechter.zuruecksetzen();
    const plaetze = this.kammer.muscheln ?? [];
    // Neubeginn senkt alle Glocken wieder (F06-S07/AK2).
    const mitGlocke = plaetze.flatMap((p, i) => (p.glocke ? [i] : []));
    this.glocken = new Glocken(new Set(mitGlocke));
    for (const i of mitGlocke) {
      const g = new GlockenDarstellung(plaetze[i]!, GLOCKE_RADIUS);
      this.glockenBilder.set(i, g);
      this.kammerGruppe.add(g.gruppe);
    }
    if (plaetze.length === 0) {
      this.muschelspiel = null;
      this.beiFortschritt(0, 0);
      return;
    }
    const zeichen = mischeZeichen(plaetze.length / 2, this.zufall);
    this.muschelspiel = new Muschelspiel(zeichen);
    this.muscheln = plaetze.map(
      (p, i) => new MuschelDarstellung(p, MUSCHEL_RADIUS, zeichen[i]!),
    );
    for (const m of this.muscheln) this.kammerGruppe.add(m.gruppe);
    // Neue Muscheln und Glocken liegen in der Kammergruppe: mit verdunkeln (F06-S08).
    if (this.dunkelzone) macheVerdunkelbar(this.kammerGruppe);
    this.beiFortschritt(0, this.muschelspiel.paareGesamt);
  }

  /** Wendet eine geänderte Grafikqualität an (F05-S02/AK3). */
  private wendeQualitaetAn(): void {
    const stufe = this.werte.grafik;
    if (stufe === this.angewendeteQualitaet) return;
    this.angewendeteQualitaet = stufe;
    const q = qualitaet(stufe);
    this.g.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelfaktor));
    passeGroesseAn(this.g);
    if (this.tiefsee.teilchenzahl !== q.teilchen)
      this.tiefsee.setzeTeilchenzahl(q.teilchen);
    this.darstellung.setzeSchimmer(q.schimmer);
  }

  /** Überträgt geänderte Klangeinstellungen (F03-S03/AK3). */
  private stelleKlang(): void {
    const w = this.werte;
    const p = this.klang.aktuellerPegel;
    if (p.gesamt === w.lautstaerke && p.musik === w.musik && p.aus === w.klangAus) return;
    this.klang.setzePegel({ gesamt: w.lautstaerke, musik: w.musik, aus: w.klangAus });
  }

  /** Aktuell angewendete Grafikqualität (für Tests). */
  get grafikstufe(): number {
    return this.angewendeteQualitaet;
  }

  /** Klang zu einem Ereignis der Spielregel (F02-S01/AK3). */
  private klingeMuschel(e: Ereignis, s: Muschelspiel): void {
    const zeichen = (i: number) => s.muscheln[i]!.zeichen;
    switch (e.art) {
      case "geoeffnet":
        this.klang.muschel(zeichen(e.muschel));
        break;
      case "fehlgriff":
        this.klang.muschel(zeichen(e.geoeffnet));
        this.klang.fehlgriff();
        break;
      case "paar":
        this.klang.paar(zeichen(e.muscheln[1]));
        break;
      case "geloest":
        this.klang.paar(zeichen(e.muscheln[1]));
        this.klang.geloest();
        break;
    }
  }

  /** Anzahl der Muscheln; dahinter folgen die Schalter in `welt.kugeln`. */
  private get anzahlMuscheln(): number {
    return (this.kammer.muscheln ?? []).length;
  }

  /**
   * Schalter (F06-S02/AK1, AK2; F06-S06/AK1, AK3): Ein Schalter löst bei
   * Berührungsbeginn aus. Wer auf ihm aufliegt, berührt ihn in fast jedem
   * Schritt; erst nach einer Pause von `SCHALTER_PAUSE` gilt die nächste
   * Berührung als neuer Beginn. Ein gewöhnlicher Schalter öffnet sein Tor,
   * ein Wechselschalter kehrt den Zustand seiner Tore um.
   */
  private pruefeSchalter(beruehrt: ReadonlySet<number>): void {
    const plaetze = this.kammer.schalter ?? [];
    let geaendert = false;
    for (const i of beruehrt) {
      const j = i - this.anzahlMuscheln;
      if (j < 0) continue;
      const zuletzt = this.schalterZuletzt.get(j);
      this.schalterZuletzt.set(j, this.physikschritt);
      if (zuletzt !== undefined && this.physikschritt - zuletzt <= SCHALTER_PAUSE)
        continue;
      // Spiegelmuscheln stehen hinter den Schaltern (F06-S09/AK2): Jede
      // Berührung klappt sie um, mit derselben Prellsperre wie ein Schalter.
      const k = j - plaetze.length;
      if (k >= 0 && k < this.spiegelOffen.length) {
        this.spiegelOffen[k] = !this.spiegelOffen[k];
        this.licht?.setzeSpiegel(k, this.spiegelOffen[k]!);
        this.klang.spiegel();
        continue;
      }
      const s = plaetze[j];
      if (!s) continue;
      if (s.wechselt) {
        for (const t of s.wechselt)
          if (this.toreOffen.has(t) && !this.schliessenAusstehend.has(t))
            this.schliesseTor(t);
          else this.oeffneTor(t);
        this.schalter[j]?.ausloesen();
      } else if (!this.toreOffen.has(s.tor) || this.schliessenAusstehend.has(s.tor)) {
        this.oeffneTor(s.tor);
      } else continue;
      this.klang.tor();
      geaendert = true;
    }
    if (geaendert) this.toreGeaendert();
  }

  /** Öffnet ein Tor; ein ausstehendes Schließen entfällt. */
  private oeffneTor(t: number): void {
    this.schliessenAusstehend.delete(t);
    this.toreOffen.add(t);
    this.tore[t]?.oeffne();
  }

  /** Schließt ein Tor, aber erst, wenn die Perle es verlassen hat (F06-S06/AK3). */
  private schliesseTor(t: number): void {
    if (this.perleImTor(t)) {
      this.schliessenAusstehend.add(t);
      return;
    }
    this.schliessenAusstehend.delete(t);
    this.toreOffen.delete(t);
    this.tore[t]?.zu();
  }

  /** Überlappt die Perle den Bereich des Tors? Mit kleinem Rand. */
  perleImTor(t: number): boolean {
    const q = this.kammer.tore?.[t]?.bereich;
    if (!q) return false;
    const p = this.perle.pos;
    return laenge(minus(p, naechsterPunkt(q, p))) < PERLE_RADIUS + 0.05;
  }

  /** Schließt ausstehende Tore, sobald die Perle sie verlassen hat. */
  private pruefeAusstehendeTore(): void {
    let geaendert = false;
    for (const t of [...this.schliessenAusstehend]) {
      if (this.perleImTor(t)) continue;
      this.schliesseTor(t);
      geaendert = true;
    }
    // Auch das verzögerte Schließen ist hörbar (F06-S06/AK1, Befund N3, Phase 8).
    if (geaendert) {
      this.klang.tor();
      this.toreGeaendert();
    }
  }

  /** Physik und Anzeige der Schalter folgen den Torstellungen. */
  private toreGeaendert(): void {
    // Das Tor ist sofort durchlässig oder fest, die Stäbe folgen sichtbar danach.
    this.baueWelt();
    // Gewöhnliche Schalter zeigen „gedrückt“, solange ihr Tor offen ist.
    (this.kammer.schalter ?? []).forEach((p, j) => {
      if (!p.wechselt) this.schalter[j]?.setze(this.toreOffen.has(p.tor));
    });
  }

  /**
   * Lichtstrahl (F06-S09/AK1 bis AK3): je Bild neu verfolgt, weil die Perle
   * ihn unterbrechen kann. Er endet an Hindernissen, geschlossenen Toren,
   * Muscheln, Schaltern und der Perle; aufgeklappte Spiegelmuscheln lenken
   * ihn mit der Vorderseite um, zugeklappte und Rückseiten halten ihn auf.
   * Ein getroffenes Lichtauge öffnet sein Tor bis zum Neubeginn; in der Pause
   * wird der Strahl gezeigt, aber nichts ausgelöst.
   */
  private verfolgeLicht(): void {
    const k = this.kammer;
    // Umgebung und Quellen gemeinsam mit der Lösbarkeitsprüfung (T156); die
    // Perle hält den Strahl auf.
    const welt = lichtwelt(k, this.welt, (j) => !!this.spiegelOffen[j], this.perle.pos);
    let geoeffnet = false;
    // Quellen: Leuchtquallen, danach Lichtsockel; ein Sockel strahlt erst mit
    // eingesetztem Stein (F06-S10/AK2).
    const quellen = lichtquellen(k, (j) => this.sockelStein[j] !== null);
    this.strahlwege = quellen.map((l, i) => {
      if (!l.an) {
        this.licht!.setzeStrahl(i, []);
        return { punkte: [], spiegel: [], ende: { art: "raum" as const } };
      }
      const weg = verfolgeStrahl(l.start, l.richtung, welt);
      this.licht!.setzeStrahl(i, weg.punkte);
      const ende = weg.ende;
      if (ende.art === "ziel" && !this.pausiert && !this.augenGetroffen.has(ende.index)) {
        this.augenGetroffen.add(ende.index);
        this.licht!.setzeAuge(ende.index, true);
        const tor = k.augen![ende.index]!.tor;
        if (!this.toreOffen.has(tor) || this.schliessenAusstehend.has(tor)) {
          this.oeffneTor(tor);
          geoeffnet = true;
        }
      }
      return weg;
    });
    if (geoeffnet) {
      this.klang.tor();
      this.toreGeaendert();
    }
  }

  /**
   * Leuchtsteine und Sockel (F06-S10/AK1 bis AK3): Ohne Stein nimmt die Perle
   * einen berührten Stein auf; mit Stein setzt sie ihn in einen berührten,
   * leeren Sockel. Ein Sockel mit Tor öffnet es bis zum Neubeginn, ein
   * Lichtsockel strahlt (siehe verfolgeLicht).
   */
  private pruefeSteine(beruehrt: ReadonlySet<number>): void {
    const k = this.kammer;
    const steine = k.steine ?? [];
    if (steine.length === 0) return;
    if (this.getragen === null) {
      const reichweite = PERLE_RADIUS + STEIN_RADIUS + BERUEHRUNG;
      const i = this.steinOrte.findIndex(
        (p, i) =>
          !this.sockelStein.includes(i) && laenge(minus(this.perle.pos, p)) <= reichweite,
      );
      if (i >= 0) {
        this.getragen = i;
        this.klang.stein();
      }
      return;
    }
    const versatz =
      this.anzahlMuscheln + (k.schalter ?? []).length + (k.spiegel ?? []).length;
    for (const b of beruehrt) {
      const j = b - versatz;
      const s = k.sockel?.[j];
      if (!s || this.sockelStein[j] !== null) continue;
      const stein = this.getragen;
      this.sockelStein[j] = stein;
      this.getragen = null;
      this.steinOrte[stein] = v3(
        s.pos.x,
        s.pos.y + SOCKEL_RADIUS + STEIN_RADIUS * 0.6,
        s.pos.z,
      );
      this.steinbild?.setzeSockel(j, true);
      this.klang.stein();
      if (
        s.tor !== undefined &&
        (!this.toreOffen.has(s.tor) || this.schliessenAusstehend.has(s.tor))
      ) {
        this.oeffneTor(s.tor);
        this.klang.tor();
        this.toreGeaendert();
      }
      return;
    }
  }

  /** Der getragene Stein schwebt hinter der Perle her (je Bild, nur Darstellung). */
  private fuehreSteine(dt: number): void {
    if (!this.steinbild) return;
    if (this.getragen !== null) {
      const v = this.perle.vel;
      const tempo = laenge(v);
      if (tempo > 0.2) this.steinRichtung = mal(v, 1 / tempo);
      const ziel = v3(
        this.angezeigt.x - this.steinRichtung.x * 1.1,
        this.angezeigt.y - this.steinRichtung.y * 1.1 + 0.3,
        this.angezeigt.z - this.steinRichtung.z * 1.1,
      );
      const p = this.steinOrte[this.getragen]!;
      const f = 1 - Math.exp(-6 * dt);
      this.steinOrte[this.getragen] = v3(
        p.x + (ziel.x - p.x) * f,
        p.y + (ziel.y - p.y) * f,
        p.z + (ziel.z - p.z) * f,
      );
    }
    this.steinOrte.forEach((p, i) => this.steinbild!.setzeStein(i, p));
  }

  /** Welt der Physik aus Torstellungen und gehobenen Glocken. */
  private baueWelt(): void {
    this.welt = alsWelt(this.kammer, this.toreOffen, this.glocken.gehoben);
  }

  /**
   * Glasglocken (F06-S07/AK2, AK3): Wer eine geschlossene Glocke berührt,
   * hebt sie, wenn die Annäherung senkrecht zum Glas langsamer als die
   * Grenze war, sonst springt sie. Maßgeblich ist die Geschwindigkeit vor der
   * Kollision dieses Schritts, `vorher` die Lage zu Schrittbeginn.
   */
  private pruefeGlocken(beruehrt: ReadonlySet<number>, vorher: V3, tempo: V3): void {
    const plaetze = this.kammer.muscheln ?? [];
    let gehoben = false;
    for (const i of beruehrt) {
      if (!this.glocken.geschlossen(i)) continue;
      const d = minus(vorher, plaetze[i]!.pos);
      const l = laenge(d);
      const n = l > 1e-9 ? mal(d, 1 / l) : v3(0, 1, 0);
      const annaeherung = Math.max(0, -punkt(tempo, n));
      const e = this.glocken.beruehre(i, annaeherung, this.physikzeit);
      if (e === "gehoben") {
        this.klang.glockeHebt();
        gehoben = true;
      } else if (e === "gesprungen") this.klang.klirren();
    }
    if (gehoben) this.baueWelt();
  }

  /**
   * Wertet Berührungsbeginne aus; Dauerkontakt zählt nur einmal. `verdeckt`:
   * Muscheln unter geschlossener Glocke; ihr Körper ist die Glocke (F06-S07/AK1).
   */
  private pruefeMuscheln(
    alleBeruehrt: ReadonlySet<number>,
    verdeckt: ReadonlySet<number>,
  ): void {
    const s = this.muschelspiel;
    if (!s) return;
    const n = this.anzahlMuscheln;
    const nurMuscheln = (l: Iterable<number>) =>
      new Set([...l].filter((i) => i < n && !verdeckt.has(i)));
    const beruehrt = nurMuscheln(alleBeruehrt);
    const nah = nurMuscheln(
      beruehrteKugeln(this.perle.pos, PERLE_RADIUS, this.welt, LOESEABSTAND),
    );
    for (const i of this.waechter.schritt(beruehrt, nah)) {
      this.beruehrungen++;
      const e = s.beruehre(i);
      if (e.art === "keine") continue;
      s.muscheln.forEach((m, j) => this.muscheln[j]!.setzeZustand(m.zustand));
      this.klingeMuschel(e, s);
      if (e.art === "geloest") {
        this.loesung.starte(
          (this.kammer.muscheln ?? []).map((m) => m.pos),
          !this.werte.ruhigeKamera,
        );
        this.geloestSeit = this.spielzeit;
      }
      this.beiMuschel(e);
      this.beiFortschritt(s.paareGeloest, s.paareGesamt);
    }
  }

  starte(): void {
    // Verborgene Seite liefert Zeitschritt 0, das Spiel springt danach nicht.
    this.uhr.connect(document);
    this.g.renderer.setAnimationLoop((zeit) => {
      this.uhr.update(zeit);
      this.bild();
    });
  }

  /** Setzt die Perle an den Start zurück. */
  neustart(): void {
    this.perle = neuePerle(this.kammer.start);
    this.vorher = kopie(this.kammer.start);
    this.gier = 0;
    this.neigungVersatz = 0;
    this.kamera = neueKamera(this.kammer.start, this.gier, this.werte.kameraAbstand);
    this.takt.zuruecksetzen();
    // Neubeginn schließt alle Tore (F06-S02/AK4).
    this.toreOffen.clear();
    this.schliessenAusstehend.clear();
    this.schalterZuletzt.clear();
    for (const t of this.tore) t.schliesse();
    for (const s of this.schalter) s.setze(false);
    // Spiegelmuscheln in Anfangsstellung, Lichtaugen wieder dunkel (F06-S09).
    this.spiegelOffen = (this.kammer.spiegel ?? []).map((s) => s.offen);
    this.spiegelOffen.forEach((o, k) => this.licht?.setzeSpiegel(k, o));
    this.augenGetroffen.clear();
    (this.kammer.augen ?? []).forEach((_, k) => this.licht?.setzeAuge(k, false));
    // Steine an ihren Anfangsort, Sockel leer (F06-S10/AK3).
    this.steinOrte = (this.kammer.steine ?? []).map((p) => kopie(p));
    this.getragen = null;
    this.sockelStein = (this.kammer.sockel ?? []).map(() => null);
    this.sockelStein.forEach((_, j) => this.steinbild?.setzeSockel(j, false));
    this.setzeMuschelnZurueck();
    this.baueWelt();
    this.loesung.zuruecksetzen();
    this.geloestSeit = -1;
  }

  private bild(): void {
    const echt = this.uhr.getDelta();
    if (echt > 0) this.bildrate += (1 / echt - this.bildrate) * 0.05;
    const dt = Math.min(echt, 0.1);
    this.spielzeit += dt;
    const kontakte: Kontakt[] = [];
    let anteil = 1;
    if (!this.pausiert) {
      this.vorPhysik(dt);
      anteil = this.takt.vorruecken(dt, (h, nr, anzahl) => {
        this.vorher = kopie(this.perle.pos);
        const stroemung = plus(
          stroemungAn(this.perle.pos, this.kammer.stroemungen ?? [], this.werte),
          wirbelAn(this.perle.pos, this.kammer.wirbel ?? [], this.werte),
        );
        beschleunige(
          this.perle,
          this.antriebQuelle(h, nr, anzahl),
          this.werte,
          h,
          stroemung,
        );
        const beruehrt = new Set<number>();
        const tempo = kopie(this.perle.vel);
        const verdeckt = new Set(
          [...this.glocken.muscheln].filter((i) => this.glocken.geschlossen(i)),
        );
        kontakte.push(
          ...bewege(this.perle, PERLE_RADIUS, this.welt, this.werte, h, beruehrt),
        );
        this.physikschritt++;
        this.physikzeit += h;
        this.pruefeSchalter(beruehrt);
        this.pruefeAusstehendeTore();
        this.pruefeGlocken(beruehrt, this.vorher, tempo);
        this.pruefeSteine(beruehrt);
        this.pruefeMuscheln(beruehrt, verdeckt);
      });
    }
    for (const m of this.muscheln) m.aktualisiere(dt);
    for (const [i, g] of this.glockenBilder) {
      g.setze(
        this.glocken.zustand(i, this.physikzeit),
        this.glocken.heilung(i, this.physikzeit),
      );
      g.aktualisiere(this.pausiert ? 0 : dt);
    }
    for (const s of this.stroemungen) s.aktualisiere(this.pausiert ? 0 : dt);
    for (const r of this.roehren) r.aktualisiere(this.pausiert ? 0 : dt, this.werte);
    for (const w of this.wirbel) w.aktualisiere(this.pausiert ? 0 : dt, this.werte);
    for (const d of this.tore) d.aktualisiere(dt);
    for (const d of this.schalter) d.aktualisiere(dt);
    this.loesung.aktualisiere(dt);
    if (
      this.geloestSeit >= 0 &&
      this.spielzeit - this.geloestSeit >= LOESUNGSDAUER * 0.8
    ) {
      this.geloestSeit = -1;
      this.beiKammerGeloest();
    }
    this.angezeigt = mischen(this.vorher, this.perle.pos, anteil);
    if (this.dunkelzone) {
      this.dunkelzone.setzePerle(this.angezeigt);
      this.dunkelzone.aktualisiere(this.pausiert ? 0 : dt);
    }
    if (this.licht) this.verfolgeLicht();
    this.fuehreSteine(this.pausiert ? 0 : dt);
    this.verarbeiteKontakte(kontakte);

    this.darstellung.setze(
      this.angezeigt,
      bodenUnter(this.angezeigt, this.welt),
      PERLE_RADIUS,
    );
    if (!this.pausiert) this.darstellung.rolle(this.perle.vel, PERLE_RADIUS, dt);
    this.darstellung.aktualisiere(dt);
    this.markierung.aktualisiere(performance.now() / 1000, this.werte.ruhigeKamera);
    if (this.abschluss && !this.werte.ruhigeKamera) this.gier += ABSCHLUSS_DREHTEMPO * dt;
    this.fuehreKamera(dt);
    this.wendeQualitaetAn();
    this.stelleKlang();
    this.tiefsee.ruhig = this.werte.ruhigeKamera;
    this.tiefsee.aktualisiere(
      this.g.kamera.position,
      this.angezeigt,
      this.pausiert ? 0 : laenge(this.perle.vel),
      this.pausiert ? 0 : dt,
    );
    this.zeichne();
  }

  private zeichne(): void {
    if (!this.draufsicht) {
      this.g.renderer.render(this.g.szene, this.g.kamera);
      this.zuletztGezeichnetMit = this.g.kamera.type;
      return;
    }
    const { min, max } = this.kammer.raum;
    const groesse = this.g.renderer.getSize(new THREE.Vector2());
    const seitenverhaeltnis = groesse.x / Math.max(1, groesse.y);
    // Die ganze Grundfläche passt ins Bild, mit einer Einheit Rand.
    const halbB = (max.x - min.x) / 2 + 1;
    const halbT = (max.z - min.z) / 2 + 1;
    const halbH = Math.max(halbT, halbB / seitenverhaeltnis);
    const k = this.draufKamera;
    k.left = -halbH * seitenverhaeltnis;
    k.right = halbH * seitenverhaeltnis;
    k.top = halbH;
    k.bottom = -halbH;
    k.near = 0.1;
    k.far = max.y - min.y + 40;
    k.position.set((min.x + max.x) / 2, max.y + 20, (min.z + max.z) / 2);
    // Oben im Bild liegt die hintere Wand (−z), wie beim Blick vom Start.
    k.up.set(0, 0, -1);
    k.lookAt((min.x + max.x) / 2, min.y, (min.z + max.z) / 2);
    k.updateProjectionMatrix();
    const nebel = this.g.szene.fog;
    this.g.szene.fog = null;
    this.g.renderer.render(this.g.szene, k);
    this.g.szene.fog = nebel;
    this.zuletztGezeichnetMit = k.type;
  }

  private verarbeiteKontakte(kontakte: Kontakt[]): void {
    if (kontakte.length === 0) return;
    this.letzteKontakte = kontakte;
    const staerkster = kontakte.reduce((a, b) => (b.aufprall > a.aufprall ? b : a));
    if (staerkster.aufprall < SPUERBARER_AUFPRALL) return;
    this.aufprallZaehler++;
    const staerke = Math.min(1, staerkster.aufprall / 8);
    // Höchstens ein Signal je 0,15 s, außer der neue Aufprall ist deutlich
    // stärker. Dauerdruck gegen eine Wand erzeugt so kein Flackern.
    const s = this.letztesSignal;
    if (this.spielzeit - s.zeit < 0.15 && staerke < s.staerke * 1.5) return;
    this.letztesSignal = { zeit: this.spielzeit, staerke };
    this.klang.aufprall(staerke);
    if (!this.werte.ruhigeKamera) this.darstellung.puls(staerkster, staerke);
  }

  /** Zahl aller bisher ausgelösten Lichtpulse. */
  get anzahlPulse(): number {
    return this.darstellung.anzahlPulse;
  }

  /**
   * Welt für die Kamera: ohne die gläsernen Röhrenwände (F06-S04/AK2). Die
   * Kamera blickt durch das Glas auf die Perle, statt in der Röhre bis an
   * die Perle heranzurücken. Zwischengespeichert, solange die Welt gleich ist.
   */
  private kamerawelt(): Welt {
    if (this.kameraweltFuer !== this.welt) {
      const glas = new Set((this.kammer.roehren ?? []).flatMap((r) => r.waende));
      this.kameraweltFuer = this.welt;
      this.kameraweltWert =
        glas.size === 0
          ? this.welt
          : {
              ...this.welt,
              hindernisse: this.welt.hindernisse.filter((q) => !glas.has(q)),
            };
    }
    return this.kameraweltWert!;
  }
  private kameraweltFuer: Welt | null = null;
  private kameraweltWert: Welt | null = null;

  /**
   * Strahl der Kamera durch den Mauszeiger, in Bildschirmkoordinaten von −1
   * bis 1 (Werkstatt, F07-S02/AK4, F07-S04). Welche Fläche oder welches
   * Element er trifft, rechnet src/werkstatt/bauen.ts aus dem Kammertext,
   * nicht aus den Objekten der Darstellung (T229).
   */
  strahlUnter(x: number, y: number): { ursprung: V3; richtung: V3 } {
    this.zeigerstrahl.setFromCamera(new THREE.Vector2(x, y), this.g.kamera);
    const { origin: o, direction: d } = this.zeigerstrahl.ray;
    return { ursprung: v3(o.x, o.y, o.z), richtung: v3(d.x, d.y, d.z) };
  }

  private fuehreKamera(dt: number): void {
    const w = this.werte;
    const bau = this.bauKamera;
    if (bau) {
      const k = this.g.kamera;
      if (k.fov !== w.sichtfeld) {
        k.fov = w.sichtfeld;
        k.updateProjectionMatrix();
      }
      const n = (bau.neigung * Math.PI) / 180;
      k.position.set(bau.pos.x, bau.pos.y, bau.pos.z);
      k.up.set(0, 1, 0);
      k.lookAt(
        bau.pos.x - Math.sin(bau.gier) * Math.cos(n),
        bau.pos.y + Math.sin(n),
        bau.pos.z - Math.cos(bau.gier) * Math.cos(n),
      );
      return;
    }
    if (w.kameraFolgt && !this.pausiert)
      this.gier = folgeBewegung(this.gier, this.perle.vel, dt);
    const e = fuehreKamera(
      this.kamera,
      this.angezeigt,
      this.gier,
      {
        abstand: w.kameraAbstand,
        neigung: w.kameraNeigung + this.neigungVersatz,
        nachlauf: w.kameraNachlauf,
        ruhig: w.ruhigeKamera,
      },
      this.kamerawelt(),
      dt,
    );
    const k = this.g.kamera;
    // Sichtfeld einstellbar (F05-S03/AK2)
    if (k.fov !== w.sichtfeld) {
      k.fov = w.sichtfeld;
      k.updateProjectionMatrix();
    }
    k.position.set(e.position.x, e.position.y, e.position.z);
    k.up.set(0, 1, 0);
    k.lookAt(e.blickziel.x, e.blickziel.y, e.blickziel.z);
  }

  /** Setzt die Geschwindigkeit direkt (für Tests und Entwicklung). */
  stoesse(v: V3): void {
    this.perle.vel = v3(v.x, v.y, v.z);
  }
}
