// Leuchtsteine und Sockel im Kammerformat (F06-S10/AK5, T136) und in der
// Lösbarkeitsprüfung (F06-S10/AK4, T137).
import { describe, expect, it } from "vitest";
import { v3 } from "../../src/physik/vektor";
import { erreichbarkeit } from "../../src/welt/erreichbarkeit";
import { leseKammer } from "../../src/welt/kammerformat";
import { alsWelt, SOCKEL_RADIUS } from "../../src/welt/testkammer";

type Roh = Record<string, unknown>;

function kammer(extra: Roh = {}) {
  return leseKammer(
    {
      name: "Steine",
      raum: [-8, 0, -8, 8, 6, 8],
      start: [0, 2, 6],
      hindernisse: [
        [-8, 0, -2.5, -1, 6, -1.5],
        [1, 0, -2.5, 8, 6, -1.5],
        [-1, 3, -2.5, 1, 6, -1.5],
      ],
      tore: [{ bereich: [-1, 0, -2.5, 1, 3, -1.5] }],
      steine: [
        [4, 1.5, 4],
        [4, 1.5, 1],
      ],
      sockel: [
        { mitte: [-4, 0.4, 4], tor: 0 },
        { mitte: [-4, 0.4, 0], richtung: [1, 0, 0] },
      ],
      muscheln: [{ auf: [-5, 0, -6] }, { auf: [5, 0, -6] }],
      ...extra,
    },
    "kammern/9-11-steine.json",
  );
}

describe("Leuchtsteine und Sockel im Kammerformat (F06-S10/AK5)", () => {
  it("liest Steine und Sockel; ein Sockel darf das einzige Mittel für ein Tor sein", () => {
    const k = kammer();
    expect(k.steine).toEqual([v3(4, 1.5, 4), v3(4, 1.5, 1)]);
    expect(k.sockel![0]).toEqual({ pos: v3(-4, 0.4, 4), tor: 0 });
    expect(k.sockel![1]!.richtung).toEqual(v3(1, 0, 0));
    // Sockel sind Körper hinter Muscheln, Schaltern und Spiegeln.
    expect(alsWelt(k).kugeln!.at(-1)).toEqual({
      mitte: v3(-4, 0.4, 0),
      radius: SOCKEL_RADIUS,
    });
  });

  it("meldet fehlerhafte Angaben mit Feld", () => {
    expect(() => kammer({ sockel: [{ mitte: [-4, 0.4, 4] }] })).toThrow(
      /sockel\[0\]: genau eines von „tor“ oder „richtung“/,
    );
    expect(() =>
      kammer({ sockel: [{ mitte: [-4, 0.4, 4], tor: 0, richtung: [1, 0, 0] }] }),
    ).toThrow(/genau eines/);
    expect(() => kammer({ sockel: [{ mitte: [-4, 0.4, 4], tor: 2 }] })).toThrow(
      /sockel\[0\]\.tor muss ein Torindex/,
    );
    expect(() => kammer({ steine: [] })).toThrow(
      /sockel brauchen mindestens einen stein/,
    );
    expect(() => kammer({ steine: [[9, 1, 0]] })).toThrow(
      /steine\[0\] liegt nicht im Raum/,
    );
    expect(() => kammer({ sockel: [] })).toThrow(
      /tore\[0\] hat keinen Schalter und kein Lichtauge oder Sockel/,
    );
    expect(() =>
      kammer({
        steine: [
          [4, 1.5, 4],
          [4, 1.5, 2],
          [4, 1.5, 0],
          [4, 4, 4],
          [4, 4, 1],
        ],
      }),
    ).toThrow(/höchstens 4 Steine und 4 Sockel/);
  });
});

describe("Umgebung von Stein und Sockel (F06-S10/AK5, T137)", () => {
  it("ein Stein steckt in nichts, berührt nichts und liegt nicht am Start", () => {
    expect(() => kammer({ steine: [[4, 1.5, -1.6]] })).toThrow(
      /steine\[0\] steckt in hindernisse\[1\]/,
    );
    expect(() => kammer({ steine: [[0, 1.5, -1.4]] })).toThrow(
      /steine\[0\] berührt tore\[0\]/,
    );
    expect(() => kammer({ steine: [[5, 0.6, -5.5]] })).toThrow(
      /steine\[0\] berührt muscheln\[1\]/,
    );
    expect(() =>
      kammer({
        steine: [
          [4, 1.5, 4],
          [4, 1.5, 4.4],
        ],
      }),
    ).toThrow(/steine\[0\] berührt steine\[1\]/);
    expect(() => kammer({ steine: [[0, 2, 5.3]] })).toThrow(
      /start liegt in Reichweite von steine\[0\]/,
    );
  });

  it("ANNAHME-STEIN-SOCKEL: ein Stein liegt mindestens 2,5 von jedem Sockel", () => {
    // Gegenbeispiel: Beim Einsetzen in sockel[0] läge der Stein in Reichweite,
    // die Perle nähme ihn sofort auf.
    expect(() => kammer({ steine: [[-4, 1.5, 2.5]] })).toThrow(
      /steine\[0\] zu nah an sockel\[0\] \(mindestens 2.5\)/,
    );
  });

  it("ein Sockel berührt keine Tore, Sockel, Spiegelscheiben und nicht den Start", () => {
    expect(() => kammer({ sockel: [{ mitte: [0, 1.5, -1.2], tor: 0 }] })).toThrow(
      /sockel\[0\] berührt tore\[0\]/,
    );
    expect(() =>
      kammer({
        sockel: [
          { mitte: [-4, 0.4, 4], tor: 0 },
          { mitte: [-4, 0.4, 4.8], richtung: [1, 0, 0] },
        ],
      }),
    ).toThrow(/sockel\[0\] berührt sockel\[1\]/);
    expect(() =>
      kammer({ spiegel: [{ mitte: [-4, 1.2, 0.5], normale: [1, 0, 0] }] }),
    ).toThrow(/sockel\[1\] berührt spiegel\[0\]/);
    expect(() => kammer({ sockel: [{ mitte: [0, 1.2, 6], tor: 0 }] })).toThrow(
      /start liegt in sockel\[0\]/,
    );
  });

  it("ANNAHME-LETZTE-BAHN: Steine und Sockel halten Auslöseabstand zu anderen Körpern (T152)", () => {
    // Gegenbeispiel: Auf der letzten Bahn zur Muschel nähme die Perle den Stein auf.
    expect(() => kammer({ steine: [[5, 1.5, -4.5]] })).toThrow(
      /steine\[0\] zu nah an muscheln\[1\] \(Auslöseabstand 1.7/,
    );
    expect(() =>
      kammer({
        sockel: [
          { mitte: [-4, 0.4, 4], tor: 0 },
          { mitte: [-4, 0.4, 2.2], richtung: [1, 0, 0] },
        ],
      }),
    ).toThrow(/sockel\[0\] zu nah an sockel\[1\] \(Auslöseabstand 1.9/);
  });

  it("Wände in Reichweite eines Steins oder Sockels sind nicht zu dünn (T152, Befund N2)", () => {
    const wand = (q: number[]) => [
      [-8, 0, -2.5, -1, 6, -1.5],
      [1, 0, -2.5, 8, 6, -1.5],
      [-1, 3, -2.5, 1, 6, -1.5],
      q,
    ];
    expect(() => kammer({ hindernisse: wand([3.5, 0, 4.5, 4.5, 3, 4.55]) })).toThrow(
      /steine\[0\]: hindernisse\[3\] in Reichweite nur 0.05 dick \(mindestens 0.1/,
    );
    expect(() => kammer({ hindernisse: wand([-5, 0, 4.6, -3, 2, 4.9]) })).toThrow(
      /sockel\[0\]: hindernisse\[3\] in Reichweite nur 0.30 dick \(mindestens 0.6/,
    );
    // Dick genug: angenommen.
    expect(() => kammer({ hindernisse: wand([-5, 0, 4.6, -3, 2, 5.3]) })).not.toThrow();
  });

  it("ANNAHME-STEIN-EINBAHN: keine Röhren und unüberwindbaren Strömungen mit Steinen", () => {
    expect(() => kammer({ roehren: [{ von: [-6, 4.5, 6], nach: [6, 4.5, 6] }] })).toThrow(
      /Leuchtsteine nicht mit Röhren oder unüberwindbaren Strömungen/,
    );
    expect(() =>
      kammer({
        stroemungen: [{ bereich: [-8, 0, 2, 8, 6, 3], richtung: [1, 0, 0], staerke: 60 }],
      }),
    ).toThrow(/Leuchtsteine nicht mit Röhren oder unüberwindbaren Strömungen/);
  });
});

describe("Lösbarkeit mit Leuchtsteinen (F06-S10/AK4, T137)", () => {
  it("Stein in den Torsockel: das Tor öffnet, alle Muscheln, Steine und Sockel erreichbar", () => {
    const e = erreichbarkeit(kammer());
    expect(e).toMatchObject({
      muscheln: [],
      offeneTore: [0],
      steine: [],
      sockel: [],
      aussperrungen: 0,
    });
  });

  it("ein Stein, zwei Sockel: der Lichtsockel zuerst sperrt aus", () => {
    const e = erreichbarkeit(kammer({ steine: [[4, 1.5, 4]] }));
    // Lösbar, wenn der Stein in den Torsockel kommt ...
    expect(e.muscheln).toEqual([]);
    expect(e.sockel).toEqual([]);
    // ... aber im Lichtsockel ist er verloren, das Tor bleibt für immer zu.
    expect(e.aussperrungen).toBeGreaterThan(0);
  });

  it("ein Stein nur hinter dem Tor, das er öffnen soll: unlösbar", () => {
    const e = erreichbarkeit(kammer({ steine: [[0, 1.5, -5]] }));
    expect(e).toMatchObject({
      muscheln: [0, 1],
      offeneTore: [],
      steine: [0],
      sockel: [0, 1],
    });
  });

  it("ein belegter Lichtsockel speist ein Lichtauge, das das Tor öffnet", () => {
    const e = erreichbarkeit(
      kammer({
        steine: [[4, 1.5, 4]],
        // Höhe 0,5 statt 0,4: Das Auge (0,45) ragte sonst in den Boden (T246).
        sockel: [{ mitte: [-4, 0.5, 0], richtung: [1, 0, 0] }],
        augen: [{ mitte: [5, 0.5, 0], tor: 0 }],
      }),
    );
    expect(e).toMatchObject({ muscheln: [], offeneTore: [0], aussperrungen: 0 });
  });

  /**
   * Erzwungenes Einsetzen: Von links nach rechts führt nur ein enger Tunnel
   * (Querschnitt eine Perle und 0,02) durch eine Trennwand. In seiner Wand
   * sitzt ein Lichtsockel, 1,03 von der Tunnelachse: Die Perle passt vorbei
   * (ab 1,0), berührt ihn aber (bis 1,06). Mit Stein setzt sie ihn dort ein, ob sie will oder
   * nicht, und hat für den Torsockel rechts keinen mehr.
   */
  function tunnel(sockelImTunnel: boolean) {
    return leseKammer(
      {
        name: "Tunnel",
        raum: [-8, 0, -8, 8, 6, 8],
        start: [-4, 2, 6],
        hindernisse: [
          [-8, 0, -2.5, 2, 6, -1.5],
          [4, 0, -2.5, 8, 6, -1.5],
          [2, 3, -2.5, 4, 6, -1.5],
          // Trennwand mit Tunnel um die Achse y 1,5, z 3,1 (auf dem Raster),
          // 0,01 Spiel je Seite gegen Rundung der Rasterkoordinaten.
          [-0.5, 0, -1.5, 0.5, 6, 2.59],
          [-0.5, 0, 3.61, 0.5, 6, 8],
          [-0.5, 0, 2.59, 0.5, 0.99, 3.61],
          [-0.5, 2.01, 2.59, 0.5, 6, 3.61],
        ],
        tore: [{ bereich: [2, 0, -2.5, 4, 3, -1.5] }],
        steine: [[-4, 1.5, 1]],
        sockel: [
          { mitte: [4, 0.4, 4], tor: 0 },
          {
            mitte: sockelImTunnel ? [0, 1.5, 4.13] : [-6, 0.4, 4],
            richtung: [-1, 0, 0],
          },
        ],
        muscheln: [{ auf: [-5, 0, -6] }, { auf: [5, 0, -6] }],
      },
      "kammern/9-12-tunnel.json",
    );
  }

  it("Sockel im engen Tunnel: Wer den Stein hindurchträgt, setzt ihn dort ein", () => {
    const e = erreichbarkeit(tunnel(true));
    expect(e).toMatchObject({ muscheln: [0, 1], offeneTore: [], sockel: [0] });
  });

  it("Gegenstück: Sockel abseits, der Stein kommt durch den Tunnel zum Torsockel", () => {
    const e = erreichbarkeit(tunnel(false));
    expect(e).toMatchObject({ muscheln: [], offeneTore: [0], sockel: [] });
    // Der Lichtsockel abseits kann den einzigen Stein trotzdem verschlucken.
    expect(e.aussperrungen).toBeGreaterThan(0);
  });
});

// Befund H1 der Zwischenprüfung Phase 10 (T169): Der Stein schwebt in einem
// Fenster einer dünnen Trennwand, aufnehmbar von beiden Seiten, für die Perle
// zu eng. Ein enger Gang verbindet die Hälften; Sockel M am Gangende der
// Startseite öffnet das Tor zu den Muscheln, Sockel K am anderen Ende ist ein
// Lichtsockel ohne Nutzen. Wer den Stein von der anderen Seite holt, muss auf
// dem Rückweg an K vorbei und verliert ihn dort: Aussperrung. Die frühere
// Prüfung wertete nur ein Feld je Auslösezone aus und meldete je nach
// Spiegelung „lösbar ohne Aussperrung“ oder „unlösbar“.
function fensterkammer(s: number) {
  const q = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => [
    Math.min(s * x0, s * x1),
    y0,
    z0,
    Math.max(s * x0, s * x1),
    y1,
    z1,
  ];
  const p = (x: number, y: number, z: number) => [s * x, y, z];
  return leseKammer(
    {
      name: "Fensterkammer",
      raum: [-10, 0, -6, 10, 6, 6],
      start: p(-4, 2, 0),
      hindernisse: [
        q(-0.2, 0, -6, 0.2, 6, -3.4),
        q(-0.2, 0, -2.6, 0.2, 6, 1),
        q(-0.2, 0, -3.4, 0.2, 1.6, -2.6),
        q(-0.2, 2.4, -3.4, 0.2, 6, -2.6),
        q(-2, 0, 1, 2, 1.57, 6),
        q(-2, 2.63, 1, 2, 6, 6),
        q(-2, 1.57, 1, 2, 2.63, 2.57),
        q(-2, 1.57, 3.63, 2, 2.63, 6),
        q(-7, 0, -6, -6.4, 6, -1),
        q(-7, 0, 1, -6.4, 6, 6),
        q(-7, 3, -1, -6.4, 6, 1),
      ],
      tore: [{ bereich: q(-7, 0, -1, -6.4, 3, 1) }],
      steine: [p(0, 2, -3)],
      sockel: [
        { mitte: p(-1.3, 2.1, 2.08), tor: 0 },
        { mitte: p(1.3, 2.1, 2.08), richtung: [0, 0, -1] },
      ],
      muscheln: [{ auf: p(-9, 0, -4) }, { auf: p(-9, 0, 4) }],
    },
    "kammern/9-12-fenster.json",
  );
}

// Befund H1 der Nachprüfung Phase 10 (T176), Kammer des Prüfers: Die Perle
// startet in einem engen Rohr auf dem Strahl einer Leuchtqualle und hält ihn
// dort immer auf; am Rohrende liegt Stein 0. Erst nach dem Aufnehmen kann sie
// neben dem Strahl stehen, das Auge öffnet Tor 0, solange sie den Stein trägt.
// Hinter Tor 0 steht ein nutzloser Lichtsockel K; wer den Stein dort einsetzt,
// kann Sockel M (Tor 1 zu den Muscheln und zu Stein 1) nie belegen. Die
// frühere Prüfung rechnete nach dem Aufnehmen das Licht nicht neu und
// meldete „lösbar ohne Aussperrung“.
function strahlgang(mitK: boolean) {
  const w = 0.58;
  const y0 = 2.1;
  const z0 = -0.1;
  return leseKammer(
    {
      name: "Strahlgang",
      raum: [-10, 0, -6, 10, 6, 6],
      start: [-6.5, y0, z0],
      hindernisse: [
        [-8.4, 0, -6, -3, y0 - w, 6],
        [-8.4, y0 + w, -6, -3, 6, 6],
        [-8.4, y0 - w, -6, -3, y0 + w, z0 - w],
        [-8.4, y0 - w, z0 + w, -3, y0 + w, 6],
        [-8.4, y0 - w, z0 - w, -8.0, y0 - 0.2, z0 + w],
        [-8.4, y0 + 0.2, z0 - w, -8.0, y0 + w, z0 + w],
        [-8.4, y0 - 0.2, z0 - w, -8.0, y0 + 0.2, z0 - 0.2],
        [-8.4, y0 - 0.2, z0 + 0.2, -8.0, y0 + 0.2, z0 + w],
        [-3, 0, 2.6, 4, 6, 3.0],
        [6, 0, 2.6, 10, 6, 3.0],
        [-3, 0, -3.0, 4, 6, -2.6],
        [6, 0, -3.0, 10, 6, -2.6],
      ],
      tore: [{ bereich: [4, 0, -3.0, 6, 6, -2.6] }, { bereich: [4, 0, 2.6, 6, 6, 3.0] }],
      licht: [{ quelle: [-9.2, y0, z0], richtung: [1, 0, 0] }],
      augen: [{ mitte: [9, y0, z0], tor: 0 }],
      steine: [
        [-3.6, y0, z0],
        [5, 2, 5],
      ],
      sockel: [
        { mitte: [0, 1.5, 1.0], tor: 1 },
        ...(mitK ? [{ mitte: [5, 1.5, -4.5], richtung: [0, 1, 0] }] : []),
      ],
      muscheln: [{ auf: [3, 0, 4.5] }, { auf: [7, 0, 4.5] }],
    },
    "kammern/9-13-strahlgang.json",
  );
}

describe("Licht nach dem Aufnehmen eines Steins (T176, Befund H1 Nachprüfung Phase 10)", () => {
  it("mit nutzlosem Sockel hinter dem Lichttor: lösbar, aber Aussperrung gemeldet", () => {
    const e = erreichbarkeit(strahlgang(true));
    expect(e.muscheln).toEqual([]);
    expect(e.aussperrungen).toBeGreaterThan(0);
  });

  it("Gegenprobe ohne diesen Sockel: lösbar ohne Aussperrung", () => {
    const e = erreichbarkeit(strahlgang(false));
    expect(e.muscheln).toEqual([]);
    expect(e.aussperrungen).toBe(0);
  });
});

// Befund N1 der Nachprüfung Phase 10 (T177): die Sockelhälfte von T169. Der
// Sockel sitzt im Fenster der Trennwand, berührbar von beiden Seiten, für die
// Perle zu eng. Stein F liegt mitten im engen Gang zwischen den Hälften. Wer
// Stein G trägt, fährt an F vorbei; nach dem Einsetzen in den Sockel sperrt
// die Zone um F den Gang, und die Seite des Einsetzens bestimmt den
// Folgebereich. Zustände: Anfang, G getragen, F getragen, eingesetzt von
// links, eingesetzt von rechts, F eingesetzt mit G frei, beide verbraucht.
// Eine Prüfung mit nur einem Feld je Sockel kennt eine der beiden Seiten
// nicht und zählt sechs. Am Urteil ändert das hier nichts: Beide Seiten
// führen über das Aufnehmen von F in denselben Zustand. Ein Fall, in dem die
// Seite das Urteil ändert, ließ sich nicht finden (T177, Ergebnis).
function sockelfenster(s: number) {
  const q = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => [
    Math.min(s * x0, s * x1),
    y0,
    z0,
    Math.max(s * x0, s * x1),
    y1,
    z1,
  ];
  const p = (x: number, y: number, z: number) => [s * x, y, z];
  return leseKammer(
    {
      name: "Sockelfenster",
      raum: [-10, 0, -6, 10, 6, 6],
      start: p(-4, 2, 0),
      hindernisse: [
        q(-0.3, 0, -6, 0.3, 6, -3.6),
        q(-0.3, 0, -2.4, 0.3, 6, 1),
        q(-0.3, 0, -3.6, 0.3, 1.4, -2.4),
        q(-0.3, 2.6, -3.6, 0.3, 6, -2.4),
        q(-2, 0, 1, 2, 1.57, 6),
        q(-2, 2.63, 1, 2, 6, 6),
        q(-2, 1.57, 1, 2, 2.63, 2.57),
        q(-2, 1.57, 3.63, 2, 2.63, 6),
        q(-7, 0, -6, -6.4, 6, -1),
        q(-7, 0, 1, -6.4, 6, 6),
        q(-7, 3, -1, -6.4, 6, 1),
      ],
      tore: [{ bereich: q(-7, 0, -1, -6.4, 3, 1) }],
      steine: [p(-4, 2, -3), p(0, 2.1, 3.1)],
      sockel: [{ mitte: p(0, 2, -3), tor: 0 }],
      muscheln: [{ auf: p(-9, 0, -4) }, { auf: p(-9, 0, 4) }],
    },
    "kammern/9-14-sockelfenster.json",
  );
}

describe("Sockel von zwei Seiten berührbar (T177, Befund N1 Nachprüfung Phase 10)", () => {
  for (const s of [1, -1]) {
    it(`${s === 1 ? "Original" : "Spiegelbild"}: beide Seiten des Einsetzens werden verfolgt`, () => {
      const e = erreichbarkeit(sockelfenster(s));
      expect(e.muscheln).toEqual([]);
      expect(e.aussperrungen).toBe(0);
      expect(e.sockel).toEqual([]);
      expect(e.zustaende).toBe(7);
    });
  }
});

describe("Stein von zwei Seiten aufnehmbar (T169, Befund H1 Zwischenprüfung Phase 10)", () => {
  for (const s of [1, -1]) {
    it(`${s === 1 ? "Original" : "Spiegelbild"}: lösbar, aber mit Aussperrung über Sockel K`, () => {
      const e = erreichbarkeit(fensterkammer(s));
      // Felder des Ergebnisses: was fehlt. Alle Muscheln erreichbar, kein Sockel unbelegbar.
      expect(e.muscheln).toEqual([]);
      expect(e.aussperrungen).toBeGreaterThan(0);
      expect(e.sockel).toEqual([]);
    });
  }
});
