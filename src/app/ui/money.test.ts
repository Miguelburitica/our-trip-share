import { describe, expect, it } from "vitest";
import { amountInput, dayLabel, fmt, parseAmount, parseRate, rateInput, rateShort } from "./money";

describe("money on screen", () => {
  it("shows pesos the Colombian way in Spanish and the US way in English", () => {
    expect(fmt(184_000, "COP")).toBe("$184.000");
    expect(fmt(184_000, "COP", "es")).toBe("$184.000");
    expect(fmt(184_000, "COP", "en")).toBe("$184,000");
    expect(fmt(-1_250_050, "USD", "es")).toBe("−US$12.500,50");
    expect(fmt(1_250_050, "USD", "en")).toBe("US$12,500.50");
    expect(fmt(5_950, "DOP", "en")).toBe("RD$59.50");
  });

  it("names days in each language", () => {
    expect(dayLabel("2026-11-30T15:00:00Z", "es")).toBe("Lunes 30");
    expect(dayLabel("2026-11-30T15:00:00Z", "en")).toBe("Monday, Nov 30");
  });
});

describe("amount fields", () => {
  it("reads pesos with or without thousands dots", () => {
    expect(parseAmount("30.000", "COP")).toBe(30_000);
    expect(parseAmount("30000", "COP")).toBe(30_000);
    expect(parseAmount("", "COP")).toBeNull();
    expect(amountInput(30_000, "COP")).toBe("30.000");
  });

  it("reads decimals for currencies with cents", () => {
    expect(parseAmount("12,5", "USD")).toBe(1250);
    expect(parseAmount("12.05", "USD")).toBe(1205);
    expect(parseAmount("abc", "USD")).toBeNull();
    expect(amountInput(1250, "USD")).toBe("12.50");
  });

  it("reads English amounts: commas group thousands", () => {
    expect(parseAmount("30,000", "COP", "en")).toBe(30_000);
    expect(amountInput(30_000, "COP", "en")).toBe("30,000");
    expect(parseAmount("1,250.50", "USD", "en")).toBe(125_050);
    expect(parseAmount("1,250", "USD", "en")).toBe(125_000);
    expect(parseAmount("12.5", "USD", "en")).toBe(1250);
    expect(parseAmount("12,50", "USD", "en")).toBe(1250);
    expect(parseAmount("1,2,3", "USD", "en")).toBeNull();
  });
});

describe("Typed exchange rates", () => {
  it("reads Colombian number style: dots group thousands, comma for decimals", () => {
    expect(parseRate("3.900")).toBe("3900");
    expect(parseRate("3900")).toBe("3900");
    expect(parseRate("59,5")).toBe("59.5");
    expect(parseRate("4.215,75")).toBe("4215.75");
    expect(parseRate(" 0,0167 ")).toBe("0.0167");
    expect(parseRate("59,50")).toBe("59.5");
  });

  it("rejects what isn't a rate", () => {
    for (const bad of ["", "0", "0,00", "abc", "3.90", "-5", "1,2,3", "39.00.0"]) expect(parseRate(bad)).toBeNull();
  });

  it("reads English number style: commas group thousands, dot for decimals", () => {
    expect(parseRate("3,900", "en")).toBe("3900");
    expect(parseRate("3900", "en")).toBe("3900");
    expect(parseRate("59.5", "en")).toBe("59.5");
    expect(parseRate("4,215.75", "en")).toBe("4215.75");
    expect(parseRate(" 0.0167 ", "en")).toBe("0.0167");
    expect(parseRate("3.900", "en")).toBe("3.9");
    for (const bad of ["", "0", "0.00", "abc", "3,90", "-5", "1.2.3", "39,00,0"]) expect(parseRate(bad, "en")).toBeNull();
  });

  it("writes a rate back the way it's typed", () => {
    expect(rateInput("3900")).toBe("3.900");
    expect(rateInput("59.5")).toBe("59,5");
    expect(rateShort("59.05285402")).toBe("59,05");
    expect(rateShort("3900")).toBe("3.900");
    expect(rateShort("0.016718544")).toBe("0,0167");
    expect(rateInput("3900", "en")).toBe("3,900");
    expect(rateInput("59.5", "en")).toBe("59.5");
    expect(rateShort("59.05285402", "en")).toBe("59.05");
    expect(rateShort("3900", "en")).toBe("3,900");
  });
});
