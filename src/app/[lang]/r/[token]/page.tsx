import type { Metadata } from "next";
import { getI18n } from "@/app/i18n/server";
import { ui } from "@/app/ui/styles";
import { BigAmount } from "@/app/ui/big-amount";
import { getContainer } from "@/composition/server";

/** Depends on the token, so it blocks on purpose. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.join.summary.metaTitle, robots: { index: false, follow: false } };
}

/**
 * "Compartir resumen": read-only, no sign-in. Totals, what each person paid and used, and who pays
 * whom. No expense details, links or contact info.
 */
export default async function Resumen({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await getContainer();
  const summary = await c.settlement.publicSummary(token);
  const info = summary.ok ? await c.membership.publicTripInfo(summary.value.tripId) : null;
  const { t, f, money } = await getI18n();
  const copy = t.join.summary;
  if (!summary.ok || !info?.ok) {
    return (
      <main className={`${ui.page} gap-5 pt-24`}>
        <h1 className="text-3xl font-bold tracking-tight">{copy.gone}</h1>
        <p className="text-[17px] text-muted">{t.join.askNewGroup}</p>
      </main>
    );
  }
  const s = summary.value;
  const { name, startDate, endDate, names, potSeatId } = info.value;
  const who = (id: string) => (id === potSeatId ? t.common.pot : (names[id] ?? t.common.someone));
  const cur = s.baseCurrency;

  return (
    <main className={`${ui.page} gap-7`}>
      <header className="flex flex-col gap-1 px-1">
        <p className="text-sm font-semibold text-muted">{f(copy.phase, { phase: copy.phases[s.phase] })}</p>
        <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
        {startDate && endDate && (
          <p className="text-[15px] text-muted">
            {startDate} → {endDate}
          </p>
        )}
      </header>

      <section aria-label={copy.total} className="flex flex-col gap-1.5 rounded-[28px] bg-tint px-6 py-6">
        <span className="text-[15px] font-medium text-muted">{copy.spent}</span>
        <BigAmount>{money(s.total, cur)}</BigAmount>
        {s.pot && (
          <span className="pt-1 text-sm text-ink-2">
            {f(copy.pot, { amount: money(s.pot.cash, cur), name: who(s.pot.holderSeatId) })}
          </span>
        )}
      </section>

      <section aria-label={copy.whoPaysWhom} className="flex flex-col gap-2.5">
        <h2 className="px-1 text-[15px] font-semibold">{s.plan.length ? copy.whoPaysWhom : copy.allSquare}</h2>
        {s.plan.length > 0 && (
          <ul className="rounded-3xl bg-surface px-4.5 py-1 shadow-card">
            {s.plan.map((x) => (
              <li key={`${x.from}-${x.to}`} className="flex min-h-[54px] items-center justify-between gap-3">
                <span className="text-[15px] font-semibold">
                  {who(x.from)} → {who(x.to)}
                </span>
                <span className="tabular text-[15px] font-semibold">{money(x.amount, cur)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label={copy.perPerson} className="flex flex-col gap-2.5">
        <h2 className="px-1 text-[15px] font-semibold">{copy.perPerson}</h2>
        <div className="overflow-x-auto rounded-3xl bg-surface shadow-card">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-left text-[12px] text-muted">
                <th className="py-2.5 pl-4.5 font-semibold">{copy.person}</th>
                <th className="py-2.5 pl-3 text-right font-semibold">{copy.paid}</th>
                <th className="py-2.5 pl-3 text-right font-semibold">{copy.share}</th>
                <th className="py-2.5 pr-4.5 pl-3 text-right font-semibold">{copy.balance}</th>
              </tr>
            </thead>
            <tbody>
              {[...s.people]
                .sort((a, b) => b.balance - a.balance)
                .map((p) => (
                  <tr key={p.seatId} className="border-t border-tint">
                    <td className="py-3 pl-4.5 font-semibold">{who(p.seatId)}</td>
                    <td className="tabular py-3 pl-3 text-right">{money(p.paid, cur)}</td>
                    <td className="tabular py-3 pl-3 text-right">{money(p.consumed, cur)}</td>
                    <td className={`tabular py-3 pr-4.5 pl-3 text-right font-semibold ${p.balance < 0 ? "text-accent-text" : ""}`}>
                      {p.balance > 0 ? "+" : ""}
                      {money(p.balance, cur)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="px-1 text-[13px] text-muted">{copy.legend}</p>
      </section>

      <footer className="pt-2 text-center text-[13px] text-muted">{copy.madeWith}</footer>
    </main>
  );
}
