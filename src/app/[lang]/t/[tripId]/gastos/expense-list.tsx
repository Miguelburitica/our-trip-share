import { Suspense } from "react";
import Link from "next/link";
import { PendingExpenses } from "@/app/offline/pending-list";
import { dayKey } from "@/app/ui/money";
import { getI18n } from "@/app/i18n/server";
import { spendingOf } from "@/contexts/expense-ledger/application/use-cases";
import { loadTrip } from "../data";
import { SpendingCard } from "../spending-card";
import { RowAmount } from "../row-amount";
import { ShareDay } from "../resumen-del-dia/share-day";

/**
 * The expense list by day. On the phone it is the Gastos screen; on the Mac it also sits beside
 * an expense's detail, with `selectedId` marked.
 */
export async function ExpenseList({ tripId: raw, ver, borrado, selectedId }: { tripId: string; ver?: string; borrado?: string; selectedId?: string }) {
  const [{ c, principal, tripId, trip, nameOf }, i] = await Promise.all([loadTrip(raw), getI18n()]);
  const { money } = i;
  const copy = i.t.expenses.list;
  const result = await c.ledger.listTripExpenses(principal, tripId);
  if (!result.ok) throw new Error(copy.loadFailed);
  const showAll = ver === "todos";
  const onlyPaid = ver === "pagados";
  const all = result.value;
  const visible = showAll ? all : all.filter((e) => (onlyPaid ? e.paidByMe : e.status === "draft" || e.includesMe));

  const groups = new Map<string, typeof visible>();
  for (const e of visible) {
    const k = dayKey(e.occurredAt);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const base = `/t/${tripId}/gastos`;

  const query = showAll ? "?ver=todos" : onlyPaid ? "?ver=pagados" : "";
  const tabs = [
    { href: base, label: copy.whereIAm, on: !showAll && !onlyPaid },
    { href: `${base}?ver=pagados`, label: copy.iPaid, on: onlyPaid },
    { href: `${base}?ver=todos`, label: copy.all, on: showAll },
  ];

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-3 px-1">
        <h1 className="text-3xl font-bold tracking-tight">{copy.title}</h1>
        {all.length > 0 && (
          <a href={`/t/${tripId}/exportar`} download className="flex min-h-10 items-center text-sm font-semibold text-accent-text">
            {copy.csv}
          </a>
        )}
      </header>

      <SpendingCard tripId={tripId} currency={trip.baseCurrency} spending={spendingOf(all)} showTrip />

      <Suspense fallback={null}>
        <PendingExpenses />
      </Suspense>

      <nav aria-label={copy.show} className="flex flex-wrap items-center gap-2">
        {tabs.map((x) => (
          <Link key={x.href} href={x.href} prefetch aria-current={x.on ? "page" : undefined} className={`flex min-h-10 items-center rounded-full px-4 text-sm font-semibold ${x.on ? "bg-ink text-bg" : "bg-tint"}`}>
            {x.label}
          </Link>
        ))}
      </nav>

      {borrado && (
        <p role="status" className="rounded-2xl bg-tint px-4 py-3 text-[15px] font-medium">
          {copy.deleted}
        </p>
      )}

      {groups.size === 0 && <p className="px-1 text-muted">{onlyPaid && all.length > 0 ? copy.emptyPaid : copy.empty}</p>}

      {[...groups.entries()].map(([day, items]) => (
        <section key={day} className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-muted">{i.dayLabel(items[0].occurredAt)}</h2>
            <ShareDay tripId={tripId} day={day} tripName={trip.name} />
          </div>
          <ul className="rounded-[22px] bg-surface px-4.5 py-1 shadow-card">
            {items.map((e) => (
              <li
                key={e.id}
                className={`relative flex min-h-[62px] flex-wrap items-center justify-between gap-x-3 py-1.5 ${e.id === selectedId ? "lg:-mx-2.5 lg:rounded-2xl lg:bg-tint lg:px-2.5" : ""}`}
              >
                <span className="flex min-w-[min(100%,8.5rem)] flex-1 flex-col">
                  <Link
                    href={`/t/${tripId}/gastos/${e.id}${query}`}
                    aria-current={e.id === selectedId ? "page" : undefined}
                    className="line-clamp-2 text-[15px] font-semibold after:absolute after:inset-0"
                  >
                    {i.expenseTitle(e)}
                  </Link>
                  <span className="text-[13px] text-muted">
                    {nameOf(e.payers[0]?.seatId ?? e.createdBy)}
                    {e.currency && e.currency !== trip.baseCurrency && e.amount !== null && ` · ${money(e.amount, e.currency)}`}
                    {e.receiptCount > 0 && (
                      <>
                        {" · "}
                        <a href={`/t/${tripId}/soporte/${e.id}`} target="_blank" rel="noreferrer" className="relative z-10 font-semibold text-accent-text">
                          {copy.seeReceipt}
                        </a>
                      </>
                    )}
                  </span>
                </span>
                {e.status === "draft" ? (
                  <span className="ml-auto rounded-full bg-accent-soft px-2.5 py-1 text-[13px] font-semibold text-accent-text">{copy.noAmount}</span>
                ) : e.ratePending ? (
                  <span className="ml-auto rounded-full bg-accent-soft px-2.5 py-1 text-[13px] font-semibold text-accent-text">{copy.ratePending}</span>
                ) : (
                  <RowAmount expense={e} currency={trip.baseCurrency} show={onlyPaid ? "paid" : "share"} />
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
