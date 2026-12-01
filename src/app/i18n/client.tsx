"use client";

import { createContext, useContext } from "react";
import type { Locale } from "@/shared-kernel/locale";
import { i18nFor, type I18n } from "./i18n";

const I18nContext = createContext<I18n>(i18nFor("es"));

/** Set once in the root layout from the `[lang]` segment; client components read it with `useI18n`. */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <I18nContext.Provider value={i18nFor(locale)}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
