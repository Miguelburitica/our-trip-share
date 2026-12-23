import { CURRENCIES, isCurrencyCode } from "@/shared-kernel/money/currency";
import { formatMoney } from "@/shared-kernel/money/money";
import { DEFAULT_LOCALE, intlLocale, type Locale } from "@/shared-kernel/locale";

/**
 * Money and number helpers for screens. Every one takes the reader's locale: Spanish reads and
 * types numbers the Colombian way ("$184.000", "3.900", "59,5"), English the US way ("$184,000",
 * "3,900", "59.5"). Screens use them through `useI18n()` / `getI18n()`, which bind the locale.
 */

/** "$184.000" for COP in Spanish, "$184,000" in English; plain numbers for unknown codes. */
export function fmt(units: number, currency: string, locale: Locale = DEFAULT_LOCALE): string {
  return isCurrencyCode(currency) ? formatMoney(units, currency, intlLocale(locale)) : String(units);
}

const exponentOf = (currency: string) => (isCurrencyCode(currency) ? CURRENCIES[currency].exponent : 0);

/**
 * What a person typed in an amount field → stored units, or null. Currencies without cents keep
 * only the digits ("30.000" or "30,000" COP is 30000). With cents, Spanish takes either mark as the
 * decimal ("12,5"); English groups with commas ("1,250.50") and still reads "12,50" as cents.
 */
export function parseAmount(text: string, currency: string, locale: Locale = DEFAULT_LOCALE): number | null {
  const exp = exponentOf(currency);
  if (exp === 0) {
    const digits = text.replace(/\D/g, "");
    return digits ? Number(digits) : null;
  }
  let t = text.replace(/\s/g, "");
  if (locale === "en") {
    if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replace(/,/g, "");
    else if (/^\d*,\d{1,2}$/.test(t)) t = t.replace(",", ".");
  }
  const m = /^(\d*)(?:[.,](\d*))?$/.exec(t);
  if (!m || (!m[1] && !m[2])) return null;
  return Number(m[1] || "0") * 10 ** exp + Number((m[2] ?? "").padEnd(exp, "0").slice(0, exp) || "0");
}

/**
 * A typed rate ("1 USD = …") → a plain decimal string ("3900", "59.5"), or null.
 * Spanish (Colombia): dots group thousands, the comma is the decimal mark ("3.900", "59,5").
 * English: commas group thousands, the dot is the decimal mark ("3,900", "59.5").
 */
export function parseRate(text: string, locale: Locale = DEFAULT_LOCALE): string | null {
  const t = text.replace(/\s/g, "");
  const [group, decimal] = locale === "en" ? [",", "."] : [".", ","];
  const g = `\\${group}`;
  const d = `\\${decimal}`;
  if (!new RegExp(`^\\d{1,3}(${g}\\d{3})*(${d}\\d+)?$|^\\d+(${d}\\d+)?$`).test(t)) return null;
  const [whole, fraction = ""] = t.split(group).join("").split(decimal);
  const trimmed = fraction.replace(/0+$/, "");
  if (trimmed.length > 8 || /^0+$/.test(whole + trimmed)) return null;
  return trimmed ? `${Number(whole)}.${trimmed}` : String(Number(whole));
}

/** "3900" → "3.900" / "3,900"; "59.5" → "59,5" / "59.5" (how the person would type it back). */
export function rateInput(rate: string, locale: Locale = DEFAULT_LOCALE): string {
  const [whole, fraction] = rate.split(".");
  return Number(whole).toLocaleString(intlLocale(locale)) + (fraction ? `${locale === "en" ? "." : ","}${fraction}` : "");
}

/** A rate to read, not to type: "59,05" / "59.05" (or "0,0167" below 1). */
export function rateShort(rate: string, locale: Locale = DEFAULT_LOCALE): string {
  const n = Number(rate);
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: n < 1 ? 4 : 2 }).format(n);
}

/** Units → what goes in an amount field ("30.000" / "30,000" in COP, "12.50" in USD). */
export function amountInput(units: number, currency: string, locale: Locale = DEFAULT_LOCALE): string {
  const exp = exponentOf(currency);
  if (exp === 0) return units.toLocaleString(intlLocale(locale));
  return (units / 10 ** exp).toFixed(exp);
}

/** Digits an amount field accepts. */
const MAX_DIGITS = 10;

/**
 * What's in a live amount field after each keystroke → the digits typed, with "," before the cents
 * whatever the language ("1234,5"); `parseAmount(typed, currency)` reads it back.
 * `caret` is where the person just typed: a "." or "," right before it is the decimal mark, since
 * phone keyboards only offer one of the two. Without it (pasted or filled in), a mark followed by
 * one or two final digits starts the cents and the rest group thousands.
 */
export function typedAmount(text: string, currency: string, locale: Locale = DEFAULT_LOCALE, caret: number | null = null): string {
  const exp = exponentOf(currency);
  let t = text;
  if (caret === null) {
    const cents = /^(.*\d)[.,](\d{1,2})\s*$/.exec(t);
    t = cents ? `${cents[1].replace(/\D/g, "")},${cents[2]}` : t.replace(/\D/g, "");
  } else {
    const typedMark = caret > 0 && /[.,]/.test(t[caret - 1]);
    if (typedMark) t = `${t.slice(0, caret - 1)}|${t.slice(caret)}`;
    t = t.replaceAll(locale === "en" ? "." : ",", "|").replace(/[^\d|]/g, "").replace("|", ",").replaceAll("|", "");
  }
  const [w, fraction] = t.split(",");
  if (exp === 0) return (caret === null ? w : t.replace(",", "")).replace(/^0+/, "").slice(0, MAX_DIGITS);
  const whole = w.replace(/^0+(?=\d)/, "").slice(0, MAX_DIGITS - exp);
  return fraction === undefined ? whole : `${whole || "0"},${fraction.slice(0, exp)}`;
}

/** "1234,5" (from `typedAmount`) → what the field shows: "1.234,5" / "1,234.5". */
export function showTyped(typed: string, locale: Locale = DEFAULT_LOCALE): string {
  if (!typed) return "";
  const [whole, fraction] = typed.split(",");
  const [group, decimal] = locale === "en" ? [",", "."] : [".", ","];
  return whole.replace(/\B(?=(\d{3})+$)/g, group) + (fraction === undefined ? "" : decimal + fraction);
}

/** For pasting into a bank or wallet app: no thousands separators ("641000", "12.50"). */
export function plainAmount(units: number, currency: string): string {
  const exp = exponentOf(currency);
  return exp === 0 ? String(units) : (units / 10 ** exp).toFixed(exp);
}

const dayFormats = {
  es: new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", timeZone: "America/Bogota" }),
  en: new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "America/Bogota" }),
};

/** "Lunes 30" / "Monday, Nov 30" (trip days are Bogotá days). */
export function dayLabel(iso: string, locale: Locale = DEFAULT_LOCALE): string {
  const s = dayFormats[locale].format(new Date(iso));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function dayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date(iso));
}
