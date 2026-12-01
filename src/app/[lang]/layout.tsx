import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { lang } from "next/root-params";
import { LOCALES } from "@/shared-kernel/locale";
import { I18nProvider } from "@/app/i18n/client";
import { i18nFor } from "@/app/i18n/i18n";
import "../globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

/** One static shell per language; the proxy picks which one a request gets (src/proxy.ts). */
export function generateStaticParams() {
  return LOCALES.map((l) => ({ lang: l }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = i18nFor(await lang());
  return { title: "Our Share", description: t.common.app.description };
}

export const viewport: Viewport = {
  themeColor: "#f4f7fb",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const i = i18nFor(await lang());
  return (
    <html lang={i.intl} className={`${figtree.variable} h-full antialiased`}>
      <body className="min-h-full">
        <I18nProvider locale={i.locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
