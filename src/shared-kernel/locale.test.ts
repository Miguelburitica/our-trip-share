import { describe, expect, it } from "vitest";
import { negotiateLocale } from "./locale";

describe("negotiateLocale", () => {
  it("lets the selector's cookie win", () => {
    expect(negotiateLocale("en", "es-CO,es;q=0.9")).toBe("en");
    expect(negotiateLocale("es", "en-US")).toBe("es");
  });

  it("falls back to the first language we speak in Accept-Language", () => {
    expect(negotiateLocale(undefined, "en-GB,en;q=0.9")).toBe("en");
    expect(negotiateLocale(null, "fr-FR,fr;q=0.9,en;q=0.8,es;q=0.7")).toBe("en");
    expect(negotiateLocale(undefined, "es;q=0.5,en;q=0.9")).toBe("en");
    expect(negotiateLocale("de", "es-CO")).toBe("es");
  });

  it("speaks Spanish when nothing matches", () => {
    expect(negotiateLocale(undefined, undefined)).toBe("es");
    expect(negotiateLocale(undefined, "fr,de")).toBe("es");
    expect(negotiateLocale(undefined, "*")).toBe("es");
  });
});
