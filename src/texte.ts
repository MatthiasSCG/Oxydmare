// Alle Spieltexte an einer Stelle (F03-S04/AK3). Eine weitere Sprache
// entsteht durch ein zweites Objekt vom Typ `Texte`; der Typ erzwingt, dass
// kein Text fehlt. Erste und derzeit einzige Sprache ist Deutsch.
// Entwicklerwerkzeuge (Einstellungsfeld, Bildratenanzeige) sind keine
// Spieltexte und bleiben in ihren Modulen.

import type { Aktion, PadAufgabe } from "./belegung";
import type { Gruppe, Schluessel } from "./einstellungen";

export interface Texte {
  tafel: {
    titelPause: string;
    titelGeloest: string;
    start: string;
    pause: string;
    geloest: string;

    zeigerAbgelehnt: string;
    /** Gamepad im Spiel getrennt (F01-S09/AK7). */
    gamepadGetrennt: string;
    /** Gamepad ohne Standardbelegung erkannt (F01-S09, Hinweis Gerät). */
    gamepadFremd: string;
    /** Hinweis auf der Starttafel, solange kein Gamepad erkannt ist (F01-S09/AK8, T259). */
    gamepadMoeglich: string;
    /** Starthinweis bei gespeichertem Fortschritt (F04-S02/AK2). */
    fortsetzen: (nr: number, gesamt: number, name: string) => string;
  };
  /** Spielende nach der letzten Kammer (F04-S05). */
  abschluss: {
    titel: string;
    text: (kammern: number, kapitel: number) => string;
    kammerWaehlen: string;
    vonVorn: string;
  };
  /**
   * Bausteine der Hilfe: Zeilen für Zeigegerät und feste Tasten, Wirkungen
   * für die Zeilen aus der eigenen Belegung (F01-S03/AK4, F01-S09/AK8,
   * F01-S10/AK7; zusammengesetzt in src/ui/hilfe.ts).
   */
  hilfe: {
    titel: string;
    zeigegeraet: [string, string][];
    bewegen: string;
    tauchen: string;
    drehen: string;
    heben: string;
    fest: [string, string][];
    stickLinks: string;
    stickRechts: string;
    blickGamepad: string;
    gamepadFest: [string, string][];
    dieseHilfe: string;
    steuerkreuz: [string, string];
  };
  /** Seiten zum Belegen von Tastatur und Gamepad (F01-S10). */
  belegung: {
    tastenBelegen: string;
    gamepadBelegen: string;
    standard: string;
    aktionen: Record<Aktion, string>;
    padAufgaben: Record<PadAufgabe, string>;
    /** Namen der Tasten 0 bis 15 der Standardbelegung des Browsers. */
    padNamen: string[];
    /** Leerer Platz. */
    leer: string;
    tasteDruecken: string;
    padDruecken: string;
    anleitungTasten: string;
    anleitungPad: string;
    sticksTauschen: string;
    sticksTauschenHilfe: string;
    getauscht: (taste: string, aktion: string) => string;
    /** Die Taste lag an anderer Stelle; der gewählte Platz war leer. */
    verschoben: (taste: string, aktion: string) => string;
    /** Name einer Taste, für die der Browser keinen meldet. */
    dieseTaste: string;
    /** Feste Namen der Tasten ohne druckbares Zeichen, nach Code (Befund N5, T263). */
    tastennamen: Record<string, string>;
    /** Namen toter Tasten (deutsche Tastatur), nach Code. */
    totetasten: Record<string, string>;
    ziffernblock: (ziffer: string) => string;
    gesperrt: (taste: string) => string;
    letzte: (aktion: string) => string;
    padGesperrt: (taste: string, aufgabe: string) => string;
    /** Taste außerhalb der Standardbelegung (Nummer ab 16). */
    padUnbekannt: string;
    /** Ein Tausch legte die andere Aufgabe auf eine Taste, die sie nicht haben darf. */
    padTauschGesperrt: (taste: string, andere: string, alt: string) => string;
    padPlatz: (aufgabe: string, taste: string) => string;
    keinGamepad: string;
    abgebrochen: string;
    standardGesetzt: string;
    platz: (aktion: string, nr: number, taste: string) => string;
  };
  anzeige: { paare: (geloest: number, gesamt: number) => string };
  gruppen: Record<Gruppe, string>;
  einstellungen: Record<Schluessel, { name: string; hilfe: string; einheit?: string }>;
  /** Zahlendarstellung der Sprache */
  format: { zahl: (v: number) => string; prozent: (v: number) => string };
  menue: {
    titel: string;
    weiter: string;
    neuBeginnen: string;
    einstellungen: string;
    kammerauswahl: string;
    /** Überschrift eines Kapitels in der Kammerauswahl (F04-S04). */
    kapitelKopf: (nr: number, name: string, geloest: number, gesamt: number) => string;
    /** Zustand einer Kammer in der Auswahl. */
    kammerGeloest: string;
    kammerAktuell: string;
    kammerVerschlossen: string;
    zuruecksetzen: string;
    zuruecksetzenBestaetigen: string;
    zurueck: string;
    standard: string;
    ja: string;
    nein: string;
    grafikStufen: [string, string, string];
    /** Eigene Kammern (F07-S01). */
    eigeneKammern: string;
  };
  /**
   * Meldungen der Kammerprüfung in Alltagssprache (F07-S03/AK1, T204). Die
   * Prüfungen des Kammerformats melden technisch („schalter[0] berührt
   * tore[0]“); `src/werkstatt/meldungen.ts` übersetzt sie mit diesen Namen
   * und Wendungen.
   */
  kammermeldung: {
    /** Name eines einzelnen Elements je Feld des Kammerformats. */
    element: Record<string, string>;
    /** Name der ganzen Liste je Feld, etwa in „Muscheln: Anzahl 3 ist ungerade“. */
    liste: Record<string, string>;
    /** Name eines Unterfelds, etwa „Richtung“ in „Richtung von Strömung Nr. 2“. */
    feld: Record<string, string>;
    /** Element mit Nummer, gezählt ab 1. */
    nummer: (name: string, nr: number) => string;
    /** Unterfeld eines Elements. */
    vonElement: (feld: string, element: string) => string;
    /** Technische Wendungen und ihre Fassung in Alltagssprache, in dieser Reihenfolge. */
    wendungen: [RegExp, string][];
    /** Anfang jeder Meldung. */
    fehler: (text: string) => string;
    /** Zusatz, wenn die Stelle im Raum aufleuchtet. */
    stelle: string;
    /** Abbruch der Lösbarkeitsprüfung, wenn der Startpunkt zugebaut ist. */
    startZugebaut: string;
    /** Eigene Kammer ohne Muscheln: nie lösbar (Befund H1, Prüfung Phase 13). */
    keineMuscheln: string;
    /** Unerreichbare Muscheln mit Namen. */
    unerreichbar: (namen: string[]) => string;
    /**
     * Tor mit Nummer ab 1 und der Tor-Nummer im Text ab 0, damit beide nicht
     * verwechselt werden (Befund M6, Prüfung Phase 13).
     */
    tor: (nr: number) => string;
    /** Unerwarteter Abbruch der Prüfung (Befund N2, Prüfung Phase 13). */
    unerwartet: string;
  };
  /** Werkstatt für eigene Kammern (F07). */
  werkstatt: {
    /** Werkstatt selbst (F07-S02). */
    titel: string;
    neueKammer: string;
    bearbeiten: string;
    probe: string;
    fertig: string;
    fertigBestaetigen: string;
    kurzhilfe: string;
    bedienung: string;
    koordinaten: (x: string, y: string, z: string) => string;
    keineFlaeche: string;
    gesichert: string;
    nichtGesichert: string;
    /** Offene Kammer in einem anderen Fenster geändert (Befund M3, Prüfung Phase 13). */
    fremdGeaendert: string;
    zurueckInWerkstatt: string;
    /** Probe bei ungültigem Text abgewiesen (Befund M2, T245). */
    probeUngueltig: string;
    /** Werkzeugleiste des Editors (F07-S04, T229). */
    werkzeuge: {
      titel: string;
      waehlen: string;
      muschel: string;
      block: string;
      /** Weitere Elemente der Leiste (T230). */
      glocke: string;
      stroemung: string;
      tor: string;
      schalter: string;
      wechselschalter: string;
      /** Elemente der späteren Kapitel (T231). */
      roehre: string;
      wirbel: string;
      licht: string;
      spiegel: string;
      auge: string;
      stein: string;
      sockel: string;
      dunkelzone: string;
      /** Schalter, Lichtauge oder Sockel mit einem Tor verbinden (T233). */
      verbinden: string;
      /** Raster an oder aus (T232). */
      raster: string;
      /** Gemeinsamer Verlauf (F07-S05, T236). */
      rueckgaengig: string;
      wiederholen: string;
      /** Bedienung mit der Maus, unter der Leiste. */
      bedienung: string;
    };
    /** Eigenschaftsfeld des gewählten Elements (F07-S04/AK4, T234). */
    eigenschaften: {
      titel: string;
      feld: Record<string, string>;
      /** Namen der Richtungen, Schlüssel wie „1,0,0“. */
      richtung: Record<string, string>;
      /** Richtung im Text, die die Auswahl nicht kennt (etwa schräg). */
      andere: string;
    };
    /** Kammer des Spiels als Vorlage (F07-S07, T237). */
    vorlage: {
      knopf: string;
      titel: string;
      leer: string;
      /** Zusatz am Namen der Abwandlung, mit führendem Leerzeichen. */
      zusatz: string;
    };
    /** Bestandteile des Kammerformats mit Beispiel (F07-S02/AK6). */
    format: [string, string, string][];
    /** Prüfung beim Bauen und Freigabe (F07-S03). */
    pruefung: {
      laeuft: string;
      wartet: string;
      loesbar: string;
      falle: string;
      zuVerwickelt: string;
      freigeben: string;
      freigegeben: string;
      mass: string;
      massLaeuft: string;
      /** Schwierigkeit ließ sich nicht berechnen (Befund N3, Prüfung Phase 13). */
      massFehler: string;
      massErgebnis: (wert: string, kapitel: number) => string;
    };
    /** Liste der eigenen Kammern im Menü (F07-S01). */
    liste: {
      leer: string;
      inArbeit: string;
      geloest: string;
      umbenennen: string;
      loeschen: string;
      loeschenBestaetigen: string;
      uebernehmen: string;
      abbrechen: string;
      neuerName: string;
      nameUngueltig: (grenze: number) => string;
      nichtSpielbar: string;
      andererTab: string;
      /** Datei sichern und laden (F07-S06). */
      sichern: string;
      dateiLaden: string;
      geladen: (name: string) => string;
      dateiAbgewiesen: (grund: string) => string;
      /** Datei ließ sich nicht lesen (Befund N5, Prüfung Phase 13). */
      dateiUnlesbar: string;
    };
    /** Text ist kein gültiges Kammerformat, etwa beim Tippen (F07-S03/AK7). */
    syntax: (zeile: number | null) => string;
    keinObjekt: string;
    /** Größengrenzen (F07-S03/AK6). */
    grenze: {
      text: (kb: number) => string;
      raumWaagrecht: (grenze: number) => string;
      raumHoehe: (grenze: number) => string;
      name: (grenze: number) => string;
      anzahl: (feld: string, grenze: number) => string;
      zahl: (feld: string, grenze: number) => string;
    };
    /** Speicher der eigenen Kammern (F07-S01/AK4). */
    speicher: {
      gesperrt: string;
      voll: string;
      konflikt: string;
      gesamtBeiseite: string;
      gesamtUnlesbar: string;
      einzelneBeiseite: (anzahl: number) => string;
    };
  };
}

export const DEUTSCH: Texte = {
  tafel: {
    titelPause: "Pause",
    titelGeloest: "Kammer gelöst",
    start: "Klicken oder Eingabetaste drücken, um abzutauchen",
    pause: "Klicken oder Eingabetaste drücken, um weiterzuspielen",
    geloest: "Sauerstoff strömt wieder. Klicken oder Eingabetaste: nächste Kammer",

    zeigerAbgelehnt:
      "Der Browser hat den Mauszeiger noch nicht übergeben. Bitte kurz warten und erneut klicken.",
    gamepadGetrennt:
      "Das Gamepad ist getrennt. Wieder verbinden und eine Taste drücken, oder mit Maus und Tastatur weiterspielen.",
    gamepadFremd:
      "Ein Gamepad ist angeschlossen, aber seine Belegung ist unbekannt. Gamepads in Xbox-Anordnung funktionieren; manche Geräte lassen sich in einen Xbox-Modus umschalten.",
    gamepadMoeglich:
      "Auch mit Gamepad spielbar (Xbox-Anordnung): anschließen und eine Taste drücken, dann erscheint hier seine Belegung.",
    fortsetzen: (nr, gesamt, name) =>
      `Weiter in Kammer ${nr} von ${gesamt}, ${name}. Klicken oder Eingabetaste drücken, um abzutauchen`,
  },
  abschluss: {
    titel: "Die Tiefe atmet",
    text: (kammern, kapitel) =>
      `Alle ${kammern} Kammern in ${kapitel} Kapiteln gelöst. In jeder Muschel strömt wieder Sauerstoff. Dein Fortschritt bleibt erhalten.`,
    kammerWaehlen: "Kammer wählen",
    vonVorn: "Von vorn beginnen",
  },
  hilfe: {
    titel: "Steuerung",
    zeigegeraet: [
      ["Trackball / Maus bewegen", "Perle anstoßen"],
      ["Linke / rechte Taste", "auftauchen / abtauchen"],
      ["Mausrad / Scrollring", "Blickrichtung drehen"],
    ],
    bewegen: "bewegen",
    tauchen: "auftauchen / abtauchen",
    drehen: "Blickrichtung drehen",
    heben: "Blick heben / senken",
    fest: [
      ["Eingabetaste, Klick", "starten, weiterspielen"],
      ["Esc", "Pause"],
      ["N", "Kammer von vorn beginnen"],
      ["H, F1", "diese Hilfe"],
    ],
    stickLinks: "Linker Stick",
    stickRechts: "Rechter Stick",
    blickGamepad: "Blick drehen, heben, senken",
    gamepadFest: [
      ["A", "starten, weiterspielen, wählen"],
      ["B", "im Menü zurück"],
      ["Menü-Taste (rechts)", "Pause, weiterspielen"],
    ],
    dieseHilfe: "diese Hilfe",
    steuerkreuz: ["Steuerkreuz", "im Menü wählen, Regler stellen"],
  },
  belegung: {
    tastenBelegen: "Tasten belegen",
    gamepadBelegen: "Gamepad belegen",
    standard: "Standardbelegung",
    aktionen: {
      vor: "vor",
      zurueck: "zurück",
      links: "links",
      rechts: "rechts",
      auf: "auftauchen",
      ab: "abtauchen",
      drehenLinks: "Blick nach links drehen",
      drehenRechts: "Blick nach rechts drehen",
      blickHeben: "Blick heben",
      blickSenken: "Blick senken",
    },
    padAufgaben: { auf: "auftauchen", ab: "abtauchen", hilfe: "Hilfe zeigen" },
    padNamen: [
      "A",
      "B",
      "X",
      "Y",
      "LB",
      "RB",
      "LT",
      "RT",
      "Ansicht-Taste (links)",
      "Menü-Taste (rechts)",
      "Linker Stick gedrückt",
      "Rechter Stick gedrückt",
      "Steuerkreuz ↑",
      "Steuerkreuz ↓",
      "Steuerkreuz ←",
      "Steuerkreuz →",
    ],
    leer: "–",
    tasteDruecken: "Taste drücken …",
    padDruecken: "Taste am Gamepad drücken …",
    anleitungTasten:
      "Platz wählen, dann die neue Taste drücken. Escape bricht ab, Entf leert den Platz.",
    anleitungPad:
      "Platz wählen, dann die Taste am Gamepad drücken. Die Menü-Taste bricht ab. Menü-Taste, A, B und Steuerkreuz bleiben für die Menüs fest.",
    sticksTauschen: "Sticks tauschen",
    sticksTauschenHilfe: "Rechter Stick bewegt die Perle, linker Stick lenkt den Blick",
    getauscht: (taste, aktion) =>
      `${taste} war bei „${aktion}“ belegt. Die beiden Plätze haben ihre Tasten getauscht.`,
    verschoben: (taste, aktion) =>
      `${taste} war bei „${aktion}“ belegt und liegt jetzt hier; dort ist der Platz frei.`,
    dieseTaste: "Diese Taste",
    tastennamen: {
      Space: "Leertaste",
      Shift: "Umschalt",
      ArrowUp: "Pfeil ↑",
      ArrowDown: "Pfeil ↓",
      ArrowLeft: "Pfeil ←",
      ArrowRight: "Pfeil →",
      PageUp: "Bild ↑",
      PageDown: "Bild ↓",
      Home: "Pos1",
      End: "Ende",
      Insert: "Einfg",
      NumpadAdd: "Ziffernblock +",
      NumpadSubtract: "Ziffernblock −",
      NumpadMultiply: "Ziffernblock ×",
      NumpadDivide: "Ziffernblock ÷",
      NumpadDecimal: "Ziffernblock ,",
    },
    totetasten: { Backquote: "^", Equal: "´" },
    ziffernblock: (z) => `Ziffernblock ${z}`,
    gesperrt: (taste) => `${taste} hat eine feste Aufgabe und lässt sich nicht belegen.`,
    letzte: (aktion) => `„${aktion}“ braucht mindestens eine Taste.`,
    padGesperrt: (taste, aufgabe) =>
      `${taste} bedient die Menüs und lässt sich nicht für „${aufgabe}“ belegen.`,
    padUnbekannt:
      "Diese Taste gehört nicht zur Xbox-Anordnung und lässt sich nicht belegen.",
    padTauschGesperrt: (taste, andere, alt) =>
      `${taste} gehört zu „${andere}“. Ein Tausch legte „${andere}“ auf ${alt}, und ${alt} bedient die Menüs.`,
    padPlatz: (aufgabe, taste) => `${aufgabe}: ${taste}`,
    keinGamepad:
      "Kein Gamepad erkannt. Gamepad anschließen und eine Taste daran drücken.",
    abgebrochen: "Abgebrochen, die Belegung ist unverändert.",
    standardGesetzt: "Standardbelegung wiederhergestellt.",
    platz: (aktion, nr, taste) => `${aktion}, Taste ${nr}: ${taste}`,
  },
  anzeige: { paare: (g, n) => `${g} / ${n} Paare` },
  gruppen: {
    Steuerung: "Steuerung",
    Bewegung: "Bewegung",
    Kamera: "Kamera",
    Komfort: "Komfort",
    Klang: "Klang",
  },
  einstellungen: {
    empfindlichkeit: {
      name: "Empfindlichkeit Zeigegerät",
      hilfe: "Schwung je Bildpunkt Zeigerbewegung",
    },
    achseUmkehren: {
      name: "Vor/zurück umkehren",
      hilfe: "Kugel nach vorn rollen bewegt die Perle zurück",
    },
    gamepadTotzone: {
      name: "Totzone Gamepad",
      hilfe: "Auslenkung der Sticks, unter der nichts geschieht (0 bis 0,5)",
    },
    gamepadKennlinie: {
      name: "Kennlinie Gamepad",
      hilfe:
        "1 gleichmäßig, höher feiner um die Mitte; voll ausgelenkt immer voller Schub",
    },
    beschleunigung: {
      name: "Beschleunigung Tastatur",
      hilfe:
        "Schub beim Halten einer Bewegungstaste, ebenso bei voll ausgelenktem Stick des Gamepads",
      einheit: "E/s²",
    },
    steigBeschleunigung: {
      name: "Beschleunigung Auf/Ab",
      hilfe: "Schub beim Auf- und Abtauchen",
      einheit: "E/s²",
    },
    widerstand: {
      name: "Wasserwiderstand",
      hilfe: "Wie schnell die Perle ohne Eingabe zur Ruhe kommt",
      einheit: "1/s",
    },
    hoechstgeschwindigkeit: {
      name: "Höchstgeschwindigkeit",
      hilfe: "Obergrenze der Geschwindigkeit",
      einheit: "E/s",
    },
    abprall: { name: "Abprall", hilfe: "0 = kein Abprall, 1 = voller Abprall" },
    wandreibung: {
      name: "Wandreibung",
      hilfe: "Bremsung entlang der Wand im Verhältnis zur Wucht des Aufpralls",
    },
    kameraAbstand: {
      name: "Kamera-Abstand",
      hilfe: "Abstand der Kamera zur Perle",
      einheit: "E",
    },
    kameraNeigung: {
      name: "Kamera-Neigung",
      hilfe: "Blick von oben auf die Perle",
      einheit: "°",
    },
    kameraNachlauf: {
      name: "Kamera-Nachführung",
      hilfe: "Wie straff die Kamera der Perle folgt",
      einheit: "1/s",
    },
    kameraDrehtempo: {
      name: "Drehtempo Tastatur",
      hilfe: "Drehen, Heben und Senken des Blicks mit Tasten oder rechtem Stick",
      einheit: "°/s",
    },
    kameraRadSchritt: {
      name: "Drehschritt Mausrad",
      hilfe: "Drehung je Rastung von Mausrad oder Scrollring",
      einheit: "°",
    },
    kameraFolgt: {
      name: "Kamera folgt Bewegung",
      hilfe: "Blickrichtung dreht sich langsam in Bewegungsrichtung",
    },
    sichtfeld: {
      name: "Sichtfeld",
      hilfe: "Senkrechter Öffnungswinkel der Kamera",
      einheit: "°",
    },
    ruhigeKamera: {
      name: "Ruhige Kamera",
      hilfe: "Deutlich weniger Kamerabewegung und keine Effekte",
    },
    grafik: {
      name: "Grafikqualität",
      hilfe: "1 niedrig, 2 mittel, 3 hoch; niedriger für schwächere Rechner",
    },
    lautstaerke: { name: "Lautstärke", hilfe: "Gesamtlautstärke aller Klänge" },
    musik: { name: "Hintergrundklang", hilfe: "Lautstärke der ruhigen Klangfläche" },
    klangAus: { name: "Klang aus", hilfe: "Schaltet alle Klänge ab" },
    vibration: {
      name: "Vibration Gamepad",
      hilfe:
        "Leichtes Rütteln, wenn sich eine Muschel öffnet, ein Paar findet und die Kammer gelöst ist",
    },
    gamepadBlickUmkehren: {
      name: "Blick umkehren Gamepad",
      hilfe: "Rechter Stick nach vorn senkt den Blick, statt ihn zu heben",
    },
  },
  format: {
    zahl: (v) => String(v).replace(".", ","),
    prozent: (v) => `${Math.round(v * 100)} %`,
  },
  menue: {
    titel: "Pause",
    weiter: "Weiterspielen",
    neuBeginnen: "Kammer neu beginnen",
    einstellungen: "Einstellungen",
    kammerauswahl: "Kammerauswahl",
    kapitelKopf: (nr, name, geloest, gesamt) =>
      `Kapitel ${nr}: ${name}, ${geloest} von ${gesamt} gelöst`,
    kammerGeloest: "gelöst",
    kammerAktuell: "hier",
    kammerVerschlossen: "verschlossen",
    zuruecksetzen: "Fortschritt zurücksetzen",
    zuruecksetzenBestaetigen: "Wirklich zurücksetzen? Noch einmal wählen",
    zurueck: "Zurück",
    standard: "Standardwerte",
    ja: "ja",
    nein: "nein",
    grafikStufen: ["niedrig", "mittel", "hoch"],
    eigeneKammern: "Eigene Kammern",
  },
  kammermeldung: {
    element: {
      hindernisse: "Hindernis",
      muscheln: "Muschel",
      schalter: "Schalter",
      tore: "Tor",
      stroemungen: "Strömung",
      roehren: "Strömungsröhre",
      wirbel: "Wirbel",
      licht: "Leuchtqualle",
      spiegel: "Spiegelmuschel",
      augen: "Lichtauge",
      steine: "Leuchtstein",
      sockel: "Sockel",
      start: "Startpunkt",
      raum: "Raum",
      dunkelzone: "Dunkelzone",
      name: "Name",
    },
    liste: {
      hindernisse: "Hindernisse",
      muscheln: "Muscheln",
      schalter: "Schalter",
      tore: "Tore",
      stroemungen: "Strömungen",
      roehren: "Strömungsröhren",
      wirbel: "Wirbel",
      licht: "Leuchtquallen",
      spiegel: "Spiegelmuscheln",
      augen: "Lichtaugen",
      steine: "Leuchtsteine",
      sockel: "Sockel",
    },
    feld: {
      richtung: "Richtung",
      staerke: "Stärke",
      weite: "Weite",
      radius: "Radius",
      laenge: "Länge",
      achse: "Achse",
      tor: "Tor-Nummer",
      wechselt: "„wechselt“",
      glocke: "„glocke“",
      offen: "„offen“",
      mitte: "Mitte",
      quelle: "Quelle",
      bereich: "Bereich",
      normale: "Ausrichtung",
      von: "„von“",
      nach: "„nach“",
      auf: "„auf“",
      unter: "„unter“",
      wand: "„wand“",
      pos: "Ort",
    },
    nummer: (name, nr) => `${name} Nr. ${nr}`,
    tor: (nr) => `Tor Nr. ${nr} (im Text Tor-Nummer ${nr - 1})`,
    unerwartet:
      "Die Prüfung ist unerwartet abgebrochen, vermutlich weil die Kammer zu groß oder zu verwickelt ist. Bitte vereinfachen.",
    vonElement: (feld, element) => `${feld} von ${element}`,
    wendungen: [
      [/muss (\d+) Zahlen enthalten/, "braucht genau $1 Zahlen in eckigen Klammern"],
      [/muss ein Objekt sein/, "muss in geschweiften Klammern { … } stehen"],
      [/darf nicht null sein/, "darf nicht aus lauter Nullen bestehen"],
      [/muss true oder false sein/, "muss true (ja) oder false (nein) sein"],
      // Kammer ohne Tor: Die Grenze wäre „0 bis -1“ (Befund M5).
      [
        /muss ein Torindex von 0 bis -1 sein/,
        "verweist auf ein Tor, aber die Kammer hat noch keins; zuerst unter „tore“ ein Tor anlegen",
      ],
      [
        /muss eine Liste verschiedener Torindizes von 0 bis -1 sein/,
        "verweist auf Tore, aber die Kammer hat noch keins; zuerst unter „tore“ ein Tor anlegen",
      ],
      [
        /muss ein Torindex von 0 bis (\d+) sein/,
        "muss die Nummer eines vorhandenen Tors sein, 0 für das erste bis $1 für das letzte",
      ],
      [
        /muss eine Liste verschiedener Torindizes von 0 bis (\d+) sein/,
        "muss eine Liste verschiedener Tor-Nummern sein, 0 für das erste bis $1 für das letzte",
      ],
      [
        /jede Mindestkoordinate muss kleiner als die Höchstkoordinate sein/,
        "die ersten drei Zahlen (eine Ecke) müssen jeweils kleiner sein als die letzten drei (die gegenüberliegende Ecke)",
      ],
      [
        /\(Auslöseabstand ([\d.,]+) zuzüglich Körper\)/,
        "(nötig sind $1 Einheiten Abstand)",
      ],
      [/\(mindestens ([\d.,]+)\)/, "(nötig sind mindestens $1 Einheiten)"],
      [/\(achsparallel\)/, "(also parallel zu einer Achse)"],
      [
        /muss achsparallel sein, etwa \[0, 1, 0\]/,
        "muss parallel zu einer Achse liegen, etwa [0, 1, 0]",
      ],
      [
        /muss waagrecht und von Länge 1 sein/,
        "muss waagrecht zeigen und die Länge 1 haben, etwa [1, 0, 0]",
      ],
      [
        /^Inhalt muss in geschweiften Klammern \{ … \} stehen$/,
        "Der ganze Text muss in geschweiften Klammern { … } stehen",
      ],
      [/^Name fehlt$/, 'Der Name fehlt, etwa "name": "Meine Kammer"'],
      [
        /^Muscheln fehlt$/,
        'Die Muscheln fehlen, etwa "muscheln": [{ "auf": [0, 0, 0] }, { "auf": [2, 0, 0] }]',
      ],
      [
        /Anzahl (\d+) ist ungerade, Muscheln bilden Paare/,
        "es sind $1, aber Muscheln gehören immer paarweise zusammen",
      ],
      [
        /(\d+) Paare, höchstens (\d+) \(Zahl der Zeichen\)/,
        "$1 Paare, höchstens $2 sind möglich, weil es so viele Zeichen gibt",
      ],
      [
        / in Reichweite nur ([\d.,]+) dick \(mindestens ([\d.,]+), sonst greift die Perle durch die Wand\)/,
        " ist neben der Perle nur $1 dick; nötig sind $2, sonst greift die Perle durch die Wand",
      ],
      [
        /Träger nur ([\d.,]+) dick, mindestens ([\d.,]+) \(sonst von der Rückseite berührbar\)/,
        "die Fläche darunter ist nur $1 dick, nötig sind $2, sonst ließe sie sich von hinten berühren",
      ],
      [
        /: genau eines von „tor“ oder „richtung“/,
        " braucht entweder „tor“ oder „richtung“, nicht beides und nicht keins",
      ],
      [
        / braucht „auf“, „unter“ oder „wand“/,
        " braucht eine Ortsangabe: „auf“, „unter“ oder „wand“",
      ],
      [
        /(\S.*) muss eine positive Zahl bis ([\d.,]+) sein \(sonst nicht mit jedem Eingabegerät zu durchqueren\)/,
        "$1 muss größer als 0 und höchstens $2 sein, sonst kommt die Perle nicht mit jedem Eingabegerät hindurch",
      ],
      [/(\S.*) muss eine Zahl ab ([\d.,]+) sein/, "$1 muss mindestens $2 sein"],
      [/(\S.*) muss eine positive Zahl sein/, "$1 muss größer als 0 sein"],
      [
        /^Startpunkt liegt zu nah an der Wand \(nötig sind mindestens 0,5 Einheiten\)$/,
        "Der Startpunkt liegt zu nah an der Wand; nötig sind mindestens 0,5 Einheiten Abstand",
      ],
      [
        /^Startpunkt liegt in Reichweite von (.+)$/,
        "Der Startpunkt liegt zu nah an $1; die Perle würde gleich beim Start daran stoßen",
      ],
      [/^Startpunkt liegt in (.+)$/, "Der Startpunkt liegt in $1"],
      [/^Startpunkt liegt nicht im Raum$/, "Der Startpunkt liegt nicht im Raum"],
      [
        /höchstens (\d+) Tore je Kammer/,
        "höchstens $1 Tore sind in einer Kammer möglich",
      ],
      [
        /höchstens (\d+) Steine und (\d+) Sockel je Kammer/,
        "höchstens $1 Leuchtsteine und $2 Sockel sind in einer Kammer möglich",
      ],
      [
        /Sockel brauchen mindestens einen stein/,
        "Sockel brauchen mindestens einen Leuchtstein",
      ],
      [
        /(\S+) hat keinen Schalter und kein Lichtauge oder Sockel/,
        "$1 lässt sich nicht öffnen: Es fehlt ein Schalter, Lichtauge oder Sockel dafür",
      ],
      [
        /brauchen mindestens ein Leuchtquallen \(oder einen Lichtsockel\)/,
        "brauchen mindestens eine Leuchtqualle oder einen Sockel, der Licht aussendet",
      ],
      [
        /: Wechselschalter und Röhren nicht in einer Kammer/,
        ": Wechselschalter und Strömungsröhren gehen nicht in derselben Kammer",
      ],
      [
        /: Wechselschalter nicht mit unüberwindbarer (.+)$/,
        ": Wechselschalter gehen nicht zusammen mit einer Strömung, gegen die die Perle nicht ankommt ($1)",
      ],
      [
        /: Spiegelmuscheln oder Lichtaugen nicht mit Röhren oder unüberwindbaren Strömungen/,
        ": Spiegelmuscheln und Lichtaugen gehen nicht zusammen mit Strömungsröhren oder Strömungen, gegen die die Perle nicht ankommt",
      ],
      [
        /: Leuchtsteine nicht mit Röhren oder unüberwindbaren Strömungen/,
        ": Leuchtsteine gehen nicht zusammen mit Strömungsröhren oder Strömungen, gegen die die Perle nicht ankommt",
      ],
      [
        /: Lichtauge und Wechselschalter nicht am selben Tor/,
        ": Ein Lichtauge und ein Wechselschalter dürfen nicht dasselbe Tor steuern",
      ],
      [/: Wechselschalter zu nah an/, ": Der Wechselschalter steht zu nah an"],
      [
        /: entweder „tor“ oder „wechselt“, nicht beides/,
        ": entweder „tor“ oder „wechselt“, nicht beides",
      ],
      [/: „glocke“ gibt es nur bei Muscheln/, ": „glocke“ gibt es nur bei Muscheln"],
      [
        /: eine Glocke steht nur über einer Muschel „auf“ einer Fläche/,
        ": Eine Glocke steht nur über einer Muschel, die „auf“ einer Fläche liegt",
      ],
      [
        / wird von (.+) überlagert/,
        " wird von $1 überlagert; beide dürfen sich nicht überschneiden",
      ],
      [
        /: vor der Öffnung „(\S+)“ steht ein Hindernis oder Tor/,
        ": Vor ihrer Öffnung „$1“ steht ein Hindernis oder Tor",
      ],
      [
        / ragt aus dem Raum oder lässt vor einer Öffnung keine Einheit frei/,
        " ragt aus dem Raum oder lässt vor einer Öffnung keine Einheit Platz",
      ],
      [/ steht in (.+) oder einer Röhre/, " steht in $1 oder in einer Strömungsröhre"],
      [/(?<!steht|liegt) zu nah an /, " steht zu nah an "],
      [
        /: „von“ und „nach“ müssen sich in genau einer Koordinate unterscheiden/,
        ": „von“ und „nach“ dürfen sich nur in einer der drei Zahlen unterscheiden",
      ],
      [
        /^Dunkelzone: höchstens eine je Kammer, ein Quader$/,
        "Dunkelzone: höchstens eine je Kammer, angegeben mit sechs Zahlen",
      ],
      [/^Dunkelzone muss im Raum liegen$/, "Die Dunkelzone muss im Raum liegen"],
      [
        /^Dunkelzone: jede Kante höchstens (\d+) Einheiten$/,
        "Die Dunkelzone ist zu groß: jede Kante höchstens $1 Einheiten",
      ],
      [
        /^Dunkelzone: der Start liegt darin oder zu nah daran$/,
        "Der Startpunkt liegt in der Dunkelzone oder zu nah daran",
      ],
      [/^Dunkelzone erst ab Kapitel (\d+)$/, "Dunkelzonen gibt es erst ab Kapitel $1"],
      // Zuletzt: Steht vor einem ganzen Satz nur der Name der Liste, entfällt
      // er („Leuchtsteine: Leuchtsteine gehen nicht …“).
      [/^[A-ZÄÖÜ][a-zäöüß]+(?:, [A-ZÄÖÜ][a-zäöüß]+)?: (?=[A-ZÄÖÜ])/, ""],
    ],
    fehler: (text) => `Fehler: ${text}.`,
    stelle: "Die Stelle leuchtet im Raum auf.",
    keineMuscheln:
      "Fehler: Die Kammer hat keine Muscheln und ließe sich deshalb nie lösen. Bitte mindestens ein Paar eintragen.",
    startZugebaut:
      "Der Startpunkt ist zugebaut: Die Perle hat dort keinen Platz. Bitte den Startpunkt oder das Hindernis oder Tor daneben verschieben.",
    unerreichbar: (namen) =>
      namen.length === 1
        ? `Nicht lösbar: ${namen[0]} ist nicht erreichbar.`
        : `Nicht lösbar: ${namen.slice(0, -1).join(", ")} und ${namen[namen.length - 1]} sind nicht erreichbar.`,
  },
  werkstatt: {
    titel: "Werkstatt",
    neueKammer: "Neue Kammer",
    bearbeiten: "Bearbeiten",
    probe: "Probe (P)",
    fertig: "Fertig",
    fertigBestaetigen: "Nicht gesichert. Trotzdem verlassen?",
    kurzhilfe: "Kurzhilfe",
    bedienung:
      "Rechte Maustaste halten und ziehen: umsehen. W A S D, R und F: fliegen. P: Probe. Esc: Auswahl aufheben, sonst verlassen.",
    // Mit Achsennamen und Mittelpunkt statt Kommas: Das Dezimalkomma machte
    // „-2,7, 0, 1,1“ mehrdeutig (T242).
    koordinaten: (x, y, z) => `Unter dem Zeiger: x ${x} · y ${y} · z ${z}`,
    keineFlaeche: "Unter dem Zeiger: keine Fläche",
    gesichert: "Gesichert.",
    nichtGesichert: "Noch nicht gesichert.",
    fremdGeaendert:
      "Diese Kammer wurde in einem anderen Fenster geändert. Hier wird nichts mehr gesichert, damit nichts überschrieben wird. „Fertig“ verlässt die Werkstatt ohne zu sichern; danach die Kammer neu öffnen.",
    zurueckInWerkstatt: "Zurück in die Werkstatt",
    probeUngueltig:
      "Die Probe startet erst, wenn die Kammer fehlerfrei ist. Die Meldung oben nennt, was zu ändern ist.",
    werkzeuge: {
      titel: "Werkzeuge",
      waehlen: "Wählen (1)",
      muschel: "Muschel (2)",
      block: "Block (3)",
      glocke: "Glocke (4)",
      stroemung: "Strömung (5)",
      tor: "Tor (6)",
      schalter: "Schalter (7)",
      wechselschalter: "Wechselschalter (8)",
      roehre: "Röhre (9)",
      wirbel: "Wirbel",
      licht: "Leuchtqualle",
      spiegel: "Spiegelmuschel",
      auge: "Lichtauge",
      stein: "Leuchtstein",
      sockel: "Sockel",
      dunkelzone: "Dunkelzone",
      verbinden: "Verbinden (V)",
      raster: "Raster (G)",
      rueckgaengig: "Rückgängig",
      wiederholen: "Wiederholen",
      bedienung:
        "Linke Maustaste: setzen, wählen, ziehen; mit Umschalt Block, Tor, Strömung oder Dunkelzone an der Ecke formen. Pfeile, Bild auf und ab: verschieben, mit Umschalt formen. Entf: löschen. V, dann Tor anklicken: verbinden. G: Raster. Strg + Z, Strg + Y: rückgängig, wiederholen.",
    },
    eigenschaften: {
      titel: "Eigenschaften",
      feld: {
        richtung: "Richtung",
        staerke: "Stärke",
        weite: "Weite",
        achse: "Achse",
        radius: "Radius",
        laenge: "Länge",
        normale: "Spiegelseite",
        offen: "aufgeklappt",
        glocke: "Glocke",
        strahl: "sendet Licht",
      },
      richtung: {
        "1,0,0": "+x",
        "-1,0,0": "-x",
        "0,1,0": "+y (hoch)",
        "0,-1,0": "-y (runter)",
        "0,0,1": "+z",
        "0,0,-1": "-z",
        "1,0,1": "+x +z",
        "1,0,-1": "+x -z",
        "-1,0,1": "-x +z",
        "-1,0,-1": "-x -z",
      },
      andere: "andere (im Text)",
    },
    vorlage: {
      knopf: "Vorlage aus dem Spiel",
      titel: "Wähle eine gelöste Kammer als Vorlage. Sie selbst bleibt unverändert.",
      leer: "Noch keine Kammer des Spiels gelöst. Gelöste Kammern stehen hier als Vorlage bereit.",
      zusatz: " (Abwandlung)",
    },
    format: [
      ["name", "Name der Kammer", '"name": "Meine Grotte"'],
      [
        "raum",
        "Innenraum als Quader: x, y, z unten links vorn, x, y, z oben rechts hinten",
        '"raum": [-8, 0, -8, 8, 6, 8]',
      ],
      ["start", "Startpunkt der Perle", '"start": [0, 2, 6]'],
      ["hindernisse", "Liste von Quadern", '"hindernisse": [[-2, 0, -1, 2, 3, 1]]'],
      [
        "muscheln",
        "Paare von Muscheln auf, unter oder an Flächen; eine Glocke nur „auf“",
        '"muscheln": [{ "auf": [-4, 0, -4] }, { "unter": [4, 6, -4] }, { "wand": [8, 2, 0], "richtung": [-1, 0, 0] }, { "auf": [0, 0, 4], "glocke": true }]',
      ],
      [
        "stroemungen",
        "Wasser, das die Perle treibt",
        '"stroemungen": [{ "bereich": [-2, 0, -6, 2, 4, -2], "richtung": [1, 0, 0], "staerke": 3 }]',
      ],
      [
        "tore, schalter",
        "Ein Schalter öffnet sein Tor; ein Wechselschalter schaltet Tore um. „tor“ zählt ab 0: 0 ist das erste Tor der Liste",
        '"tore": [{ "bereich": [-1, 0, -2, 1, 3, -1.5] }], "schalter": [{ "auf": [4, 0, 4], "tor": 0 }]',
      ],
      [
        "roehren",
        "Strömungsröhre als Einbahnweg",
        '"roehren": [{ "von": [-6, 1.5, 0], "nach": [6, 1.5, 0] }]',
      ],
      [
        "wirbel",
        "Wasser, das um eine Achse kreist",
        '"wirbel": [{ "mitte": [0, 3, 0], "achse": [0, 1, 0], "radius": 3, "staerke": 4 }]',
      ],
      [
        "licht, spiegel, augen",
        "Leuchtqualle, Spiegelmuschel, Lichtauge mit Tor",
        '"licht": [{ "quelle": [-7, 2, 0], "richtung": [1, 0, 0] }], "augen": [{ "mitte": [7, 2, 0], "tor": 0 }]',
      ],
      [
        "steine, sockel",
        "Leuchtstein und Sockel mit Tor oder Strahlrichtung",
        '"steine": [[4, 1.5, 4]], "sockel": [{ "mitte": [-4, 0.4, 4], "tor": 0 }]',
      ],
      [
        "dunkelzone",
        "Trübes Wasser, jede Kante höchstens 10",
        '"dunkelzone": [-6, 0, -6, -2, 4, -2]',
      ],
    ],
    pruefung: {
      laeuft: "Prüfe die Kammer …",
      wartet: "Geprüft wird, sobald der Text gültig ist.",
      loesbar: "Lösbar und ohne Falle. Die Kammer kann freigegeben werden.",
      falle:
        "Lösbar, aber mit einer möglichen Falle: Auf manchen Wegen lässt sich die Kammer nicht mehr beenden. So kann sie nicht freigegeben werden.",
      zuVerwickelt:
        "Die Kammer ist für die Prüfung zu verwickelt: zu viele Schalter, Spiegel oder Steine zusammen. Bitte vereinfachen.",
      freigeben: "Freigeben",
      freigegeben:
        "Freigegeben. Die Kammer steht unter „Eigene Kammern“ zum Spielen bereit.",
      mass: "Schwierigkeit",
      massLaeuft: "Berechne die Schwierigkeit …",
      massFehler:
        "Die Schwierigkeit ließ sich nicht berechnen; die Kammer ist dafür zu verwickelt. Spielbar bleibt sie trotzdem.",
      massErgebnis: (wert, k) => `Schwierigkeit ${wert}, etwa wie Kapitel ${k}.`,
    },
    liste: {
      leer: "Noch keine eigenen Kammern.",
      inArbeit: "in Arbeit",
      geloest: "gelöst",
      umbenennen: "Umbenennen",
      loeschen: "Löschen",
      loeschenBestaetigen: "Wirklich löschen?",
      uebernehmen: "Übernehmen",
      abbrechen: "Abbrechen",
      neuerName: "Neuer Name",
      nameUngueltig: (g) => `Der Name braucht 1 bis ${g} Zeichen.`,
      nichtSpielbar:
        "Diese Kammer lässt sich nicht spielen; sie wird in der Werkstatt geprüft.",
      andererTab:
        "Die eigenen Kammern wurden in einem anderen Fenster geändert; die Liste ist neu geladen.",
      sichern: "Als Datei",
      dateiLaden: "Datei laden",
      geladen: (name) =>
        `„${name}“ ist geladen. Prüfe sie in der Werkstatt, dann ist sie spielbar.`,
      dateiAbgewiesen: (grund) => `Die Datei wurde nicht geladen. ${grund}`,
      dateiUnlesbar: "Die Datei wurde nicht geladen: Sie ließ sich nicht lesen.",
    },
    syntax: (zeile) =>
      zeile === null
        ? "Der Text ist noch unvollständig. Der Raum zeigt den letzten gültigen Stand."
        : `Der Text ist in Zeile ${zeile} unvollständig oder fehlerhaft. Der Raum zeigt den letzten gültigen Stand.`,
    keinObjekt: "Eine Kammer beginnt mit { und endet mit }.",
    grenze: {
      text: (kb) => `Die Kammer ist zu groß: höchstens ${kb} KB Text.`,
      raumWaagrecht: (g) =>
        `Der Raum ist zu breit oder zu tief: höchstens ${g} Einheiten je Kante.`,
      raumHoehe: (g) => `Der Raum ist zu hoch: höchstens ${g} Einheiten.`,
      name: (g) => `Der Name ist zu lang: höchstens ${g} Zeichen.`,
      anzahl: (feld, g) => `Zu viele Einträge unter „${feld}“: höchstens ${g}.`,
      zahl: (feld, g) => `Unter „${feld}“ steht eine zu große Zahl: höchstens ${g}.`,
    },
    speicher: {
      gesperrt:
        "Der Browser erlaubt kein Speichern. Eigene Kammern gehen beim Schließen verloren; sichere sie als Datei.",
      voll: "Der Speicher des Browsers ist voll. Die letzte Änderung ist nicht gesichert; sichere die Kammer als Datei.",
      konflikt:
        "Die eigenen Kammern wurden in einem anderen Fenster geändert. Bitte die Werkstatt neu öffnen; nichts wurde überschrieben.",
      gesamtBeiseite:
        "Die gespeicherten eigenen Kammern waren beschädigt. Sie sind unverändert beiseitegelegt; die Liste beginnt leer.",
      gesamtUnlesbar:
        "Die gespeicherten eigenen Kammern sind beschädigt und ließen sich nicht beiseitelegen. Zum Schutz wird nichts gespeichert.",
      einzelneBeiseite: (n) =>
        n === 1
          ? "Eine eigene Kammer war beschädigt und ist beiseitegelegt; die übrigen sind unverändert."
          : `${n} eigene Kammern waren beschädigt und sind beiseitegelegt; die übrigen sind unverändert.`,
    },
  },
};

/** Texte der aktuellen Sprache. */
export const T: Texte = DEUTSCH;
