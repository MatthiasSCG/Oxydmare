// Kammer des Spiels als Vorlage (F07-S07, T237).
//
// Aus einer gelösten Kammer des Spiels entsteht eine eigene Kammer mit dem
// Zusatz „Abwandlung“ im Namen. Die Kammer des Spiels bleibt unverändert
// (AK2): Ihre Rohdaten werden kopiert, nie verändert. Ungelöste Kammern
// stehen nicht zur Wahl, damit die Vorlage keine Lösung vorwegnimmt (AK3).

import { T } from "../texte";
import { formatiereKammer, GRENZEN } from "./kammertext";

/** Name der Abwandlung, innerhalb der Namensgrenze (Zeichen, nicht Bytes). */
export function abwandlungsname(name: string): string {
  const zusatz = T.werkstatt.vorlage.zusatz;
  const platz = GRENZEN.nameZeichen - [...zusatz].length;
  const kurz = [...name].slice(0, Math.max(platz, 0)).join("").trimEnd();
  return `${kurz}${zusatz}`.trimStart();
}

/** Text der neuen eigenen Kammer aus den Rohdaten einer Kammer des Spiels. */
export function vorlageText(roh: unknown, name: string): string {
  const kopie = structuredClone(roh) as Record<string, unknown>;
  kopie.name = abwandlungsname(name);
  return formatiereKammer(kopie);
}

/** Kammern, die als Vorlage zur Wahl stehen: nur gelöste, in der Folge des Spiels. */
export function vorlagen(
  namen: readonly string[],
  kennungen: readonly string[],
  geloest: readonly string[],
): { nr: number; name: string }[] {
  return namen
    .map((name, nr) => ({ nr, name }))
    .filter(({ nr }) => geloest.includes(kennungen[nr]!));
}
