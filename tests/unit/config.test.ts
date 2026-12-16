import { describe, expect, it } from "vitest";
import { SPIELNAME, VERSION } from "../../src/config";

describe("Konfiguration", () => {
  it("führt den Spielnamen an genau einer Stelle", () => {
    expect(SPIELNAME).toBe("Oxydmare");
  });

  it("stimmt in der Version mit package.json überein", async () => {
    const paket = await import("../../package.json");
    expect(VERSION).toBe(paket.version);
  });
});
