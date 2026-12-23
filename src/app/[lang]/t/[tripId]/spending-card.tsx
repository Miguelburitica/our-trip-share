import Link from "next/link";
import type { SpendingDTO } from "@/contexts/expense-ledger/application/use-cases";
import { getI18n } from "@/app/i18n/server";
import { BigAmount } from "@/app/ui/big-amount";

/**
 * "Tus gastos": what I paid out of my pocket next to what I consumed (my share), which are easy to
 * mix up. Each number opens Gastos on the matching list.
 */
export async function SpendingCard({ tripId, currency, spending, showTrip = false }: { tripId: string; currency: string; spending: SpendingDTO; showTrip?: boolean }) {
  const { t, f, plural, money } = await getI18n();
  const copy = t.expenses.spending;
  const figures = [
    { href: `/t/${tripId}/gastos?ver=pagados`, label: copy.paid, hint: copy.paidHint, amount: spending.paid },
    { href: `/t/${tripId}/gastos`, label: copy.share, hint: copy.shareHint, amount: spending.share },
  ];
  return (
    <section aria-label={copy.label} className="flex flex-col gap-3 rounded-[22px] bg-surface px-4.5 py-4 shadow-card">
      <div className="flex flex-wrap gap-x-4 gap-y-3">
        {figures.map((x) => (
          <Link key={x.label} href={x.href} className="flex min-w-[min(100%,8.25rem)] flex-1 flex-col">
            <span className="text-[13px] font-semibold text-muted">{x.label}</span>
            <BigAmount rem={1.5}>{money(x.amount, currency)}</BigAmount>
            <span className="text-[13px] text-muted">{x.hint}</span>
          </Link>
        ))}
      </div>
      {spending.paidPending > 0 && <p className="text-[13px] font-medium text-accent-text">{plural(copy.pending, spending.paidPending)}</p>}
      {showTrip && <p className="text-[13px] text-muted">{f(copy.trip, { total: money(spending.trip, currency) })}</p>}
    </section>
  );
}
