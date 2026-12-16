import { describe, expect, it } from "vitest";
import {
  DEFINITIONEN,
  SPEICHERSCHLUESSEL,
  alsText,
  ausText,
  laden,
  speichern,
  standardwerte,
  uebernimm,
} from "../../src/einstellungen";

/** Einfacher Speicher wie localStorage. */
function speicher() {
  const daten = new Map<string, string>();
  return {
    daten,
    getItem: (k: string) => daten.get(k) ?? null,
    setItem: (k: string, v: string) => void daten.set(k, v),
  };
}

describe("Einstellungen (F01-S07, F01-S08)", () => {
  it("Standardwerte liegen innerhalb ihrer Grenzen und auf dem Raster", () => {
    for (const [k, d] of Object.entries(DEFINITIONEN)) {
      if (d.art !== "zahl") continue;
      expect(d.standard, k).toBeGreaterThanOrEqual(d.min);
      expect(d.standard, k).toBeLessThanOrEqual(d.max);
      const schritte = (d.standard - d.min) / d.schritt;
      expect(Math.abs(schritte - Math.round(schritte)), k).toBeLessThan(1e-6);
    }
  });

  it("F01-S07/AK1: enthält Regler für Empfindlichkeit, Beschleunigung, Widerstand, Abprall und Kamera", () => {
    const k = Object.keys(DEFINITIONEN);
    for (const pflicht of [
      "empfindlichkeit",
      "beschleunigung",
      "widerstand",
      "abprall",
      "kameraAbstand",
      "kameraNachlauf",
    ]) {
      expect(k).toContain(pflicht);
    }
  });

  it("begrenzt Werte auf ihren Bereich und verwirft Unbekanntes", () => {
    const w = uebernimm(standardwerte(), {
      widerstand: 99,
      abprall: -1,
      kameraFolgt: true,
      unbekannt: 5,
      empfindlichkeit: "hoch",
    });
    expect(w.widerstand).toBe(DEFINITIONEN.widerstand.max);
    expect(w.abprall).toBe(0);
    expect(w.kameraFolgt).toBe(true);
    expect(w.empfindlichkeit).toBe(DEFINITIONEN.empfindlichkeit.standard);
    expect("unbekannt" in w).toBe(false);
  });

  it("F01-S07/AK4, F01-S08/AK3: Werte überstehen Speichern und Laden", () => {
    const s = speicher();
    const w = { ...standardwerte(), widerstand: 2.5, achseUmkehren: true };
    speichern(s, w);
    expect(laden(s)).toEqual(w);
    // Gespeichert werden nur Abweichungen vom Standard.
    expect(JSON.parse(s.daten.get(SPEICHERSCHLUESSEL)!)).toEqual({
      widerstand: 2.5,
      achseUmkehren: true,
    });
  });

  it("F01-S07/AK4: Zurücksetzen auf Standard", () => {
    const s = speicher();
    speichern(s, { ...standardwerte(), abprall: 0.9 });
    speichern(s, standardwerte());
    expect(laden(s)).toEqual(standardwerte());
  });

  it("verkraftet fehlenden, kaputten oder gesperrten Speicher", () => {
    expect(laden(null)).toEqual(standardwerte());
    const s = speicher();
    s.setItem(SPEICHERSCHLUESSEL, "{kaputt");
    expect(laden(s)).toEqual(standardwerte());
    const gesperrt = {
      getItem: () => {
        throw new Error("gesperrt");
      },
    };
    expect(laden(gesperrt)).toEqual(standardwerte());
  });

  it("F01-S07/AK3: Textausgabe nennt jeden Wert und markiert Änderungen", () => {
    const w = { ...standardwerte(), widerstand: 2, kameraFolgt: true };
    const text = alsText(w, "0.1.0", "2026-11-20");
    expect(text).toContain("Version 0.1.0");
    expect(text).toMatch(/^widerstand = 2 .*Wasserwiderstand.*\(geändert\)$/m);
    expect(text).toMatch(/^kameraFolgt = ja .*\(geändert\)$/m);
    expect(text).toMatch(/^abprall = 0\.45 /m);
    expect(text).not.toMatch(/^abprall = .*geändert/m);
    expect(text.split("\n")).toHaveLength(1 + Object.keys(DEFINITIONEN).length);
  });

  it("Text aus einer Rückmeldung lässt sich wieder einlesen", () => {
    const w = {
      ...standardwerte(),
      widerstand: 2,
      kameraFolgt: true,
      empfindlichkeit: 0.05,
    };
    expect(ausText(alsText(w, "0.1.0", "2026-11-20"))).toEqual(w);
    // Auch mit Komma als Dezimaltrennzeichen und ohne Kommentar
    expect(ausText("widerstand = 1,5").widerstand).toBe(1.5);
  });
});

describe("Grafikqualität (F05-S02/AK3)", () => {
  it("niedrigere Stufen sparen Bildpunkte und Teilchen", async () => {
    const { qualitaet } = await import("../../src/einstellungen");
    const [n, m, h] = [1, 2, 3].map(qualitaet);
    expect(n!.pixelfaktor).toBeLessThan(m!.pixelfaktor);
    expect(m!.pixelfaktor).toBeLessThan(h!.pixelfaktor);
    expect(n!.teilchen).toBeLessThan(m!.teilchen);
    expect(m!.teilchen).toBeLessThan(h!.teilchen);
    expect(n!.schimmer).toBe(false);
    expect(h!.schimmer).toBe(true);
  });
});

describe("Reduzierte Bewegung als Standard (F05-S05/AK1, T159)", () => {
  it("ruhige Kamera ist Standard; eine eigene Wahl dagegen wird gespeichert und gilt", async () => {
    const { setzeBewegungsarm } = await import("../../src/einstellungen");
    const ablage = new Map<string, string>();
    const speicher = {
      getItem: (k: string) => ablage.get(k) ?? null,
      setItem: (k: string, v: string) => void ablage.set(k, v),
    };
    try {
      setzeBewegungsarm(true);
      expect(standardwerte().ruhigeKamera).toBe(true);
      expect(laden(speicher).ruhigeKamera).toBe(true);
      // Der Spieler schaltet sie aus: Das ist jetzt eine Abweichung und bleibt.
      speichern(speicher, { ...standardwerte(), ruhigeKamera: false });
      expect(JSON.parse(ablage.get(SPEICHERSCHLUESSEL)!)).toEqual({
        ruhigeKamera: false,
      });
      expect(laden(speicher).ruhigeKamera).toBe(false);
    } finally {
      setzeBewegungsarm(false);
    }
    expect(standardwerte().ruhigeKamera).toBe(false);
  });

  it("die eigene Wahl bleibt, wenn das System zwischendurch wechselt (T171, Befund N1)", async () => {
    const { setzeBewegungsarm } = await import("../../src/einstellungen");
    const ablage = new Map<string, string>();
    const speicher = {
      getItem: (k: string) => ablage.get(k) ?? null,
      setItem: (k: string, v: string) => void ablage.set(k, v),
    };
    try {
      // Bei reduzierter Bewegung schaltet der Spieler die ruhige Kamera aus.
      setzeBewegungsarm(true);
      speichern(speicher, { ...laden(speicher), ruhigeKamera: false });
      // Später verzichtet das System darauf; der Spieler ändert etwas anderes.
      setzeBewegungsarm(false);
      speichern(speicher, { ...laden(speicher), abprall: 0.9 });
      expect(JSON.parse(ablage.get(SPEICHERSCHLUESSEL)!)).toEqual({
        ruhigeKamera: false,
        abprall: 0.9,
      });
      // Wünscht das System wieder reduzierte Bewegung, gilt seine Wahl.
      setzeBewegungsarm(true);
      expect(laden(speicher).ruhigeKamera).toBe(false);
      // Zurücksetzen gibt die Wahl wieder an das System ab.
      speichern(speicher, standardwerte(), true);
      expect(JSON.parse(ablage.get(SPEICHERSCHLUESSEL)!)).toEqual({});
      expect(laden(speicher).ruhigeKamera).toBe(true);
      // Stellt der Spieler den Standard selbst wieder her, bleibt das seine
      // Wahl (T176, Befund N2 der Nachprüfung): ein- und wieder ausgeschaltet
      // gilt auch dann, wenn das System später etwas anderes wünscht.
      speichern(speicher, { ...laden(speicher), ruhigeKamera: false });
      speichern(speicher, { ...laden(speicher), ruhigeKamera: true });
      expect(JSON.parse(ablage.get(SPEICHERSCHLUESSEL)!)).toEqual({
        ruhigeKamera: true,
      });
      setzeBewegungsarm(false);
      expect(laden(speicher).ruhigeKamera).toBe(true);
    } finally {
      setzeBewegungsarm(false);
    }
  });
});
