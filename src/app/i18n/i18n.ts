import type { DomainError } from "@/shared-kernel/errors";
import { DEFAULT_LOCALE, intlLocale, isLocale, type Locale } from "@/shared-kernel/locale";
import { amountInput, dayLabel, fmt, parseAmount, parseRate, rateInput, rateShort } from "@/app/ui/money";
import { format, plural, type Params } from "./define";
import { dictionaries, type Dictionary } from "./dictionaries";

/** An error as it reaches a screen: a DomainError or its plain-object copy from a Server Action. */
export type ErrorLike = Pick<DomainError, "code" | "key"> & { details?: Record<string, unknown> };

/**
 * Everything a screen needs to speak one language: the dictionary (`t`), placeholders and plurals,
 * and the money, rate and date helpers bound to the locale. The same object on the server
 * (`getI18n`) and in the browser (`useI18n`).
 */
export function makeI18n(locale: Locale) {
  const t: Dictionary = dictionaries[locale];
  return {
    locale,
    /** "es-CO" / "en-US", for Intl and <html lang>. */
    intl: intlLocale(locale),
    t,
    f: format,
    plural,
    money: (units: number, currency: string) => fmt(units, currency, locale),
    parseAmount: (text: string, currency: string) => parseAmount(text, currency, locale),
    amountInput: (units: number, currency: string) => amountInput(units, currency, locale),
    parseRate: (text: string) => parseRate(text, locale),
    rateInput: (rate: string) => rateInput(rate, locale),
    rateShort: (rate: string) => rateShort(rate, locale),
    dayLabel: (iso: string) => dayLabel(iso, locale),
    /** "30 nov" / "Nov 30" (Bogotá). */
    shortDay: (iso: string | Date) => shortDayFormats[locale].format(new Date(iso)),
    /** "30 nov, 8:15 p. m." / "Nov 30, 8:15 PM" (Bogotá time). */
    when: (iso: string | Date) => whenFormats[locale].format(new Date(iso)),
    /** "Ana, Juli y Leo" / "Ana, Juli, and Leo". */
    list: (items: string[]) => new Intl.ListFormat(intlLocale(locale), { type: "conjunction" }).format(items),
    category: (category: string) => (t.common.categories as Record<string, string>)[category] ?? t.common.expense,
    /** Untitled expenses fall back to their category name (PRODUCT_SPEC §3.4); drafts are "Recibo". */
    expenseTitle: (e: { title: string | null; category: string; status: string }) =>
      e.title || (e.status === "draft" ? t.common.receipt : ((t.common.categories as Record<string, string>)[e.category] ?? t.common.expense)),
    handleKind: (kind: string) => (t.common.handleKinds as Record<string, string>)[kind] ?? kind,
    /** "Llave Bre-B @mateo · Nequi 300 123 4567" for messages. */
    handlesLine: (handles: ReadonlyArray<{ kind: string; value: string }>) =>
      handles.map((h) => `${(t.common.handleKinds as Record<string, string>)[h.kind] ?? h.kind} ${h.value}`).join(" · "),
    /** The words for a domain error: its key's copy, else its code's. */
    error: (e: ErrorLike) => {
      const copy = (t.errors.keys as Record<string, string>)[e.key];
      return copy ? format(copy, toParams(e.details)) : t.errors.codes[e.code];
    },
  };
}

export type I18n = ReturnType<typeof makeI18n>;

const toParams = (details: Record<string, unknown> = {}): Params =>
  Object.fromEntries(Object.entries(details).filter((e): e is [string, string | number] => typeof e[1] === "string" || typeof e[1] === "number"));

const shortDayFormats = {
  es: new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" }),
  en: new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", timeZone: "America/Bogota" }),
};
const whenFormats = {
  es: new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }),
  en: new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }),
};

const cache = new Map<Locale, I18n>();

/** One instance per locale (they hold no state). */
export function i18nFor(locale: string | undefined): I18n {
  const l = isLocale(locale) ? locale : DEFAULT_LOCALE;
  let i = cache.get(l);
  if (!i) cache.set(l, (i = makeI18n(l)));
  return i;
}
