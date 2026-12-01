import type { MetadataRoute } from "next";
import { cookies, headers } from "next/headers";
import { i18nFor } from "@/app/i18n/i18n";
import { LOCALE_COOKIE, negotiateLocale } from "@/shared-kernel/locale";

/**
 * The install card in the phone's language. Browsers usually fetch the manifest without cookies,
 * so Accept-Language decides unless the selector's cookie comes along.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  const i = i18nFor(negotiateLocale(c.get(LOCALE_COOKIE)?.value, h.get("accept-language")));
  return {
    name: "Our Share",
    short_name: "Our Share",
    description: i.t.common.app.tagline,
    lang: i.intl,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f7fb",
    theme_color: "#f4f7fb",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
