// Schlichte Klänge, im Programm erzeugt (keine Tondateien):
//   - Aufprall: gedämpfter, tiefer Ton (F01-S06/AK4)
//   - Muschel öffnet sich: heller Glockenton, Tonhöhe je Zeichen (F02-S01/AK3)
//   - Fehlgriff: leiser, absteigender Ton
//   - Paar erwacht: Dreiklang mit Nachklang, Grundton des Zeichens
//   - Kammer gelöst: aufsteigender Klang aus vier Tönen
//   - Tor öffnet sich: Klick des Schalters, dann tiefer, gleitender Ton (F06-S02/AK1)
//   - Hintergrund: ruhige Klangfläche (F03-S03/AK1)
// Lautstärke einstellbar, Klang abschaltbar (F03-S03/AK3).

/** Pentatonische Tonleiter ab A3; Zeichen bekommen benachbarte, wohlklingende Töne. */
const TONLEITER = [220, 247.5, 278.4, 330, 371.25, 440, 495, 556.9, 660, 742.5, 880, 990];

export type Klangart =
  | "aufprall"
  | "muschel"
  | "fehlgriff"
  | "paar"
  | "geloest"
  | "tor"
  | "glocke"
  | "klirren"
  | "spiegel"
  | "stein";

/** Lautstärkeeinstellung (F03-S03/AK3). */
export interface Pegel {
  /** Gesamtlautstärke 0 bis 1. */
  gesamt: number;
  /** Lautstärke des Hintergrundklangs 0 bis 1. */
  musik: number;
  aus: boolean;
}

/** Wirksame Verstärkung von Effekten und Hintergrundklang. */
export function verstaerkung(p: Pegel): { effekte: number; musik: number } {
  if (p.aus) return { effekte: 0, musik: 0 };
  const g = Math.min(1, Math.max(0, p.gesamt));
  return { effekte: g, musik: g * Math.min(1, Math.max(0, p.musik)) };
}

export class Klang {
  private kontext: AudioContext | null = null;
  private letzterAufprall = -Infinity;
  /** Sammelpunkt aller Effektklänge, regelt die Gesamtlautstärke. */
  private effekte: GainNode | null = null;
  /** Lautstärke des Hintergrundklangs. */
  private flaeche: GainNode | null = null;
  private pegel: Pegel = { gesamt: 0.8, musik: 0.5, aus: false };
  /** Die letzten gespielten Klänge, für Tests und Fehlersuche. */
  readonly protokoll: Klangart[] = [];

  /** Muss aus einer Nutzeraktion heraus aufgerufen werden (Browserregel). */
  aktivieren(): void {
    if (!this.kontext) {
      try {
        this.kontext = new AudioContext();
      } catch {
        this.kontext = null;
      }
      if (this.kontext) this.baueAusgang(this.kontext);
    }
    void this.kontext?.resume();
  }

  /**
   * Holt die Freigabe des Klangs nach, wenn der Klang schon aktiviert, vom
   * Browser aber noch angehalten ist: etwa nach einem Start mit dem Gamepad,
   * wenn der Browser dessen Tastendruck nicht als Bedienung gelten lässt
   * (F01-S09, Hinweis Klang). Vor dem ersten Start bleibt alles still.
   */
  nachholen(): void {
    if (this.kontext?.state === "suspended") void this.kontext.resume();
  }

  /**
   * Baut zuerst die Lautstärkeregler, dann getrennt den Hintergrundklang.
   * Scheitert der Hintergrundklang, wirken Lautstärke und „Klang aus“ weiter
   * auf alles, was erklingt (Befund M3 der Prüfung Phase 3).
   */
  private baueAusgang(k: AudioContext): void {
    try {
      const v = verstaerkung(this.pegel);
      this.effekte = k.createGain();
      // Sofort die gespeicherte Lautstärke, nicht erst nach dem Nachführen
      // (sonst klingt der Hintergrund bei „Klang aus“ kurz an; Befund N1).
      this.effekte.gain.value = v.effekte;
      this.effekte.connect(k.destination);
      this.flaeche = k.createGain();
      this.flaeche.gain.value = v.musik;
      this.flaeche.connect(k.destination);
    } catch {
      this.effekte = this.flaeche = null;
      return;
    }
    try {
      this.starteHintergrund(k, this.flaeche);
    } catch {
      // Ohne Hintergrundklang; bereits gestartete Teile hängen am geregelten
      // Knoten und folgen weiter Lautstärke und Stummschaltung.
    }
  }

  /**
   * Ruhiger Hintergrundklang (F03-S03/AK1): zwei tiefe, leicht verstimmte
   * Töne und gefiltertes Rauschen wie fernes Wasser, dessen Klangfarbe sich
   * sehr langsam ändert. Alles im Programm erzeugt (AK4).
   */
  private starteHintergrund(k: AudioContext, ziel: GainNode): void {
    const grund = k.createGain();
    grund.gain.value = 0.06;
    grund.connect(ziel);
    for (const [f, verstimmt] of [
      [55, 0],
      [82.4, 3],
    ] as const) {
      const o = k.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      o.detune.value = verstimmt;
      o.connect(grund);
      o.start();
    }
    // Rauschen über einen Tiefpass, dessen Grenze langsam schwingt.
    const laenge = k.sampleRate * 2;
    const puffer = k.createBuffer(1, laenge, k.sampleRate);
    const daten = puffer.getChannelData(0);
    for (let i = 0; i < laenge; i++) daten[i] = Math.random() * 2 - 1;
    const rauschen = k.createBufferSource();
    rauschen.buffer = puffer;
    rauschen.loop = true;
    const filter = k.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 280;
    const welle = k.createOscillator();
    welle.frequency.value = 0.05;
    const tiefe = k.createGain();
    tiefe.gain.value = 120;
    welle.connect(tiefe).connect(filter.frequency);
    const leise = k.createGain();
    leise.gain.value = 0.05;
    rauschen.connect(filter).connect(leise).connect(ziel);
    rauschen.start();
    welle.start();
  }

  /** Stellt Gesamtlautstärke, Hintergrundklang und Stummschaltung ein. */
  setzePegel(p: Pegel): void {
    this.pegel = { ...p };
    const v = verstaerkung(p);
    const k = this.kontext;
    if (!k || !this.effekte || !this.flaeche) return;
    // Weich nachführen, damit beim Verstellen kein Knacken entsteht.
    this.effekte.gain.setTargetAtTime(v.effekte, k.currentTime, 0.05);
    this.flaeche.gain.setTargetAtTime(v.musik, k.currentTime, 0.3);
  }

  get aktuellerPegel(): Pegel {
    return { ...this.pegel };
  }

  private bereit(art: Klangart): AudioContext | null {
    this.protokoll.push(art);
    if (this.protokoll.length > 20) this.protokoll.shift();
    const k = this.kontext;
    return k && k.state === "running" ? k : null;
  }

  /** Ein Ton mit weichem Einsatz und Ausklang. */
  private ton(
    k: AudioContext,
    freq: number,
    start: number,
    dauer: number,
    lautstaerke: number,
    form: OscillatorType = "sine",
    zielFreq?: number,
  ): void {
    const o = k.createOscillator();
    o.type = form;
    o.frequency.setValueAtTime(freq, start);
    if (zielFreq) o.frequency.exponentialRampToValueAtTime(zielFreq, start + dauer * 0.6);
    const filter = k.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2400;
    const h = k.createGain();
    h.gain.setValueAtTime(0.0001, start);
    h.gain.exponentialRampToValueAtTime(lautstaerke, start + 0.008);
    h.gain.exponentialRampToValueAtTime(0.0001, start + dauer);
    o.connect(filter)
      .connect(h)
      .connect(this.effekte ?? k.destination);
    o.start(start);
    o.stop(start + dauer + 0.02);
  }

  /** Gedämpfter, tiefer Ton; `staerke` 0 bis 1. Höchstens alle 60 ms. */
  aufprall(staerke: number): void {
    const k = this.kontext;
    if (k && k.currentTime - this.letzterAufprall < 0.06) return;
    const bereit = this.bereit("aufprall");
    if (!bereit) return;
    this.letzterAufprall = bereit.currentTime;
    const s = Math.min(1, Math.max(0, staerke));
    this.ton(bereit, 150 + 110 * s, bereit.currentTime, 0.3, 0.05 + 0.25 * s, "sine", 70);
  }

  /** Heller Glockenton beim Öffnen; gleiche Zeichen klingen gleich. */
  muschel(zeichen: number): void {
    const k = this.bereit("muschel");
    if (!k) return;
    const f = TONLEITER[zeichen % TONLEITER.length]! * 2;
    const t = k.currentTime;
    this.ton(k, f, t, 0.9, 0.12);
    this.ton(k, f * 2.01, t, 0.5, 0.03); // Oberton für Glockencharakter
  }

  /** Leiser, absteigender Ton: die erste Muschel schließt sich. */
  fehlgriff(): void {
    const k = this.bereit("fehlgriff");
    if (!k) return;
    this.ton(k, 330, k.currentTime + 0.12, 0.45, 0.06, "triangle", 196);
  }

  /** Zwei Töne im Einklang mit Nachklang: ein Paar erwacht. */
  paar(zeichen: number): void {
    const k = this.bereit("paar");
    if (!k) return;
    const f = TONLEITER[zeichen % TONLEITER.length]! * 2;
    const t = k.currentTime + 0.1;
    this.ton(k, f, t, 1.6, 0.1);
    this.ton(k, f * 1.5, t + 0.12, 1.6, 0.08);
    this.ton(k, f * 2, t + 0.24, 1.4, 0.05);
  }

  /** Klick und tiefer, aufwärts gleitender Ton: ein Tor öffnet sich. */
  tor(): void {
    const k = this.bereit("tor");
    if (!k) return;
    const t = k.currentTime;
    this.ton(k, 1320, t, 0.07, 0.05, "triangle");
    this.ton(k, 98, t + 0.05, 1.1, 0.16, "triangle", 147);
    this.ton(k, 196, t + 0.1, 0.9, 0.05, "sine", 294);
  }

  /** Klarer, aufsteigender Glaston: eine Glocke hebt sich (F06-S07/AK2). */
  glockeHebt(): void {
    const k = this.bereit("glocke");
    if (!k) return;
    const t = k.currentTime;
    this.ton(k, 1046, t, 1.4, 0.06, "sine", 1568);
    this.ton(k, 1568 * 1.003, t + 0.06, 1.2, 0.035, "sine", 2093);
  }

  /** Weiches Klappen mit hellem Nachklang: eine Spiegelmuschel klappt um (F06-S09/AK2). */
  spiegel(): void {
    const k = this.bereit("spiegel");
    if (!k) return;
    const t = k.currentTime;
    this.ton(k, 220, t, 0.12, 0.08, "triangle", 160);
    this.ton(k, 1320, t + 0.04, 0.5, 0.03, "sine");
  }

  /** Warmer, kurzer Doppelton: ein Leuchtstein wird aufgenommen oder eingesetzt (F06-S10). */
  stein(): void {
    const k = this.bereit("stein");
    if (!k) return;
    const t = k.currentTime;
    this.ton(k, 523, t, 0.4, 0.06, "sine");
    this.ton(k, 784, t + 0.08, 0.5, 0.04, "sine");
  }

  /** Kurzes, unharmonisches Klirren: die Glocke springt (F06-S07/AK3). */
  klirren(): void {
    const k = this.bereit("klirren");
    if (!k) return;
    const t = k.currentTime;
    [1730, 2210, 1380, 2370, 1950].forEach((f, i) =>
      this.ton(k, f, t + i * 0.025, 0.18 + 0.05 * (i % 2), 0.05, "triangle"),
    );
  }

  /** Aufsteigender Klang: die Kammer ist gelöst. */
  geloest(): void {
    const k = this.bereit("geloest");
    if (!k) return;
    const t = k.currentTime + 0.4;
    [220, 330, 440, 660].forEach((f, i) =>
      this.ton(k, f, t + i * 0.28, 2.8 - i * 0.3, 0.09),
    );
  }
}
