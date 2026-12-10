import { Suspense } from "react";
import Link from "next/link";
import { PendingExpenses } from "@/app/offline/pending-list";
import { dayKey } from "@/app/ui/money";
import { getI18n } from "@/app/i18n/server";
import { loadTrip } from "../data";
import { ShareDay } from "../resumen-del-dia/share-day";

/**
 * The expense list by day. On the phone it is the Gastos screen; on the Mac it also sits beside
 * an expense's detail, with `selectedId` marked.
 */
export async function ExpenseList({ tripId: raw, ver, borrado, selectedId }: { tripId: string; ver?: string; borrado?: string; selectedId?: string }) {
  const [{ c, principal, tripId, trip, nameOf }, i] = await Promise.all([loadTrip(raw), getI18n()]);
  const { f, money } = i;
  const copy = i.t.expenses.list;
  const result = await c.ledger.listTripExpenses(principal, tripId);
  if (!result.ok) throw new Error(copy.loadFailed);
  const showAll = ver === "todos";
  const all = result.value;
  const visible = showAll ? all : all.filter((e) => e.status === "draft" || e.includesMe);
  const myTotal = all.reduce((acc, e) => acc + (e.status === "complete" && e.myShare ? e.myShare : 0), 0);
  const tripTotal = all.reduce((acc, e) => acc + (e.status === "complete" && e.baseAmount ? e.baseAmount * (e.type === "money_received" ? -1 : 1) : 0), 0);

  const groups = new Map<string, typeof visible>();
  for (const e of visible) {
    const k = dayKey(e.occurredAt);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const base = `/t/${tripId}/gastos`;

  const query = showAll ? "?ver=todos" : "";

  return (
    <>
      <header className="flex flex-col gap-1 px-1">
        <h1 className="text-3xl font-bold tracking-tight">{copy.title}</h1>
        <p className="text-[15px] text-muted">
          {f(copy.yourShare, { mine: money(myTotal, trip.baseCurrency), total: money(tripTotal, trip.baseCurrency) })}
        </p>
      </header>

      <Suspense fallback={null}>
        <PendingExpenses />
      </Suspense>

      <nav aria-label={copy.show} className="flex items-center gap-2">
        <Link href={base} aria-current={!showAll ? "page" : undefined} className={`flex min-h-10 items-center rounded-full px-4.5 text-sm font-semibold ${!showAll ? "bg-ink text-bg" : "bg-tint"}`}>
          {copy.whereIAm}
        </Link>
        <Link href={`${base}?ver=todos`} aria-current={showAll ? "page" : undefined} className={`flex min-h-10 items-center rounded-full px-4.5 text-sm font-semibold ${showAll ? "bg-ink text-bg" : "bg-tint"}`}>
          {copy.all}
        </Link>
        {all.length > 0 && (
          <a href={`/t/${tripId}/exportar`} download className="ml-auto flex min-h-10 items-center px-1 text-sm font-semibold text-accent-text">
            {copy.csv}
          </a>
        )}
      </nav>

      {borrado && (
        <p role="status" className="rounded-2xl bg-tint px-4 py-3 text-[15px] font-medium">
          {copy.deleted}
        </p>
      )}

      {groups.size === 0 && <p className="px-1 text-muted">{copy.empty}</p>}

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
                className={`relative flex min-h-[62px] items-center justify-between gap-3 ${e.id === selectedId ? "lg:-mx-2.5 lg:rounded-2xl lg:bg-tint lg:px-2.5" : ""}`}
              >
                <span className="flex min-w-0 flex-col">
                  <Link
                    href={`/t/${tripId}/gastos/${e.id}${query}`}
                    aria-current={e.id === selectedId ? "page" : undefined}
                    className="truncate text-[15px] font-semibold after:absolute after:inset-0"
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
                  <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[13px] font-semibold text-accent-text">{copy.noAmount}</span>
                ) : e.ratePending ? (
                  <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[13px] font-semibold text-accent-text">{copy.ratePending}</span>
                ) : e.myShare !== null ? (
                  <span className="tabular text-[15px] font-semibold">{money(e.myShare, trip.baseCurrency)}</span>
                ) : (
                  <span className="text-sm text-muted">{copy.notIn}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
