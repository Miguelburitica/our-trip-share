/**
 * The languages Our Share speaks. Spanish (Colombia) is the default; English is the second.
 * Pure: shared by the proxy, the server, the browser and the notifications domain.
 */
export const LOCALES = ["es", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "es";

/** The cookie the language selector sets. Without it, the browser's Accept-Language decides. */
export const LOCALE_COOKIE = "locale";

export const isLocale = (value: unknown): value is Locale => value === "es" || value === "en";

/** For Intl (numbers, money, dates): "es" reads like Colombia ("$184.000"), "en" like the US ("$184,000"). */
export const intlLocale = (locale: Locale) => (locale === "en" ? "en-US" : "es-CO");

/**
 * The cookie wins; otherwise the first language in Accept-Language we speak (by q-weight);
 * otherwise Spanish.
 */
export function negotiateLocale(cookie: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(cookie)) return cookie;
  const ranked = (acceptLanguage ?? "")
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { lang: tag.trim().toLowerCase().split("-")[0], q: q ? Number(q.slice(2)) : 1, i };
    })
    .filter((x) => x.lang && x.q > 0 && !Number.isNaN(x.q))
    .sort((a, b) => b.q - a.q || a.i - b.i);
  return ranked.map((x) => x.lang).find(isLocale) ?? DEFAULT_LOCALE;
}
