import { SPIELNAME, VERSION } from "./config";
import { Eingabe } from "./eingabe";
import { Gamepad, ruettelnFuer } from "./gamepad";
import { gamepadBedienung } from "./ui/fokusnavigation";
import { gamepadErkannt, zeigeBelegung } from "./ui/hilfe";
import {
  BELEGUNG_SCHLUESSEL,
  ladeBelegung,
  speichereBelegung,
  type Belegung,
} from "./belegung";
import { laden, setzeBewegungsarm, SPEICHERSCHLUESSEL } from "./einstellungen";
import {
  FORTSCHRITTSCHLUESSEL,
  ladeFortschritt,
  leererFortschritt,
  nachLoesung,
  speichereFortschritt,
  startindex,
  waehlbar,
} from "./fortschritt";
import { Spiel } from "./spiel";
import { T } from "./texte";
import { Steuerung } from "./steuerung";
import { Einstellungsfeld } from "./ui/einstellungsfeld";
import { zeichentextur } from "./darstellung/muschel";
import { StrahlDarstellung } from "./darstellung/strahl";
import { spiegelNormale, verfolgeStrahl } from "./physik/strahl";
import { Fortschrittsanzeige } from "./ui/anzeige";
import { Hilfe } from "./ui/hilfe";
import { Abschluss } from "./ui/abschluss";
import { Menue, type KammerEintrag } from "./ui/menue";
import { Tafel } from "./ui/tafel";
import { leseKammer } from "./welt/kammerformat";
import { Hintergrundpruefung } from "./werkstatt/hintergrundpruefung";
import {
  EIGENE_SCHLUESSEL,
  jetzt,
  ladeEigene,
  speichereEigene,
  type EigeneKammer,
  type Speicherergebnis,
} from "./werkstatt/eigenekammern";
import {
  formatiereKammer,
  gedachteDatei,
  GRENZEN,
  leseKammertext,
} from "./werkstatt/kammertext";
import { dateiname, kammerAusDatei, zuGrosseDatei } from "./werkstatt/kammerdatei";
import { Werkstatt } from "./werkstatt/werkstatt";
import type { Ort } from "./werkstatt/meldungen";
import type { V3 } from "./physik/vektor";
import { neueId } from "./werkstatt/eigenekammern";
import { KAMMERN, KAMMERROH, KAPITEL, KENNUNGEN } from "./welt/kammern";
import { abwandlungsname, vorlagen, vorlageText } from "./werkstatt/vorlage";

const leinwand = document.getElementById("leinwand") as HTMLCanvasElement;
const oberflaeche = document.getElementById("oberflaeche") as HTMLDivElement;

/** Lokaler Speicher, falls der Browser ihn erlaubt. */
function lokalerSpeicher(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const speicher = lokalerSpeicher();
let feld: Einstellungsfeld | null = null;
// Gespeicherter Fortschritt: Das Spiel beginnt in der Kammer, in der es
// zuletzt weiterging (F04-S02/AK2).
let fortschritt = ladeFortschritt(speicher, KENNUNGEN);
let kammerNr = startindex(fortschritt, KENNUNGEN);
const spiel = new Spiel(leinwand, KAMMERN[kammerNr]!);
// Reduzierte Bewegung im Betriebssystem: ruhige Kamera als Standard (F05-S05/AK1).
setzeBewegungsarm(
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
);
spiel.werte = laden(speicher);
const eingabe = new Eingabe(leinwand);
const tafel = new Tafel(oberflaeche);
const steuerung = new Steuerung(spiel, eingabe, tafel);
// Gamepad (F01-S09); Abfrage und Anschlüsse weiter unten, vor dem Start der
// Bildschleife.
const gamepad = new Gamepad(() => ({
  totzone: spiel.werte.gamepadTotzone,
  kennlinie: spiel.werte.gamepadKennlinie,
}));
steuerung.gamepad = gamepad;
const menue = new Menue(oberflaeche, spiel.werte, speicher);
// Eigene Belegung von Tastatur und Gamepad (F01-S10): wirkt sofort auf
// Eingabe, Gamepad und alle Hilfetabellen und bleibt gespeichert (AK7).
const wendeBelegungAn = (b: Belegung) => {
  eingabe.belegung = b.tasten;
  gamepad.belegung = b.gamepad;
  zeigeBelegung(b.tasten, b.gamepad);
};
{
  const b = ladeBelegung(speicher);
  wendeBelegungAn(b);
  menue.setzeBelegung(b);
}
menue.beiBelegung = (b) => {
  wendeBelegungAn(b);
  speichereBelegung(speicher, b);
};
// Ein anderes Fenster hat die Belegung geändert (Befund M5 der Prüfung
// Phase 15): übernehmen, damit eine spätere Änderung hier jene nicht
// überschreibt. Schlüssel null heißt: ganzer Speicher geleert.
window.addEventListener("storage", (e) => {
  if (e.key !== BELEGUNG_SCHLUESSEL && e.key !== null) return;
  const b = ladeBelegung(speicher);
  wendeBelegungAn(b);
  menue.setzeBelegung(b);
});
menue.padseite.gamepadDa = () => gamepad.verbunden;
menue.padseite.gamepadFremd = () => gamepad.fremd;
menue.padseite.beiFang = (wenn) => gamepad.fange(wenn);
menue.beiWeiter = () => steuerung.weiter();
menue.beiNeubeginn = () => steuerung.neuBeginnen();
menue.beiAenderung = (w) => {
  spiel.werte = w;
  feld?.setzeWerte(w);
};
/** Stand aller Kammern für die Kammerauswahl. */
const kammerstand = (): KammerEintrag[] => {
  const w = waehlbar(fortschritt, KENNUNGEN);
  return KAMMERN.map((k, i) => ({
    name: k.name,
    geloest: fortschritt.geloest.includes(KENNUNGEN[i]!),
    waehlbar: w[i]!,
    aktuell: i === kammerNr,
    kapitel: KAPITEL.find((c) => c.nr === (k.kapitel ?? 1))!,
  }));
};
/** Lädt eine Kammer der Folge und merkt sie als Ort zum Weiterspielen. */
const ladeKammerNr = (nr: number) => {
  eigeneAus();
  kammerNr = nr;
  spiel.ladeKammer(KAMMERN[nr]!);
  fortschritt = { ...fortschritt, aktuell: KENNUNGEN[nr]! };
  speichereFortschritt(speicher, fortschritt);
};
menue.beiKammerwahl = (nr) => {
  ladeKammerNr(nr);
  steuerung.weiter();
};
menue.beiZuruecksetzen = () => {
  fortschritt = leererFortschritt();
  ladeKammerNr(0);
  menue.setzeKammern(kammerstand());
};
// Dieselbe Fehlerklasse wie Befund M5 der Prüfung Phase 15 (T266): Hat ein
// anderes Fenster Fortschritt oder Einstellungen geändert, gilt dessen Stand.
// Sonst überschriebe das nächste Speichern hier gelöste Kammern, ein
// Zurücksetzen oder geänderte Einstellungen des anderen Fensters.
window.addEventListener("storage", (e) => {
  if (e.key === FORTSCHRITTSCHLUESSEL || e.key === null) {
    fortschritt = ladeFortschritt(speicher, KENNUNGEN);
    menue.setzeKammern(kammerstand());
  }
  if (e.key === SPEICHERSCHLUESSEL || e.key === null) {
    const w = laden(speicher);
    spiel.werte = w;
    menue.setzeWerte(w);
    feld?.setzeWerte(w);
  }
});
steuerung.menue = {
  zeige: (h) => {
    menue.setzeKammern(kammerstand());
    // Ein Gamepad ohne Standardbelegung wird nicht genutzt; das Menü sagt es.
    menue.zeige(spiel.werte, h ?? (gamepad.fremd ? T.tafel.gamepadFremd : undefined));
    // In der Pause bleibt der Fortschritt sichtbar (F03-S04/AK1).
    anzeige.wecke(true);
  },
  verberge: () => {
    menue.verberge();
    anzeige.wecke();
  },
};
const hilfe = new Hilfe(oberflaeche);
const anzeige = new Fortschrittsanzeige(oberflaeche);
spiel.beiFortschritt = (geloest, gesamt) => anzeige.zeige(geloest, gesamt);
anzeige.zeige(0, spiel.muschelspiel?.paareGesamt ?? 0);

// Kammerfolge: nach der letzten Kammer beginnt die Folge von vorn.
const naechsteNr = () => (kammerNr + 1) % KAMMERN.length;
steuerung.naechsteKammer = () => ladeKammerNr(naechsteNr());
// Gespeichert wird im Moment der Lösung, nicht erst nach der Inszenierung,
// damit ein sofortiges Schließen nichts verliert (F04-S02/AK1).
/**
 * Läuft eine Kammer außerhalb der Kammerfolge: eine eigene Kammer oder die
 * Probe in der Werkstatt? Dann gelten Fortschritt, nächste Kammer und
 * Spielende des Spiels nicht (F07-S01/AK3, RE6). Einzige Abfrage dafür;
 * beim Bau der Werkstatt hatte die Probe hier gefehlt (T202).
 */
const ausserhalbDerFolge = () => eigene !== null || steuerung.werkstatt !== "aus";
spiel.beiMuschel = (e) => {
  // Leichte Vibration beim Spiel mit dem Gamepad, abschaltbar (F01-S09/AK9).
  const r = ruettelnFuer(e.art);
  if (r && spiel.werte.vibration && steuerung.spieltMitGamepad) gamepad.ruetteln(r);
  // Eigene Kammern berühren den Fortschritt des Spiels nicht (F07-S01/AK3).
  if (e.art !== "geloest" || ausserhalbDerFolge()) return;
  fortschritt = nachLoesung(fortschritt, KENNUNGEN[kammerNr]!, KENNUNGEN[naechsteNr()]!);
  speichereFortschritt(speicher, fortschritt);
};
// Nach der letzten Kammer folgt das Spielende statt der Lösungstafel (F04-S05).
spiel.beiKammerGeloest = () => {
  if (ausserhalbDerFolge()) {
    if (eigene) eigeneGeloest(eigene.id);
    steuerung.kammerGeloest();
  } else if (kammerNr === KAMMERN.length - 1) steuerung.spielende();
  else steuerung.kammerGeloest();
};

// Eigene Kammern (F07-S01, Editorkonzept „Eigene Kammern laden und
// spielen“): eigener Ablauf neben der Kammerfolge. `kammerNr` bleibt beim
// Spielen einer eigenen Kammer unverändert; nach der Lösung führt „weiter“
// zurück zur Liste, und im Hintergrund liegt wieder die Kammer des Spiels.
let bestand = ladeEigene(speicher);
let eigene: EigeneKammer | null = null;
/**
 * Beendet den eigenen Ablauf und eine offene Werkstatt, etwa wenn aus dem
 * Menü der Probe eine Kammer des Spiels oder eine andere eigene Kammer
 * gewählt wird. Sonst bliebe die Werkstatt im Zustand „Probe“ hängen und
 * der Fortschritt des Spiels würde nicht mehr gespeichert (T202).
 */
function eigeneAus(): void {
  eigene = null;
  steuerung.nachLoesungZurListe = null;
  werkstattAus();
}
const eintraege = () =>
  bestand.kammern.map((k) => ({
    id: k.id,
    name: k.name,
    freigegeben: k.freigegeben,
    geloest: k.geloest,
  }));
menue.setzeEigene(eintraege(), bestand.meldungen);
/**
 * Letzte Meldung eines misslungenen Speicherns; sie bleibt in der Liste der
 * eigenen Kammern stehen, bis ein Speichern gelingt (Befund H1, Prüfung
 * Phase 14, T244). Vorher löschte das Verlassen der Werkstatt sie.
 */
let speicherfehler: string | null = null;
/**
 * Speichert die geänderte Liste; ein Konflikt lädt sie neu, nichts wird
 * überschrieben. Das Ergebnis sagt dem Aufrufer, ob wirklich gespeichert ist.
 */
function sichereEigene(kammern: EigeneKammer[], meldung?: string): Speicherergebnis {
  const r = speichereEigene(speicher, { ...bestand, kammern });
  if (r.art === "gespeichert") {
    speicherfehler = null;
    bestand = { ...bestand, kammern, stand: r.stand };
    menue.setzeEigene(eintraege(), meldung ? [meldung] : []);
  } else if (r.art === "konflikt") {
    bestand = ladeEigene(speicher);
    menue.setzeEigene(eintraege(), [r.meldung, ...bestand.meldungen]);
  } else {
    // Speichern misslang: Die Änderung gilt bis zum Schließen.
    speicherfehler = r.meldung;
    bestand = { ...bestand, kammern };
    menue.setzeEigene(eintraege(), [r.meldung]);
  }
  return r;
}
/**
 * Ergebnis des Speicherns für die Werkstatt (Befund H1): Nur „gespeichert“ ist
 * ein Erfolg. Ein voller oder gesperrter Speicher erscheint in der Werkstatt
 * selbst, ein Konflikt mit einem anderen Fenster sperrt sie wie das
 * Speicherereignis des Browsers.
 */
function werkstattErgebnis(r: Speicherergebnis): boolean {
  if (r.art === "gespeichert") return true;
  if (r.art === "konflikt") werkstatt.fremdGeaendert();
  else werkstatt.speicherfehler(r.meldung);
  return false;
}
function eigeneGeloest(id: string): void {
  sichereEigene(bestand.kammern.map((k) => (k.id === id ? { ...k, geloest: true } : k)));
}
menue.beiEigeneSpielen = (id) => {
  const k = bestand.kammern.find((x) => x.id === id);
  const e = k?.freigegeben ? leseKammertext(k.text, gedachteDatei(k.id)) : null;
  if (!k || e?.art !== "kammer") {
    menue.setzeEigene(eintraege(), [T.werkstatt.liste.nichtSpielbar]);
    return;
  }
  eigeneAus();
  eigene = k;
  spiel.ladeKammer(e.kammer);
  steuerung.nachLoesungZurListe = () => {
    eigeneAus();
    spiel.ladeKammer(KAMMERN[kammerNr]!);
    steuerung.pause();
    menue.zeigeEigene();
  };
  steuerung.weiter();
};
menue.beiEigeneUmbenennen = (id, name) => {
  umbenennen(id, name);
  // Offene Werkstatt derselben Kammer übernimmt den neuen Text (Befund N4).
  const k = bestand.kammern.find((x) => x.id === id);
  if (k && id === inWerkstatt) werkstatt.uebernimmGesichert(k.text);
};
function umbenennen(id: string, name: string): void {
  sichereEigene(
    bestand.kammern.map((k) => {
      if (k.id !== id) return k;
      // Der Name steht auch im Kammertext; ist er lesbar, wird er angeglichen.
      let text = k.text;
      try {
        const roh = JSON.parse(text) as unknown;
        if (typeof roh === "object" && roh !== null && !Array.isArray(roh))
          text = formatiereKammer({ ...roh, name });
      } catch {
        // Unlesbarer Text bleibt, wie er ist.
      }
      return { ...k, name, text, geaendert: jetzt() };
    }),
  );
}
menue.beiEigeneLoeschen = (id) => {
  sichereEigene(bestand.kammern.filter((k) => k.id !== id));
};
// Als Datei sichern und laden (F07-S06): Download und Dateidialog des Browsers.
menue.beiEigeneSichern = (id) => {
  const k = bestand.kammern.find((x) => x.id === id);
  if (!k) return;
  const url = URL.createObjectURL(new Blob([k.text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = dateiname(k);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
menue.beiDateiLaden = (datei) => {
  // Größe vor dem Lesen prüfen: eine riesige Datei wird nie eingelesen.
  if (zuGrosseDatei(datei.size)) {
    menue.setzeEigene(eintraege(), [
      T.werkstatt.liste.dateiAbgewiesen(
        T.werkstatt.grenze.text(GRENZEN.textBytes / 1024),
      ),
    ]);
    return;
  }
  void datei
    .text()
    .catch(() => {
      // Datei nicht lesbar, etwa entfernt oder gesperrt (Befund N5).
      menue.setzeEigene(eintraege(), [T.werkstatt.liste.dateiUnlesbar]);
      return null;
    })
    .then((text) => {
      if (text === null) return;
      const e = kammerAusDatei(
        text,
        bestand.kammern.map((k) => k.id),
      );
      if (e.art === "abgewiesen") menue.setzeEigene(eintraege(), [e.meldung]);
      else
        sichereEigene(
          [...bestand.kammern, e.kammer],
          T.werkstatt.liste.geladen(e.kammer.name),
        );
    });
};
// Werkstatt (F07-S02, T202; Übergangstabelle im Editorkonzept). Beim Bauen
// steht das Spiel, der Zeiger ist frei, die Bau-Kamera ersetzt die
// Spielkamera; die Probe spielt den letzten gültigen Stand mit der Steuerung
// des Spiels. Jede Änderung hebt die Freigabe auf, bis die Prüfung (T203)
// sie wieder erteilt.
const werkstatt = new Werkstatt(oberflaeche, leinwand);
let inWerkstatt: string | null = null;
werkstatt.strahlUnter = (x, y) => spiel.strahlUnter(x, y);
// Gewähltes Element und Vorschau (F07-S04, T229): wie die Fehlerstelle nur
// beim Bauen sichtbar, nie in der Probe oder im Spiel.
let gewaehlt: Ort | null = null;
werkstatt.beiAuswahl = (ort) => {
  if (steuerung.werkstatt === "aus") return;
  gewaehlt = ort;
  if (steuerung.werkstatt === "bauen") spiel.auswahl.zeige(ort);
};
werkstatt.beiVorschau = (ort) => {
  spiel.vorschau.zeige(steuerung.werkstatt === "bauen" ? ort : null);
};
// Verbindungen zu den Toren (T233), ebenso nur beim Bauen.
let verbunden: [V3, V3][] = [];
werkstatt.beiVerbindungen = (linien) => {
  if (steuerung.werkstatt === "aus") return;
  verbunden = linien;
  if (steuerung.werkstatt === "bauen") spiel.verbindungen.zeige(linien);
};
// Fehlerhafte Stelle im Raum (F07-S03/AK1, T204): sichtbar nur beim Bauen,
// nicht in der Probe und nicht im Spiel; ein verspätetes Prüfergebnis nach
// dem Verlassen der Werkstatt markiert nichts.
let markiert: Ort | null = null;
werkstatt.beiMarkierung = (ort) => {
  if (steuerung.werkstatt === "aus") return;
  markiert = ort;
  if (steuerung.werkstatt === "bauen") spiel.markierung.zeige(ort);
};
werkstatt.beiGueltig = (k) => {
  if (steuerung.werkstatt === "bauen") spiel.ladeKammer(k);
};
werkstatt.beiSichern = (text) => {
  const id = inWerkstatt;
  if (!id) return false;
  let name: string | null = null;
  try {
    const roh = JSON.parse(text) as { name?: unknown };
    if (typeof roh.name === "string" && roh.name.trim() !== "") name = roh.name.trim();
  } catch {
    // Unvollständiger Text: Name bleibt.
  }
  const r = sichereEigene(
    bestand.kammern.map((k) =>
      k.id === id
        ? {
            ...k,
            text,
            name: name && [...name].length <= GRENZEN.nameZeichen ? name : k.name,
            freigegeben: false,
            geaendert: jetzt(),
          }
        : k,
    ),
  );
  // Früher galt der Vergleich mit dem Bestand im Arbeitsspeicher als Erfolg,
  // auch wenn der Browser nichts geschrieben hatte (Befund H1).
  return werkstattErgebnis(r) && bestand.kammern.find((k) => k.id === id)?.text === text;
};
function bauen(): void {
  steuerung.werkstatt = "bauen";
  steuerung.nachLoesungZurListe = null;
  steuerung.loesungVerwerfen();
  steuerung.zeigerBewusstFrei = true;
  spiel.pausiert = true;
  eingabe.loslassen();
  eingabe.zeigerFreigeben();
  menue.verberge();
  menue.setzeWerkstattProbe(false);
  tafel.verberge();
  spiel.bauKamera = werkstatt.kamera;
  if (werkstatt.gueltig) spiel.ladeKammer(werkstatt.gueltig);
  spiel.markierung.zeige(markiert);
  spiel.auswahl.zeige(gewaehlt);
  spiel.verbindungen.zeige(verbunden);
  werkstatt.zeige();
}
function oeffneWerkstatt(id: string): void {
  // Eine offene Werkstatt sichert erst ihre Änderungen (Wechsel aus dem Menü
  // der Probe); erst danach den Text lesen, sonst wäre er veraltet.
  werkstattAus();
  const k = bestand.kammern.find((x) => x.id === id);
  if (!k) return;
  inWerkstatt = id;
  eigene = null;
  steuerung.werkstatt = "bauen";
  werkstatt.oeffne(k.text, gedachteDatei(id), k.freigegeben);
  bauen();
}
function probe(): void {
  // Eine Änderung in der Lesepause zählt schon (T229).
  werkstatt.liesAusstehendes();
  // Nur ein gültiger Text wird geprobt, sonst liefe still ein anderer Stand
  // als der im Text (Befund M2 der Prüfung Phase 14, T245).
  if (!werkstatt.gueltig || werkstatt.letztes?.art !== "kammer") {
    werkstatt.probeNichtMoeglich();
    return;
  }
  werkstatt.verberge();
  steuerung.werkstatt = "probe";
  spiel.markierung.zeige(null);
  spiel.auswahl.zeige(null);
  spiel.vorschau.zeige(null);
  spiel.verbindungen.zeige([]);
  spiel.bauKamera = null;
  spiel.ladeKammer(werkstatt.gueltig);
  menue.setzeWerkstattProbe(true);
  // Nach der Lösung in der Probe führt „weiter“ zurück ins Bauen.
  steuerung.nachLoesungZurListe = bauen;
  steuerung.weiter();
}
/** Werkstatt schließen, ohne eine Kammer zu laden; offene Änderungen werden gesichert. */
function werkstattAus(): void {
  if (steuerung.werkstatt === "aus") return;
  werkstatt.verberge();
  inWerkstatt = null;
  steuerung.werkstatt = "aus";
  markiert = null;
  spiel.markierung.zeige(null);
  gewaehlt = null;
  spiel.auswahl.zeige(null);
  spiel.vorschau.zeige(null);
  verbunden = [];
  spiel.verbindungen.zeige([]);
  steuerung.nachLoesungZurListe = null;
  steuerung.zeigerBewusstFrei = false;
  spiel.bauKamera = null;
  menue.setzeWerkstattProbe(false);
}
function verlasseWerkstatt(): void {
  werkstattAus();
  spiel.ladeKammer(KAMMERN[kammerNr]!);
  steuerung.pause();
  // Ein offener Speicherfehler bleibt sichtbar (Befund H1).
  menue.setzeEigene(eintraege(), speicherfehler ? [speicherfehler] : []);
  menue.zeigeEigene();
}
// Freigabe (F07-S03/AK4): nur für den gesicherten, geprüften Text; die
// Werkstatt prüft das Urteil, hier wird es nur gespeichert.
werkstatt.beiFreigabe = (text) => {
  const id = inWerkstatt;
  const k = bestand.kammern.find((x) => x.id === id);
  if (!k || k.text !== text) return false;
  const r = sichereEigene(
    bestand.kammern.map((x) => (x.id === id ? { ...x, freigegeben: true } : x)),
  );
  return (
    werkstattErgebnis(r) && bestand.kammern.find((x) => x.id === id)?.freigegeben === true
  );
};
werkstatt.beiProbe = probe;
werkstatt.beiFertig = verlasseWerkstatt;
steuerung.beiWerkstattEscape = () => werkstatt.escape();
menue.beiZurueckInWerkstatt = bauen;
menue.beiEigeneBearbeiten = oeffneWerkstatt;
/** Legt eine eigene Kammer an und öffnet sie in der Werkstatt. */
function legeAn(name: string, text: string): void {
  const id = neueId(
    name,
    bestand.kammern.map((k) => k.id),
  );
  sichereEigene([
    ...bestand.kammern,
    { id, name, text, freigegeben: false, geloest: false, geaendert: jetzt() },
  ]);
  if (bestand.kammern.some((k) => k.id === id)) oeffneWerkstatt(id);
}
menue.beiNeueKammer = () => {
  const name = T.werkstatt.neueKammer;
  legeAn(
    name,
    formatiereKammer({
      name,
      raum: [-6, 0, -6, 6, 6, 6],
      start: [0, 2, 3],
      hindernisse: [],
      muscheln: [{ auf: [-3, 0, -3] }, { auf: [3, 0, -3] }],
    }),
  );
};
// Kammer des Spiels als Vorlage (F07-S07, T237): nur gelöste Kammern; die
// Rohdaten werden kopiert, die Kammer des Spiels bleibt unverändert.
menue.vorlagenQuelle = () =>
  vorlagen(
    KAMMERN.map((k) => k.name),
    KENNUNGEN,
    fortschritt.geloest,
  );
menue.beiVorlage = (nr) => {
  const k = KAMMERN[nr];
  if (!k || !fortschritt.geloest.includes(KENNUNGEN[nr]!)) return;
  legeAn(abwandlungsname(k.name), vorlageText(KAMMERROH[nr], k.name));
};
/** Funktionstasten in der Werkstatt; true, wenn verarbeitet. */
function werkstattTaste(fn: string): boolean {
  if (fn === "probe") {
    if (steuerung.werkstatt === "bauen") probe();
    else if (steuerung.werkstatt === "probe") bauen();
    return true;
  }
  if (fn === "hilfe" && steuerung.werkstatt === "bauen") {
    werkstatt.hilfeUmschalten();
    return true;
  }
  return false;
}
// Ein anderes Fenster hat die eigenen Kammern geändert (F07-S01/AK4).
window.addEventListener("storage", (e) => {
  if (e.key !== EIGENE_SCHLUESSEL) return;
  const offen = inWerkstatt;
  const vorher = bestand.kammern.find((k) => k.id === offen)?.text;
  bestand = ladeEigene(speicher);
  // Die offene Werkstatt erfährt, wenn ein anderes Fenster ihre Kammer
  // geändert oder gelöscht hat, und sichert dann nicht mehr (Befund M3).
  if (offen && bestand.kammern.find((k) => k.id === offen)?.text !== vorher)
    werkstatt.fremdGeaendert();
  menue.setzeEigene(eintraege(), [T.werkstatt.liste.andererTab, ...bestand.meldungen]);
});
const abschluss = new Abschluss(oberflaeche);
steuerung.abschluss = {
  zeige: () => abschluss.zeige(KAMMERN.length, KAPITEL.length, spiel.werte.ruhigeKamera),
  verberge: () => abschluss.verberge(),
  get offen() {
    return abschluss.offen;
  },
};
// Kammerwahl: das Menü öffnet direkt auf der Auswahl; die gewählte Kammer
// lädt menue.beiKammerwahl. Von vorn: Kammer 1, der Fortschritt bleibt (AK2).
abschluss.beiKammerwahl = () => {
  abschluss.verberge();
  steuerung.menue!.zeige();
  menue.zeigeKammerauswahl();
};
abschluss.beiVonVorn = () => {
  ladeKammerNr(0);
  steuerung.weiter();
};
steuerung.beiFunktion = (fn) => {
  if (werkstattTaste(fn)) return;
  if (fn === "hilfe") hilfe.umschalten();
};
if (fortschritt.geloest.length > 0 || kammerNr > 0) {
  tafel.zeige(
    "start",
    T.tafel.fortsetzen(kammerNr + 1, KAMMERN.length, KAMMERN[kammerNr]!.name),
  );
}

// Einstellungsfeld nur über Strg + Alt + J (F01-S07/AK5, F05-S06/AK2); es
// entsteht unsichtbar und erscheint erst auf diese Kombination.
{
  const f = new Einstellungsfeld(oberflaeche, spiel.werte, speicher);
  // Gleichlauf in beide Richtungen (Befund M2 der Prüfung Phase 3)
  f.beiAenderung = (w) => {
    spiel.werte = w;
    menue.setzeWerte(w);
  };
  const umschalten = () => {
    if (f.offen) {
      f.schliessen();
      steuerung.zeigerBewusstFrei = false;
      if (!spiel.pausiert) eingabe.zeigerFangen();
    } else {
      // Zeiger freigeben, damit die Regler bedienbar sind. Das Spiel läuft weiter.
      steuerung.zeigerBewusstFrei = true;
      eingabe.zeigerFreigeben();
      f.oeffnen();
    }
  };
  f.beiSchliessen = umschalten;
  steuerung.beiWeiter = () => {
    if (f.offen) f.schliessen();
  };
  steuerung.beiFunktion = (fn) => {
    if (werkstattTaste(fn)) return;
    if (fn === "einstellungen") umschalten();
    if (fn === "hilfe") hilfe.umschalten();
  };
  // Bildrate im Kopf des Feldes, als Anhaltspunkt für flüssige Darstellung (F05-S02)
  window.setInterval(() => {
    if (f.offen) f.zeigeBildrate(spiel.bildrate);
  }, 500);
  feld = f;
}

// Gamepad (F01-S09): Abfrage je Bild, vor der Bildschleife des Spiels
// angemeldet, damit jedes Bild den frischen Stand verwendet.
gamepad.beiTaste = (t) => steuerung.gamepadTaste(t);
// Belegung zeigen, sobald ein Gamepad erkannt ist (AK8); Trennen im Spiel
// pausiert mit Hinweis (AK7), etwa bei leerem Akku.
gamepad.beiVerbindung = (verbunden) => {
  gamepadErkannt(verbunden);
  // Ein Belegen am Gamepad endet mit dem Trennen (F01-S10/AK5).
  if (!verbunden) menue.padseite.abbrechen();
  if (!verbunden && !spiel.pausiert && steuerung.werkstatt !== "bauen")
    steuerung.pause(T.tafel.gamepadGetrennt);
};
// Menü und Abschlussbild mit dem Gamepad (AK4); Maus oder Tastatur heben die
// Kennzeichnung für den sichtbaren Fokus wieder auf.
steuerung.beiMenueTaste = (t) => menue.gamepadTaste(t) || abschluss.gamepadTaste(t);
for (const art of ["keydown", "pointerdown"] as const)
  window.addEventListener(art, () => gamepadBedienung(false), { capture: true });
// Klang nach einem Start mit dem Gamepad beim nächsten Klick oder
// Tastendruck freigeben (Hinweis Klang in F01-S09).
for (const art of ["keydown", "pointerdown"] as const)
  window.addEventListener(art, () => spiel.klang.nachholen(), { capture: true });
gamepad.starte(() => {
  // Mauszeiger ausblenden, solange mit dem Gamepad gespielt wird (AK6).
  document.body.toggleAttribute("data-gamepad-spiel", steuerung.spieltMitGamepad);
});

spiel.starte();

document.title = SPIELNAME;
{
  // Zugriff für Browsertests und Fehlersuche in der Entwicklerkonsole; ohne
  // sichtbare Wirkung, deshalb auch in der Spielfassung (F05-S06, T164).
  Object.assign(window, {
    oxydmare: spiel,
    oxydmareSteuerung: steuerung,
    oxydmareFeld: feld,
    oxydmareMenue: menue,
    oxydmareKammern: KAMMERN,
    // Kammern aus Kammerdaten für Browsertests neuer Elemente (T102).
    oxydmareLeseKammer: leseKammer,
    oxydmareZeichentextur: zeichentextur,
    // Spike Lichtstrahl (T072); seit T164 wie alle Testzugänge auch in der
    // Spielfassung vorhanden, aber ohne sichtbare Wirkung.
    oxydmareStrahl: { verfolgeStrahl, spiegelNormale, StrahlDarstellung },
    // Kammerprüfung im Hintergrund für den Kammereditor (Spike S1, T198);
    // ohne Aufruf entsteht kein Worker.
    oxydmareHintergrundpruefung: Hintergrundpruefung,
    oxydmareGamepad: gamepad,
  });
}
// Kennzeichen für Browsertests: Spiel ist gestartet.
document.body.dataset.bereit = "true";
// Ladezeit bis zur Spielbereitschaft in Millisekunden (F05-S02/AK2), gemessen
// nach dem zweiten gezeichneten Bild, damit die Vorbereitung der Darstellung
// eingeschlossen ist (Befund N10 der Prüfung Phase 3).
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    document.body.dataset.ladezeit = String(Math.round(performance.now()));
  }),
);
document.body.dataset.version = VERSION;
