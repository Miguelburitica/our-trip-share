import Link from "next/link";
import { cacheLife } from "next/cache";
import { ui } from "@/app/ui/styles";
import { BigAmount } from "@/app/ui/big-amount";
import { ExpenseList } from "../expense-list";
import { notFound } from "next/navigation";
import { getI18n } from "@/app/i18n/server";
import { ExpenseId } from "@/shared-kernel/ids";
import { loadTrip } from "../../data";
import { SCREEN_LIFE } from "../../screen-life";
import { DeleteExpenseButton } from "./delete-button";
import { HeldChanges } from "../../held-changes";
import { heldItems } from "../../held";
import { RateEditor } from "./rate-editor";
import { SplitEditor } from "./split-editor";


export default async function DetalleGasto({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string; expenseId: string }>;
  searchParams: Promise<{ ver?: string }>;
}) {
  const [{ tripId, expenseId }, { ver }] = await Promise.all([params, searchParams]);
  return <DetalleScreen tripId={tripId} expenseId={expenseId} ver={ver} />;
}

async function DetalleScreen({ tripId: raw, expenseId, ver }: { tripId: string; expenseId: string; ver?: string }) {
  "use cache: private";
  cacheLife(SCREEN_LIFE);
  const [{ c, principal, tripId, trip, nameOf }, i] = await Promise.all([loadTrip(raw), getI18n()]);
  const { t, f, money } = i;
  const copy = t.expenses.detail;
  const r = await c.ledger.getExpense(principal, tripId, ExpenseId(expenseId));
  if (!r.ok) notFound();
  const e = r.value;
  const base = `/t/${tripId}`;
  const cur = e.currency ?? trip.baseCurrency;
  const initials = (id: string) => (trip.seats.find((s) => s.id === id)?.displayName ?? "?").slice(0, 1);
  const people = trip.seats.filter((s) => s.status === "active" && !s.awaitingApproval).map((s) => ({ id: s.id as string, name: s.id === trip.mySeatId ? t.common.you : s.displayName, me: s.id === trip.mySeatId }));
  const closed = trip.status === "closed";
  const me = trip.seats.find((s) => s.id === trip.mySeatId);
  const canDecide = me?.role === "owner" || me?.role === "admin";
  const heldAll = trip.status === "settling" ? await c.ledger.listHeldChanges(principal, tripId) : null;
  const heldHere = heldAll?.ok ? heldItems(i, heldAll.value.filter((h) => h.expenseId === e.id), trip.mySeatId, nameOf) : [];
  const editable = !closed && e.status === "complete" && e.amount !== null && !e.ratePending;
  const foreign = e.status === "complete" && cur !== trip.baseCurrency;
  // "1 USD = $3.572,87" with the rate's own decimals, in the trip's currency format.
  const rateLabel = e.fxRate
    ? `1 ${cur} = ${new Intl.NumberFormat(i.intl, { maximumFractionDigits: 2 }).format(Number(e.fxRate))} ${trip.baseCurrency}`
    : null;

  return (
    // On the Mac the list stays on the left with this expense marked.
    <div className={`${ui.desk} lg:grid lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-start lg:gap-8`}>
    <div className="hidden lg:flex lg:flex-col lg:gap-6">
      <ExpenseList tripId={raw} ver={ver} selectedId={expenseId} />
    </div>
    <main className="flex flex-col gap-6 px-5 pt-5 pb-36 lg:p-0">
      <header className="flex min-h-11 items-center">
        <Link href={`${base}/gastos${ver === "todos" || ver === "pagados" ? `?ver=${ver}` : ""}`} aria-label={copy.backLabel} className="flex size-11 items-center justify-center rounded-full bg-tint">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </Link>
      </header>

      <section className="flex flex-col gap-1.5 px-1">
        {/* A custom name ("Souvenirs") is its own category: no "Otro" above it. */}
        {e.category !== "otro" && i.expenseTitle(e) !== i.category(e.category) && <span className="text-sm font-semibold text-muted">{i.category(e.category)}</span>}
        <h1 className="text-[26px] leading-tight font-bold tracking-tight">{i.expenseTitle(e)}</h1>
        <BigAmount rem={2.75}>{e.amount !== null ? money(e.amount, cur) : copy.noAmount}</BigAmount>
        <span className="text-sm text-muted">
          {e.createdBy === trip.mySeatId
            ? f(copy.addedByYou, { when: i.when(e.occurredAt) })
            : f(copy.addedBy, { when: i.when(e.occurredAt), name: nameOf(e.createdBy) })}
          {e.receiptCount > 0 && (
            <>
              {" · "}
              <a href={`${base}/soporte/${e.id}`} target="_blank" rel="noreferrer" className="font-semibold text-accent-text">
                {copy.seeReceipt}
              </a>
            </>
          )}
        </span>
      </section>

      <HeldChanges tripId={tripId} items={heldHere} canDecide={canDecide} title={copy.heldTitle} />

      {foreign && (
        <section aria-label={copy.currency} className="flex flex-col gap-2 rounded-3xl bg-tint px-4.5 py-4">
          {e.ratePending ? (
            <>
              <p className="text-[15px] font-semibold">{copy.ratePending}</p>
              <p className="-mt-1 text-sm text-ink-2">{copy.ratePendingBody}</p>
            </>
          ) : (
            <>
              <p className="tabular text-[15px] font-semibold">
                {money(e.baseAmount!, trip.baseCurrency)} {trip.baseCurrency}
              </p>
              <p className="-mt-1 text-sm text-ink-2">
                {e.fxSource === "card_charge"
                  ? f(copy.cardCharge, { rate: rateLabel ?? "" })
                  : e.fxSource === "manual"
                    ? f(copy.manualRate, { rate: rateLabel ?? "" })
                    : f(copy.dayRate, { rate: rateLabel ?? "" })}
              </p>
            </>
          )}
          {!closed && (
            <RateEditor
              tripId={tripId}
              expenseId={e.id}
              version={e.moneyVersion}
              currency={cur}
              baseCurrency={trip.baseCurrency}
              pending={e.ratePending}
              source={e.fxSource}
              rate={e.fxRate}
            />
          )}
        </section>
      )}

      {e.payers.length > 0 && (
        <section aria-label={copy.paid} className="flex flex-col gap-2.5">
          <h2 className="px-1 text-sm font-semibold text-muted">{copy.paid}</h2>
          <ul className="rounded-3xl bg-surface px-4.5 py-1 shadow-card">
            {e.payers.map((p) => (
              <Row key={p.seatId} initial={initials(p.seatId)} name={nameOf(p.seatId)} amount={money(p.amount, cur)} />
            ))}
          </ul>
        </section>
      )}

      {e.shares.length > 0 && (
        <section aria-label={copy.owes} className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1">
            <h2 className="text-sm font-semibold text-muted">{copy.owes}</h2>
            <span className="text-[13px] text-muted">{e.splitMethod === "exact" ? copy.exact : copy.equal}</span>
          </div>
          <ul className="rounded-3xl bg-surface px-4.5 py-1 shadow-card">
            {e.shares.map((s) => (
              <Row
                key={s.seatId}
                initial={initials(s.seatId)}
                name={s.seatId === trip.mySeatId ? copy.yourShare : nameOf(s.seatId)}
                amount={money(s.amount, cur)}
                mine={s.seatId === trip.mySeatId}
              />
            ))}
          </ul>
        </section>
      )}

      {editable && (
        <SplitEditor
          tripId={tripId}
          expenseId={e.id}
          version={e.moneyVersion}
          currency={cur}
          total={e.amount!}
          canEditTotal={e.payers.length === 1}
          people={people}
          shares={e.shares.map((s) => ({ seatId: s.seatId as string, amount: s.amount }))}
          wasExact={e.splitMethod === "exact"}
        />
      )}
      {closed && <p className="px-1 text-sm text-muted">{copy.closed}</p>}

      {!closed && e.status !== "deleted" && <DeleteExpenseButton tripId={tripId} expenseId={e.id} />}

      <section aria-label={copy.history} className="flex flex-col gap-2 px-1">
        <h2 className="text-sm font-semibold text-muted">{copy.history}</h2>
        <ol className="flex flex-col gap-1.5 text-[14px]">
          {[...e.history].reverse().map((h, n) => (
            <li key={n}>
              <span className="font-semibold">{nameOf(h.by)}</span> {(h.by === trip.mySeatId ? copy.historyMine : copy.historyOther)[h.kind as keyof typeof copy.historyMine] ?? h.kind}
              <span className="text-muted"> · {i.when(h.at)}</span>
            </li>
          ))}
        </ol>
      </section>
    </main>
    </div>
  );
}

function Row(props: { initial: string; name: string; amount: string; mine?: boolean }) {
  return (
    <li className={`-mx-2 flex min-h-[58px] flex-wrap items-center gap-x-3 rounded-2xl px-2 py-1.5 ${props.mine ? "bg-accent-soft" : ""}`}>
      <span className={`flex size-9 flex-none items-center justify-center rounded-full text-[13px] font-semibold ${props.mine ? "bg-ink text-bg" : "bg-tint-2"}`}>
        {props.initial}
      </span>
      <span className={`min-w-[min(100%,5rem)] flex-1 text-[15px] font-semibold ${props.mine ? "text-accent-text" : ""}`}>{props.name}</span>
      <span className={`tabular ml-auto text-[15px] font-semibold ${props.mine ? "text-accent-text" : ""}`}>{props.amount}</span>
    </li>
  );
}
