"use client";

import type { Ref } from "react";
import { fitFont } from "@/app/ui/big-amount";
import { fmt, showTyped, typedAmount } from "@/app/ui/money";
import { useI18n } from "@/app/i18n/client";
import { isCurrencyCode, CURRENCIES } from "@/shared-kernel/money/currency";

const marksRight = (text: string, decimal: string) => [...text].filter((ch) => /\d/.test(ch) || ch === decimal).length;

/**
 * Quick add's amount: a real text field with the device's own numeric keyboard. It groups thousands
 * while typing and keeps the caret where the person left it. `typed` is `typedAmount`'s format.
 */
export function AmountField({
  ref,
  typed,
  currency,
  label,
  onType,
  onDone,
}: {
  ref: Ref<HTMLInputElement>;
  typed: string;
  currency: string;
  label: string;
  onType: (typed: string) => void;
  /** Enter / the keyboard's "done" key on the phone. */
  onDone: () => void;
}) {
  const { locale } = useI18n();
  const decimal = locale === "en" ? "." : ",";
  const cents = isCurrencyCode(currency) && CURRENCIES[currency].exponent > 0;
  const symbol = fmt(0, currency, locale).replace(/[\d.,]+$/, "");
  const shown = showTyped(typed, locale);
  const text = shown || "0";

  return (
    <div className="@container w-full">
      <label
        className={`tabular flex cursor-text items-baseline justify-center leading-tight font-bold tracking-tight ${typed ? "" : "text-placeholder"}`}
        style={fitFont(symbol + text, 3.375)}
      >
        <span aria-hidden="true" className="whitespace-pre">
          {symbol}
        </span>
        {/* The hidden copy of the text gives the field its width, so symbol and number stay centered. */}
        <span className="relative min-w-0">
          <span aria-hidden="true" className="invisible block overflow-hidden pr-[0.08em] whitespace-pre">
            {text}
          </span>
          <input
            ref={ref}
            data-amount
            type="text"
            inputMode={cents ? "decimal" : "numeric"}
            enterKeyHint="done"
            autoComplete="off"
            aria-label={`${label} (${currency})`}
            placeholder="0"
            value={shown}
            onChange={(e) => {
              const el = e.target;
              const kind = (e.nativeEvent as InputEvent).inputType;
              const caret = el.selectionStart ?? el.value.length;
              const byKey = Boolean(kind) && !/Paste|Drop|Replacement/.test(kind);
              const next = typedAmount(el.value, currency, locale, byKey ? (kind.startsWith("insert") ? caret : 0) : null);
              // Regrouping moves the text under the caret: keep the same digits to its right
              // (and stop left of a separator, so the next delete takes a digit).
              const right = marksRight(el.value.slice(caret), decimal);
              const out = showTyped(next, locale);
              let at = out.length;
              while (at > 0 && marksRight(out.slice(at - 1), decimal) <= right) at--;
              el.value = out;
              el.setSelectionRange(at, at);
              onType(next);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") onDone();
            }}
            className="absolute inset-0 w-full bg-transparent p-0 outline-none [font:inherit] [letter-spacing:inherit] placeholder:text-placeholder"
          />
        </span>
      </label>
    </div>
  );
}
