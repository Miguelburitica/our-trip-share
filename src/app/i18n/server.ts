import "server-only";
import { cookies, headers } from "next/headers";
import { lang } from "next/root-params";
import { LOCALE_COOKIE, negotiateLocale } from "@/shared-kernel/locale";
import { i18nFor, type I18n } from "./i18n";

/**
 * Server Components: the locale is the `[lang]` root segment, which the proxy fills in from the
 * `locale` cookie or Accept-Language while the URL stays the same (src/proxy.ts).
 */
export async function getI18n(): Promise<I18n> {
  return i18nFor(await lang());
}

/**
 * Server Actions and Route Handlers can't read root params: they decide the same way the proxy
 * does, from the cookie and Accept-Language.
 */
export async function getRequestI18n(): Promise<I18n> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return i18nFor(negotiateLocale(c.get(LOCALE_COOKIE)?.value, h.get("accept-language")));
}
