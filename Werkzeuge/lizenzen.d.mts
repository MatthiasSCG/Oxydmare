// Typen für Werkzeuge/lizenzen.mjs (Verwendung in vite.config.ts).
export declare const ERLAUBT: string[];
export declare function laufzeitPakete(): {
  name: string;
  version: string;
  lizenz: string;
  text: string | null;
}[];
export declare function lizenzKommentar(): string;
