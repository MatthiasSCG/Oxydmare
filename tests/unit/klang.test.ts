import { afterEach, describe, expect, it, vi } from "vitest";
import { Klang } from "../../src/klang";

/** Nachbildung des Audio-Kontexts: zählt erzeugte Töne. */
function attrappe() {
  const knoten = () => {
    const k = {
      connect: () => k,
      start: vi.fn(),
      stop: vi.fn(),
      type: "",
      frequency: {
        value: 0,
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      detune: { value: 0 },
      loop: false,
      buffer: null as unknown,
      gain: {
        value: 1,
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        setTargetAtTime: vi.fn(),
      },
    };
    return k;
  };
  const kontext = {
    state: "running",
    currentTime: 0,
    destination: {},
    resume: () => Promise.resolve(),
    createOscillator: vi.fn(knoten),
    createBiquadFilter: vi.fn(knoten),
    createGain: vi.fn(knoten),
    createBufferSource: vi.fn(knoten),
    sampleRate: 8000,
    createBuffer: (_k: number, laenge: number) => {
      const daten = new Float32Array(laenge);
      return { getChannelData: () => daten };
    },
  };
  return kontext;
}

describe("Aufprallton (F01-S06/AK4)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("erzeugt nach der Aktivierung einen Ton je Aufprall, nicht öfter als alle 60 ms", () => {
    const k = attrappe();
    vi.stubGlobal(
      "AudioContext",
      vi.fn(function () {
        return k;
      }),
    );
    const klang = new Klang();
    klang.aufprall(0.5);
    expect(k.createOscillator).not.toHaveBeenCalled(); // noch nicht aktiviert
    klang.aktivieren();
    // Töne des Hintergrundklangs nicht mitzählen
    k.createOscillator.mockClear();
    klang.aufprall(0.5);
    klang.aufprall(0.5); // zu kurz danach
    expect(k.createOscillator).toHaveBeenCalledTimes(1);
    k.currentTime = 0.1;
    klang.aufprall(1);
    expect(k.createOscillator).toHaveBeenCalledTimes(2);
  });

  it("bleibt still, wenn der Browser keinen Audio-Kontext erlaubt", () => {
    vi.stubGlobal(
      "AudioContext",
      vi.fn(function () {
        throw new Error("nicht erlaubt");
      }),
    );
    const klang = new Klang();
    expect(() => {
      klang.aktivieren();
      klang.aufprall(1);
    }).not.toThrow();
  });
});

describe("Klänge der Atemmuscheln (F02-S01/AK3)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("jede Klangart erzeugt Töne und wird protokolliert", () => {
    const k = attrappe();
    vi.stubGlobal(
      "AudioContext",
      vi.fn(function () {
        return k;
      }),
    );
    const klang = new Klang();
    klang.aktivieren();
    // Töne des Hintergrundklangs nicht mitzählen
    k.createOscillator.mockClear();
    klang.muschel(3);
    klang.fehlgriff();
    klang.paar(3);
    klang.geloest();
    expect(klang.protokoll).toEqual(["muschel", "fehlgriff", "paar", "geloest"]);
    // Glocke 2, Fehlgriff 1, Paar 3, gelöst 4 Töne
    expect(k.createOscillator).toHaveBeenCalledTimes(10);
  });

  it("ohne aktivierten Klang wird protokolliert, aber nichts erzeugt", () => {
    const klang = new Klang();
    klang.muschel(0);
    expect(klang.protokoll).toEqual(["muschel"]);
  });
});

describe("Klangwelt (F03-S03)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("AK1: nach der Aktivierung läuft ein Hintergrundklang", () => {
    const k = attrappe();
    vi.stubGlobal(
      "AudioContext",
      vi.fn(function () {
        return k;
      }),
    );
    new Klang().aktivieren();
    expect(k.createOscillator).toHaveBeenCalled();
    expect(k.createBufferSource).toHaveBeenCalled();
  });

  it("AK3: Lautstärke regelt Effekte und Hintergrund, Klang aus schaltet alles stumm", async () => {
    const { verstaerkung } = await import("../../src/klang");
    expect(verstaerkung({ gesamt: 0.5, musik: 0.4, aus: false })).toEqual({
      effekte: 0.5,
      musik: 0.2,
    });
    expect(verstaerkung({ gesamt: 1, musik: 1, aus: true })).toEqual({
      effekte: 0,
      musik: 0,
    });
    expect(verstaerkung({ gesamt: 2, musik: -1, aus: false })).toEqual({
      effekte: 1,
      musik: 0,
    });
  });

  it("scheitert der Hintergrundklang, bleiben die Effektklänge hörbar", () => {
    const k = attrappe();
    (k as unknown as { createBuffer: () => never }).createBuffer = () => {
      throw new Error("nicht unterstützt");
    };
    vi.stubGlobal(
      "AudioContext",
      vi.fn(function () {
        return k;
      }),
    );
    const klang = new Klang();
    klang.aktivieren();
    k.createOscillator.mockClear();
    klang.muschel(1);
    expect(k.createOscillator).toHaveBeenCalled();
  });
});

describe("Lautstärkeregler (Befunde M3, N1, N7 der Prüfung Phase 3)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Lautstärkeknoten in Erzeugungsreihenfolge: [Effekte, Hintergrund, …]. */
  function regler(k: ReturnType<typeof attrappe>) {
    return k.createGain.mock.results.map(
      (r) =>
        r.value as { gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> } },
    );
  }

  function mitKontext(anpassen?: (k: ReturnType<typeof attrappe>) => void) {
    const k = attrappe();
    anpassen?.(k);
    vi.stubGlobal(
      "AudioContext",
      vi.fn(function () {
        return k;
      }),
    );
    return k;
  }

  it("N1: gespeichertes „Klang aus“ gilt sofort beim Start, ohne Anklingen", () => {
    const k = mitKontext();
    const klang = new Klang();
    klang.setzePegel({ gesamt: 0.8, musik: 0.5, aus: true });
    klang.aktivieren();
    const [effekte, flaeche] = regler(k);
    expect(effekte!.gain.value).toBe(0);
    expect(flaeche!.gain.value).toBe(0);
  });

  it("N7: Lautstärke wird tatsächlich an die Regler übergeben", () => {
    const k = mitKontext();
    const klang = new Klang();
    klang.aktivieren();
    klang.setzePegel({ gesamt: 0.5, musik: 0.4, aus: false });
    const [effekte, flaeche] = regler(k);
    expect(effekte!.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.5, 0, 0.05);
    expect(flaeche!.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.2, 0, 0.3);
  });

  it("M3: scheitert der Hintergrundklang, wirken Lautstärke und „Klang aus“ weiter", () => {
    const k = mitKontext((k) => {
      (k as unknown as { createBuffer: () => never }).createBuffer = () => {
        throw new Error("nicht unterstützt");
      };
    });
    const klang = new Klang();
    klang.aktivieren();
    klang.setzePegel({ gesamt: 0.8, musik: 0.5, aus: true });
    const [effekte, flaeche] = regler(k);
    expect(effekte!.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.05);
    expect(flaeche!.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, 0.3);
  });
});
