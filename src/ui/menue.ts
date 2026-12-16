import {
  DEFINITIONEN,
  speichern,
  standardwerte,
  type Schluessel,
  type Werte,
} from "../einstellungen";
import { T } from "../texte";
import type { Belegung } from "../belegung";
import type { Taste } from "../gamepad";
import { Padseite, Tastenseite } from "./belegungsseiten";
import { bedienen, gamepadBedienung } from "./fokusnavigation";
import { belegungen } from "./hilfe";
import { GRENZEN } from "../werkstatt/kammertext";

// Pausenmenü (F04-S03, F01-S08, F03-S03/AK3). Escape oder Fokusverlust
// pausiert das Spiel und öffnet das Menü. Es bietet Weiterspielen, Kammer
// neu beginnen und die Einstellungen, die ein Spieler braucht. Änderungen
// wirken sofort und bleiben gespeichert. Die Kammerauswahl zeigt alle
// Kammern mit ihrem Stand; gelöste und die nächste sind wählbar
// (F04-S01/AK3), der Fortschritt lässt sich zurücksetzen (F04-S02/AK3).

/** Eintrag der Kammerauswahl. */
export interface KammerEintrag {
  name: string;
  geloest: boolean;
  waehlbar: boolean;
  aktuell: boolean;
  /** Kapitel der Kammer (F04-S04). */
  kapitel: { nr: number; name: string };
}

/** Eintrag der Liste eigener Kammern (F07-S01). */
export interface EigenerEintrag {
  id: string;
  name: string;
  freigegeben: boolean;
  geloest: boolean;
}

type Seite =
  | "haupt"
  | "einstellungen"
  | "kammern"
  | "eigene"
  | "vorlagen"
  | "tasten"
  | "padbelegung";

/** Einstellungen für Spieler im Pausenmenü; alle übrigen nur im Einstellungsfeld (Strg + Alt + J). */
export const SPIELER_EINSTELLUNGEN: Schluessel[] = [
  "lautstaerke",
  "musik",
  "klangAus",
  "grafik",
  "empfindlichkeit",
  "achseUmkehren",
  "vibration",
  "gamepadBlickUmkehren",
  "sichtfeld",
  "ruhigeKamera",
];

export class Menue {
  readonly element: HTMLDivElement;
  private readonly hauptseite: HTMLDivElement;
  private readonly einstellseite: HTMLDivElement;
  private readonly kammerseite: HTMLDivElement;
  private readonly kammerliste: HTMLDivElement;
  private readonly zuruecksetzKnopf: HTMLButtonElement;
  /** Erster Klick auf „zurücksetzen“ fragt nach, erst der zweite wirkt. */
  private zuruecksetzenGefragt = false;
  private readonly hinweis: HTMLParagraphElement;
  /** Seiten zum Belegen von Tastatur und Gamepad (F01-S10). */
  readonly tastenseite: Tastenseite;
  readonly padseite: Padseite;
  private belegung: Belegung | null = null;
  /** Die Belegung wurde auf einer der Belegungsseiten geändert. */
  beiBelegung: (b: Belegung) => void = () => {};
  private readonly tastenKnopf: HTMLButtonElement;
  private readonly padKnopf: HTMLButtonElement;
  private readonly eingaben = new Map<Schluessel, HTMLInputElement>();
  private readonly anzeigen = new Map<Schluessel, HTMLOutputElement>();
  beiWeiter: () => void = () => {};
  beiNeubeginn: () => void = () => {};
  beiAenderung: (w: Werte) => void = () => {};
  beiKammerwahl: (nr: number) => void = () => {};
  beiZuruecksetzen: () => void = () => {};
  beiEigeneSpielen: (id: string) => void = () => {};
  beiEigeneUmbenennen: (id: string, name: string) => void = () => {};
  beiEigeneLoeschen: (id: string) => void = () => {};
  beiEigeneSichern: (id: string) => void = () => {};
  beiEigeneBearbeiten: (id: string) => void = () => {};
  beiNeueKammer: () => void = () => {};
  /** Gelöste Kammern des Spiels, die als Vorlage zur Wahl stehen (F07-S07, T237). */
  vorlagenQuelle: () => readonly { nr: number; name: string }[] = () => [];
  beiVorlage: (nr: number) => void = () => {};
  private readonly vorlagenseite: HTMLDivElement;
  private readonly vorlagenliste: HTMLDivElement;
  beiZurueckInWerkstatt: () => void = () => {};
  private readonly werkstattKnopf: HTMLButtonElement;
  beiDateiLaden: (datei: File) => void = () => {};
  private readonly eigenseite: HTMLDivElement;
  private readonly eigenliste: HTMLDivElement;
  private readonly eigenmeldung: HTMLParagraphElement;
  private eigene: readonly EigenerEintrag[] = [];
  /** Kennung, deren Löschen schon einmal gewählt wurde (Nachfrage). */
  private loeschenGefragt: string | null = null;

  constructor(
    eltern: HTMLElement,
    private werte: Werte,
    private readonly speicher: Storage | null,
  ) {
    this.element = document.createElement("div");
    this.element.id = "menue";
    this.element.className = "menue";
    this.element.hidden = true;
    // Klicks im Menü erreichen das Spiel nicht.
    this.element.addEventListener("click", (e) => e.stopPropagation());

    const titel = document.createElement("h1");
    titel.textContent = T.menue.titel;
    this.hinweis = document.createElement("p");
    this.hinweis.className = "menue-hinweis";

    this.hauptseite = document.createElement("div");
    this.hauptseite.className = "menue-seite";
    // Nur während der Probe in der Werkstatt sichtbar (Übergangstabelle im Editorkonzept).
    this.werkstattKnopf = this.knopf(
      T.werkstatt.zurueckInWerkstatt,
      "werkstatt-zurueck",
      () => this.beiZurueckInWerkstatt(),
    );
    this.werkstattKnopf.hidden = true;
    this.hauptseite.append(
      this.knopf(T.menue.weiter, "weiter", () => this.beiWeiter()),
      this.werkstattKnopf,
      this.knopf(T.menue.neuBeginnen, "neu", () => this.beiNeubeginn()),
      this.knopf(T.menue.einstellungen, "einstellungen", () =>
        this.seite("einstellungen"),
      ),
      this.knopf(T.menue.kammerauswahl, "kammerauswahl", () => this.seite("kammern")),
      this.knopf(T.menue.eigeneKammern, "eigene", () => this.seite("eigene")),
      ...belegungen(),
    );

    this.einstellseite = document.createElement("div");
    this.einstellseite.className = "menue-seite menue-einstellungen";
    this.einstellseite.hidden = true;
    for (const k of SPIELER_EINSTELLUNGEN) this.einstellseite.append(this.zeile(k));
    // Belegen von Tastatur und Gamepad auf eigenen Seiten (F01-S10/AK1, AK5).
    this.tastenKnopf = this.knopf(T.belegung.tastenBelegen, "tasten", () =>
      this.seite("tasten"),
    );
    this.padKnopf = this.knopf(T.belegung.gamepadBelegen, "padbelegung", () =>
      this.seite("padbelegung"),
    );
    const belegknoepfe = document.createElement("div");
    belegknoepfe.className = "menue-knoepfe";
    belegknoepfe.append(this.tastenKnopf, this.padKnopf);
    const knoepfe = document.createElement("div");
    knoepfe.className = "menue-knoepfe";
    knoepfe.append(
      this.knopf(T.menue.standard, "standard", () => this.standard()),
      this.knopf(T.menue.zurueck, "zurueck", () => this.seite("haupt")),
    );
    this.einstellseite.append(belegknoepfe, knoepfe);

    const knopf = (text: string, aktion: string, wenn: () => void) =>
      this.knopf(text, aktion, wenn);
    this.tastenseite = new Tastenseite(knopf, () => this.zurueckZuEinstellungen());
    this.padseite = new Padseite(knopf, () => this.zurueckZuEinstellungen());
    this.tastenseite.beiAenderung = (tasten) => {
      if (!this.belegung) return;
      this.belegung = { ...this.belegung, tasten };
      this.beiBelegung(this.belegung);
    };
    this.padseite.beiAenderung = (gamepad) => {
      if (!this.belegung) return;
      this.belegung = { ...this.belegung, gamepad };
      this.beiBelegung(this.belegung);
    };

    this.kammerseite = document.createElement("div");
    this.kammerseite.className = "menue-seite menue-kammern";
    this.kammerseite.hidden = true;
    this.kammerliste = document.createElement("div");
    this.kammerliste.className = "menue-kammerliste";
    this.zuruecksetzKnopf = this.knopf(T.menue.zuruecksetzen, "zuruecksetzen", () =>
      this.zuruecksetzen(),
    );
    const kammerknoepfe = document.createElement("div");
    kammerknoepfe.className = "menue-knoepfe";
    kammerknoepfe.append(
      this.zuruecksetzKnopf,
      this.knopf(T.menue.zurueck, "kammern-zurueck", () => this.seite("haupt")),
    );
    this.kammerseite.append(this.kammerliste, kammerknoepfe);

    // Eigene Kammern (F07-S01): Spielen, Umbenennen, Löschen; Meldungen des
    // Speichers stehen über der Liste und werden vorgelesen.
    this.eigenseite = document.createElement("div");
    this.eigenseite.className = "menue-seite menue-eigene";
    this.eigenseite.hidden = true;
    this.eigenmeldung = document.createElement("p");
    this.eigenmeldung.className = "eigene-meldung";
    this.eigenmeldung.setAttribute("role", "status");
    this.eigenliste = document.createElement("div");
    this.eigenliste.className = "menue-kammerliste menue-eigenliste";
    const eigenknoepfe = document.createElement("div");
    eigenknoepfe.className = "menue-knoepfe";
    // Kammer aus einer Datei laden (F07-S06/AK2): unsichtbares Dateifeld,
    // geöffnet über einen gewöhnlichen Knopf.
    const dateifeld = document.createElement("input");
    dateifeld.type = "file";
    dateifeld.accept = ".json,application/json";
    dateifeld.hidden = true;
    dateifeld.dataset.aktion = "eigene-datei";
    dateifeld.addEventListener("change", () => {
      const datei = dateifeld.files?.[0];
      dateifeld.value = "";
      if (datei) this.beiDateiLaden(datei);
    });
    eigenknoepfe.append(
      this.knopf(T.werkstatt.neueKammer, "eigene-neu", () => this.beiNeueKammer()),
      this.knopf(T.werkstatt.vorlage.knopf, "eigene-vorlage", () => this.zeigeVorlagen()),
      this.knopf(T.werkstatt.liste.dateiLaden, "eigene-laden", () => dateifeld.click()),
      this.knopf(T.menue.zurueck, "eigene-zurueck", () => this.seite("haupt")),
      dateifeld,
    );
    this.eigenseite.append(this.eigenmeldung, this.eigenliste, eigenknoepfe);

    // Vorlage aus dem Spiel (F07-S07): nur gelöste Kammern, damit die
    // Vorlage keine Lösung vorwegnimmt (AK3).
    this.vorlagenseite = document.createElement("div");
    this.vorlagenseite.className = "menue-seite menue-vorlagen";
    this.vorlagenseite.hidden = true;
    const vorlagentitel = document.createElement("p");
    vorlagentitel.className = "vorlagen-titel";
    vorlagentitel.textContent = T.werkstatt.vorlage.titel;
    this.vorlagenliste = document.createElement("div");
    this.vorlagenliste.className = "menue-kammerliste menue-vorlagenliste";
    const vorlagenknoepfe = document.createElement("div");
    vorlagenknoepfe.className = "menue-knoepfe";
    vorlagenknoepfe.append(
      this.knopf(T.menue.zurueck, "vorlagen-zurueck", () => this.seite("eigene")),
    );
    this.vorlagenseite.append(vorlagentitel, this.vorlagenliste, vorlagenknoepfe);

    this.element.append(
      titel,
      this.hinweis,
      this.hauptseite,
      this.einstellseite,
      this.kammerseite,
      this.eigenseite,
      this.vorlagenseite,
      this.tastenseite.element,
      this.padseite.element,
    );
    eltern.append(this.element);
  }

  /** Übernimmt die geladene oder anderswo geänderte Belegung (F01-S10). */
  setzeBelegung(b: Belegung): void {
    this.belegung = b;
    this.tastenseite.setze(b.tasten);
    this.padseite.setze(b.gamepad);
  }

  /** Von einer Belegungsseite zurück, Fokus auf deren Knopf. */
  private zurueckZuEinstellungen(): void {
    const tasten = !this.tastenseite.element.hidden;
    this.seite("einstellungen");
    (tasten ? this.tastenKnopf : this.padKnopf).focus();
  }

  private knopf(text: string, aktion: string, wenn: () => void): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.dataset.aktion = aktion;
    b.addEventListener("click", wenn);
    return b;
  }

  private zeile(k: Schluessel): HTMLElement {
    const d = DEFINITIONEN[k];
    const zeile = document.createElement("label");
    zeile.className = "menue-zeile";
    zeile.title = T.einstellungen[k].hilfe;
    const name = document.createElement("span");
    name.textContent = T.einstellungen[k].name;
    const e = document.createElement("input");
    e.name = k;
    if (d.art === "zahl") {
      e.type = "range";
      e.min = String(d.min);
      e.max = String(d.max);
      e.step = String(d.schritt);
    } else {
      e.type = "checkbox";
    }
    const a = document.createElement("output");
    e.addEventListener("input", () => {
      const neu = d.art === "zahl" ? Number(e.value) : e.checked;
      this.werte = { ...this.werte, [k]: neu } as Werte;
      this.zeigeWert(k);
      speichern(this.speicher, this.werte);
      this.beiAenderung(this.werte);
    });
    this.eingaben.set(k, e);
    this.anzeigen.set(k, a);
    zeile.append(name, e, a);
    return zeile;
  }

  private zeigeWert(k: Schluessel): void {
    const d = DEFINITIONEN[k];
    const v = this.werte[k];
    const e = this.eingaben.get(k)!;
    const a = this.anzeigen.get(k)!;
    if (d.art === "schalter") {
      e.checked = Boolean(v);
      a.textContent = v ? T.menue.ja : T.menue.nein;
    } else {
      e.value = String(v);
      const einheit = T.einstellungen[k].einheit;
      a.textContent =
        k === "grafik"
          ? T.menue.grafikStufen[Number(v) - 1]!
          : k === "lautstaerke" || k === "musik"
            ? T.format.prozent(Number(v))
            : `${T.format.zahl(Number(v))}${einheit ? " " + einheit : ""}`;
    }
  }

  private standard(): void {
    const s = standardwerte();
    const w = { ...this.werte } as Record<string, number | boolean>;
    for (const k of SPIELER_EINSTELLUNGEN) w[k] = s[k];
    this.werte = w as Werte;
    speichern(this.speicher, this.werte, true);
    for (const k of SPIELER_EINSTELLUNGEN) this.zeigeWert(k);
    this.beiAenderung(this.werte);
  }

  private zuruecksetzen(): void {
    if (!this.zuruecksetzenGefragt) {
      this.zuruecksetzenGefragt = true;
      this.zuruecksetzKnopf.textContent = T.menue.zuruecksetzenBestaetigen;
      return;
    }
    this.nachfrageAufheben();
    this.beiZuruecksetzen();
  }

  private nachfrageAufheben(): void {
    this.zuruecksetzenGefragt = false;
    this.zuruecksetzKnopf.textContent = T.menue.zuruecksetzen;
  }

  /** Baut die Kammerauswahl mit dem aktuellen Stand neu auf. */
  setzeKammern(eintraege: readonly KammerEintrag[]): void {
    // Je Kapitel eine Überschrift mit Stand (F04-S04/AK1, AK2). Die Knöpfe
    // behalten ihre Nummer in der Gesamtfolge, die Überschriften sind nicht
    // fokussierbar, die Tastaturbedienung bleibt unverändert.
    const kopf = (k: KammerEintrag["kapitel"]) => {
      const imKapitel = eintraege.filter((e) => e.kapitel.nr === k.nr);
      const h = document.createElement("h2");
      h.className = "menue-kapitel";
      h.dataset.kapitel = String(k.nr);
      h.textContent = T.menue.kapitelKopf(
        k.nr,
        k.name,
        imKapitel.filter((e) => e.geloest).length,
        imKapitel.length,
      );
      return h;
    };
    const elemente: HTMLElement[] = [];
    eintraege.forEach((e, i) => {
      if (i === 0 || eintraege[i - 1]!.kapitel.nr !== e.kapitel.nr)
        elemente.push(kopf(e.kapitel));
      elemente.push(this.kammerknopf(e, i));
    });
    this.kammerliste.replaceChildren(...elemente);
  }

  private kammerknopf(e: KammerEintrag, i: number): HTMLButtonElement {
    const b = this.knopf("", "kammer", () => this.beiKammerwahl(i));
    b.dataset.nr = String(i);
    b.disabled = !e.waehlbar;
    b.classList.toggle("aktuell", e.aktuell);
    const nr = document.createElement("span");
    nr.className = "kammer-nr";
    nr.textContent = String(i + 1);
    const name = document.createElement("span");
    name.className = "kammer-name";
    name.textContent = e.name;
    const stand = document.createElement("span");
    stand.className = "kammer-stand";
    stand.textContent = e.aktuell
      ? T.menue.kammerAktuell
      : e.geloest
        ? T.menue.kammerGeloest
        : e.waehlbar
          ? ""
          : T.menue.kammerVerschlossen;
    b.append(nr, name, stand);
    return b;
  }

  /** Baut die Liste der eigenen Kammern neu auf; Meldungen ersetzen die alten. */
  setzeEigene(
    eintraege: readonly EigenerEintrag[],
    meldungen: readonly string[] = [],
  ): void {
    this.eigene = eintraege;
    this.loeschenGefragt = null;
    this.eigenmeldung.textContent = meldungen.join(" ");
    this.zeichneEigene();
  }

  private zeichneEigene(umbenennen: string | null = null): void {
    const L = T.werkstatt.liste;
    if (this.eigene.length === 0) {
      const p = document.createElement("p");
      p.className = "eigene-leer";
      p.textContent = L.leer;
      this.eigenliste.replaceChildren(p);
      return;
    }
    this.eigenliste.replaceChildren(
      ...this.eigene.map((e) =>
        e.id === umbenennen ? this.umbenennzeile(e) : this.eigenzeile(e),
      ),
    );
  }

  private eigenzeile(e: EigenerEintrag): HTMLElement {
    const L = T.werkstatt.liste;
    const zeile = document.createElement("div");
    zeile.className = "eigene-zeile";
    zeile.dataset.id = e.id;
    const spielen = this.knopf("", "eigene-spielen", () => this.beiEigeneSpielen(e.id));
    spielen.disabled = !e.freigegeben;
    const name = document.createElement("span");
    name.className = "kammer-name";
    name.textContent = e.name;
    const stand = document.createElement("span");
    stand.className = "kammer-stand";
    stand.textContent = !e.freigegeben ? L.inArbeit : e.geloest ? L.geloest : "";
    spielen.append(name, stand);
    const loeschen = this.knopf(
      this.loeschenGefragt === e.id ? L.loeschenBestaetigen : L.loeschen,
      "eigene-loeschen",
      () => {
        if (this.loeschenGefragt !== e.id) {
          this.loeschenGefragt = e.id;
          this.zeichneEigene();
          this.eigenliste
            .querySelector<HTMLButtonElement>(
              `[data-id="${e.id}"] [data-aktion=eigene-loeschen]`,
            )
            ?.focus();
          return;
        }
        this.loeschenGefragt = null;
        this.beiEigeneLoeschen(e.id);
      },
    );
    zeile.append(
      spielen,
      this.knopf(T.werkstatt.bearbeiten, "eigene-bearbeiten", () =>
        this.beiEigeneBearbeiten(e.id),
      ),
      this.knopf(L.sichern, "eigene-sichern", () => this.beiEigeneSichern(e.id)),
      this.knopf(L.umbenennen, "eigene-umbenennen", () => {
        this.loeschenGefragt = null;
        this.zeichneEigene(e.id);
        this.eigenliste.querySelector<HTMLInputElement>("input")?.focus();
      }),
      loeschen,
    );
    return zeile;
  }

  private umbenennzeile(e: EigenerEintrag): HTMLElement {
    const L = T.werkstatt.liste;
    const zeile = document.createElement("div");
    zeile.className = "eigene-zeile";
    zeile.dataset.id = e.id;
    const feld = document.createElement("input");
    feld.type = "text";
    feld.value = e.name;
    feld.maxLength = GRENZEN.nameZeichen;
    feld.setAttribute("aria-label", L.neuerName);
    const uebernehmen = () => {
      const name = feld.value.trim();
      if (name.length === 0 || [...name].length > GRENZEN.nameZeichen) {
        this.eigenmeldung.textContent = L.nameUngueltig(GRENZEN.nameZeichen);
        feld.focus();
        return;
      }
      this.beiEigeneUmbenennen(e.id, name);
    };
    const abbrechen = () => {
      this.zeichneEigene();
      this.eigenliste
        .querySelector<HTMLButtonElement>(
          `[data-id="${e.id}"] [data-aktion=eigene-umbenennen]`,
        )
        ?.focus();
    };
    feld.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") uebernehmen();
      if (ev.key === "Escape") abbrechen();
    });
    zeile.append(
      feld,
      this.knopf(L.uebernehmen, "eigene-uebernehmen", uebernehmen),
      this.knopf(L.abbrechen, "eigene-abbrechen", abbrechen),
    );
    return zeile;
  }

  private seite(welche: Seite): void {
    this.hauptseite.hidden = welche !== "haupt";
    this.einstellseite.hidden = welche !== "einstellungen";
    this.kammerseite.hidden = welche !== "kammern";
    this.eigenseite.hidden = welche !== "eigene";
    this.vorlagenseite.hidden = welche !== "vorlagen";
    this.tastenseite.element.hidden = welche !== "tasten";
    this.padseite.element.hidden = welche !== "padbelegung";
    // Ein wartender Platz endet mit jedem Seitenwechsel.
    this.tastenseite.zuruecksetzen();
    this.padseite.zuruecksetzen();
    this.nachfrageAufheben();
    if (welche !== "eigene" && this.loeschenGefragt !== null) {
      this.loeschenGefragt = null;
      this.zeichneEigene();
    }
    // Tastaturbedienung: Fokus auf die aktuelle Kammer bzw. den ersten Knopf.
    const ziel =
      welche === "kammern"
        ? this.kammerliste.querySelector<HTMLButtonElement>("button.aktuell")
        : welche === "haupt"
          ? this.hauptseite.querySelector<HTMLButtonElement>("button")
          : welche === "eigene"
            ? this.eigenseite.querySelector<HTMLButtonElement>("button:not(:disabled)")
            : welche === "vorlagen"
              ? this.vorlagenseite.querySelector<HTMLButtonElement>("button")
              : welche === "tasten"
                ? this.tastenseite.erster
                : welche === "padbelegung"
                  ? this.padseite.erster
                  : null;
    ziel?.focus();
  }

  /** Liste der gelösten Kammern des Spiels als Vorlagen zeigen (F07-S07/AK1, AK3). */
  private zeigeVorlagen(): void {
    const eintraege = this.vorlagenQuelle();
    if (eintraege.length === 0) {
      const p = document.createElement("p");
      p.className = "eigene-leer";
      p.textContent = T.werkstatt.vorlage.leer;
      this.vorlagenliste.replaceChildren(p);
    } else
      this.vorlagenliste.replaceChildren(
        ...eintraege.map((e) => {
          const b = this.knopf("", "vorlage", () => this.beiVorlage(e.nr));
          b.dataset.nr = String(e.nr);
          const nr = document.createElement("span");
          nr.className = "kammer-nr";
          nr.textContent = String(e.nr + 1);
          const name = document.createElement("span");
          name.className = "kammer-name";
          name.textContent = e.name;
          b.append(nr, name);
          return b;
        }),
      );
    this.seite("vorlagen");
  }

  /** Zeigt „Zurück in die Werkstatt“ nur während der Probe. */
  setzeWerkstattProbe(an: boolean): void {
    this.werkstattKnopf.hidden = !an;
  }

  /** Wechselt im offenen Menü auf die eigenen Kammern (nach einer Lösung, F07-S01/AK3). */
  zeigeEigene(): void {
    this.seite("eigene");
  }

  /** Übernimmt Werte, die an anderer Stelle geändert wurden (Einstellungsfeld). */
  setzeWerte(w: Werte): void {
    this.werte = w;
    for (const k of SPIELER_EINSTELLUNGEN) this.zeigeWert(k);
  }

  /** Öffnet das Menü mit den aktuellen Werten des Spiels. */
  zeige(werte: Werte, hinweis?: string): void {
    this.werte = werte;
    for (const k of SPIELER_EINSTELLUNGEN) this.zeigeWert(k);
    this.hinweis.textContent = hinweis ?? "";
    this.hinweis.hidden = !hinweis;
    this.seite("haupt");
    this.element.hidden = false;
    // Fokus auf „Weiterspielen“, damit das Menü sofort per Tastatur bedienbar ist.
    this.element.querySelector<HTMLButtonElement>("button[data-aktion=weiter]")?.focus();
  }

  /** Wechselt im offenen Menü auf die Kammerauswahl (Spielende, F04-S05/AK2). */
  zeigeKammerauswahl(): void {
    this.seite("kammern");
  }

  verberge(): void {
    this.element.hidden = true;
    this.tastenseite.zuruecksetzen();
    this.padseite.zuruecksetzen();
  }

  get offen(): boolean {
    return !this.element.hidden;
  }

  /**
   * Taste am Gamepad (F01-S09/AK4); true, wenn das offene Menü sie
   * verarbeitet hat. Menü-Taste spielt weiter; B führt von einer Unterseite
   * zurück zur Hauptseite und von dort ins Spiel, wie ein Schließen des
   * Menüs. A und Richtungen bedienen die Knöpfe, Regler und Schalter.
   */
  gamepadTaste(t: Taste): boolean {
    if (!this.offen) return false;
    if (t === "menue" || (t === "b" && !this.hauptseite.hidden)) {
      gamepadBedienung(true);
      this.beiWeiter();
      return true;
    }
    if (t === "b") {
      gamepadBedienung(true);
      // Von einer Belegungsseite zurück in die Einstellungen, sonst zur Hauptseite.
      if (this.tastenseite.element.hidden && this.padseite.element.hidden)
        this.seite("haupt");
      else this.zurueckZuEinstellungen();
      return true;
    }
    return bedienen(this.element, t);
  }
}
