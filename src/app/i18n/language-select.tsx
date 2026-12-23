"use client";

import { useTransition } from "react";
import { LOCALES } from "@/shared-kernel/locale";
import { PAGES_CACHE } from "@/app/offline/client";
import { setLocaleAction } from "./actions";
import { useI18n } from "./client";

/**
 * "Español · English". URLs don't change with the language, so after saving the choice the page
 * reloads (and the offline copies of screens in the old language are dropped).
 */
export function LanguageSelect({ className = "" }: { className?: string }) {
  const { t, locale } = useI18n();
  const [pending, startTransition] = useTransition();
  const choose = (next: string) =>
    startTransition(async () => {
      if (next === locale) return;
      await setLocaleAction(next);
      if ("caches" in window) await caches.delete(PAGES_CACHE).catch(() => false);
      window.location.reload();
    });

  return (
    <div role="group" aria-label={t.common.language.label} className={`flex rounded-full bg-tint p-1 ${className}`}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === locale}
          disabled={pending}
          onClick={() => choose(l)}
          className={`min-h-9 flex-1 rounded-full px-4 text-[14px] font-semibold transition-colors ${
            l === locale ? "bg-surface text-ink shadow-card" : "text-muted"
          }`}
        >
          {t.common.language[l]}
        </button>
      ))}
    </div>
  );
}
