import { i18nFor } from "@/app/i18n/i18n";
import type { Locale } from "@/shared-kernel/locale";

/**
 * The WhatsApp cobro (PRODUCT_SPEC §6.7): friendly, with the amount, how to pay and a link to the
 * detail, so the debtor can check before paying. Written in the sender's language.
 */
export function cobroMessage(input: {
  debtorName: string;
  tripName: string;
  amount: number;
  currency: string;
  handle?: string;
  detailUrl: string;
  locale?: Locale;
}): string {
  const { t, f, money } = i18nFor(input.locale);
  const first = input.debtorName.trim().split(/\s+/)[0] || input.debtorName;
  const handle = input.handle?.trim();
  return [
    f(t.accounts.cobro.hello, { first, trip: input.tripName, amount: money(input.amount, input.currency) }),
    handle ? f(t.accounts.cobro.howToPay, { handle }) : null,
    f(t.accounts.cobro.detail, { url: input.detailUrl }),
  ]
    .filter(Boolean)
    .join("\n");
}

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
