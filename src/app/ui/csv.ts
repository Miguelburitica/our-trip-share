import { CURRENCIES, isCurrencyCode } from "@/shared-kernel/money/currency";
import { i18nFor } from "@/app/i18n/i18n";
import type { Locale } from "@/shared-kernel/locale";

/**
 * CSV for spreadsheets in the reader's locale, UTF-8 with BOM so accents survive Excel.
 * Spanish (Excel es-CO, Google Sheets): ";" between fields, decimal comma.
 * English: "," between fields, decimal point. Never thousands separators.
 */
const FORMAT: Record<Locale, { sep: string; decimal: string }> = { es: { sep: ";", decimal: "," }, en: { sep: ",", decimal: "." } };

/** Quotes when needed, and defuses formulas (=, +, -, @) that a spreadsheet would run. */
export function cell(value: string | number | null | undefined, sep = ";"): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return s.includes(sep) || /["\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Units → "25,50" / "25.50" / "184000". */
export function csvAmount(units: number | null, currency: string, locale: Locale = "es"): string {
  if (units === null) return "";
  const exp = isCurrencyCode(currency) ? CURRENCIES[currency].exponent : 0;
  return exp === 0 ? String(units) : (units / 10 ** exp).toFixed(exp).replace(".", FORMAT[locale].decimal);
}

export interface CsvExpense {
  occurredAt: string;
  title: string | null;
  category: string;
  type: "expense" | "money_received";
  status: string;
  currency: string | null;
  amount: number | null;
  baseAmount: number | null;
  fxRate: string | null;
  payers: Array<{ seatId: string }>;
  shares: Array<{ seatId: string; baseAmount: number | null }>;
}

const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" });

/** One row per expense, one column per person with their share in the trip's currency. */
export function expensesCsv(input: {
  baseCurrency: string;
  people: ReadonlyArray<{ id: string; name: string }>;
  nameOf: (seatId: string) => string;
  expenses: readonly CsvExpense[];
  locale?: Locale;
}): string {
  const locale = input.locale ?? "es";
  const { sep, decimal } = FORMAT[locale];
  const i = i18nFor(locale);
  const h = i.t.day.csv;
  const { baseCurrency: base } = input;
  const amount = (units: number | null, currency: string) => csvAmount(units, currency, locale);
  const header = [
    h.date,
    h.expense,
    h.category,
    h.type,
    h.paid,
    h.currency,
    h.amount,
    h.rate,
    i.f(h.baseAmount, { base }),
    ...input.people.map((p) => i.f(h.shareOf, { name: p.name })),
  ];
  const rows = [...input.expenses]
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map((e) => {
      const share = (seatId: string) => e.shares.find((s) => s.seatId === seatId)?.baseAmount ?? null;
      return [
        day.format(new Date(e.occurredAt)),
        e.title ?? i.category(e.category),
        i.category(e.category),
        e.status === "draft" ? h.draft : e.type === "money_received" ? h.moneyReceived : i.t.common.expense,
        e.payers.map((p) => input.nameOf(p.seatId)).join(" + "),
        e.currency ?? "",
        amount(e.amount, e.currency ?? base),
        e.currency && e.currency !== base && e.fxRate ? e.fxRate.replace(".", decimal) : "",
        amount(e.baseAmount, base),
        ...input.people.map((p) => amount(share(p.id), base)),
      ].map((v) => cell(v, sep));
    });
  return "﻿" + [header.map((v) => cell(v, sep)), ...rows].map((r) => r.join(sep)).join("\r\n") + "\r\n";
}
