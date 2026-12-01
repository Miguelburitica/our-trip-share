import Link from "next/link";
import { getI18n } from "@/app/i18n/server";
import { rich } from "@/app/i18n/rich";
import { loadTrip } from "../data";
import { CloseTrip, ReopenTrip, StartSettling } from "./lifecycle";
import { PotSection } from "./pot-section";
import { SummaryCard } from "./summary-card";
import { HeldChanges } from "../held-changes";
import { heldItems } from "../held";
import { requestOrigin } from "@/app/ui/origin";
import { TransferRow } from "./transfer-sheet";

const MODES = ["simplified", "hub", "direct"] as const;

export default async function Cuentas({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<{ modo?: string; abrir?: string }>;
}) {
  const [{ tripId: raw }, { modo, abrir }] = await Promise.all([params, searchParams]);
  const [{ c, principal, tripId, trip, nameOf }, i] = await Promise.all([loadTrip(raw), getI18n()]);
  const { t, f, plural, money } = i;
  const copy = t.accounts;
  const mode = MODES.find((m) => m === modo) ?? trip.settleMode;
  // Previewing hub mode uses the owner as hub until the trip picks one.
  const result = await c.settlement.getTripBalances(principal, tripId, mode === "hub" && !trip.hubSeatId ? "simplified" : mode);
  if (!result.ok) throw new Error(copy.loadFailed);
  const b = result.value;
  const planMode = mode === "hub" && !trip.hubSeatId ? "simplified" : mode;
  const [mine, toPay] = await Promise.all([
    c.settlement.getMyHandles(principal, tripId),
    c.settlement.getHandlesToPay(principal, tripId, planMode),
  ]);
  const myHandles = mine.ok ? mine.value : [];
  const handlesOf = (seatId: string) => (toPay.ok ? (toPay.value.find((h) => h.seatId === seatId)?.handles ?? null) : null);
  const max = Math.max(1, ...b.balances.map((x) => Math.abs(x.balance)));
  const names: Record<string, string> = Object.fromEntries(trip.seats.map((s) => [s.id, s.displayName]));
  if (b.pot) names[b.pot.seatId] = t.common.pot;
  const potIHold = b.pot && b.pot.holderSeatId === b.mySeatId ? b.pot.seatId : null;
  const isMine = (id: string) => id === b.mySeatId || id === potIHold;
  // ?abrir=<seat> (from Inicio's Cobrar/Pagar) opens my transfer with that person.
  // Pending payments that no longer match a plan row (the plan moved after they were sent) still
  // need the receiver's answer, so they get their own list.
  const looseRows = b.pending
    .filter((p) => (isMine(p.from) || isMine(p.to)) && !b.plan.some((t) => t.pendingSettlementId === p.id))
    .map((p) => ({ from: p.from, to: p.to, amount: p.baseAmount, pendingSettlementId: p.id, pendingAmount: p.baseAmount }));
  const me = trip.seats.find((s) => s.id === trip.mySeatId);
  const canManage = me?.role === "owner" || me?.role === "admin";
  const active = b.phase === "active";
  const closed = b.phase === "closed";
  const people = trip.seats.filter((s) => !s.awaitingApproval).length;
  const [reviews, expenses, summary] = await Promise.all([
    b.phase === "settling" ? c.settlement.listShareReviews(principal, tripId) : null,
    b.phase === "settling" && canManage ? c.ledger.listTripExpenses(principal, tripId) : null,
    c.settlement.getSummaryLink(principal, tripId),
  ]);
  const held = b.phase === "settling" ? await c.ledger.listHeldChanges(principal, tripId) : null;
  const heldList = held?.ok ? heldItems(i, held.value, b.mySeatId, nameOf) : [];
  const summaryUrl = summary.ok && summary.value ? `${await requestOrigin()}/r/${summary.value}` : null;
  const questions = reviews?.ok ? reviews.value.questions : [];
  const reviewedOk = reviews?.ok ? reviews.value.ok : 0;
  const drafts = expenses?.ok ? expenses.value.filter((e) => e.status === "draft").length : 0;
  // Closing needs these at zero (the domain checks again); the rest only warn.
  const blockers = [
    drafts > 0 && plural(copy.blockers.drafts, drafts),
    b.pending.length > 0 && plural(copy.blockers.pendingSettlements, b.pending.length),
    canManage && heldList.length > 0 && plural(copy.blockers.pendingApprovals, heldList.length),
  ].filter((x): x is string => Boolean(x));
  const warnings = [
    b.plan.length > 0 && plural(copy.warnings.plan, b.plan.length),
    questions.length > 0 && plural(copy.warnings.questions, questions.length),
  ].filter((x): x is string => Boolean(x));
  const openKey = b.plan.find((x) => (x.from === b.mySeatId && x.to === abrir) || (x.to === b.mySeatId && x.from === abrir));

  return (
    <main className="flex flex-col gap-6 px-5 pt-14 pb-36">
      <header className="flex flex-col gap-1.5 px-1">
        <h1 className="text-3xl font-bold tracking-tight">{copy.title}</h1>
        <p className="text-[15px] text-muted">
          {b.myBalance === 0
            ? copy.even
            : rich(b.myBalance > 0 ? copy.owedPrefix : copy.owePrefix, {
                amount: <strong className="font-bold text-ink">{money(Math.abs(b.myBalance), b.baseCurrency)}</strong>,
              })}
        </p>
      </header>

      {!active && (
        <section aria-label={copy.tripState} className="flex flex-col gap-1 rounded-[28px] bg-tint px-5 py-4.5">
          <p className="text-[15px] font-semibold">
            {closed ? copy.closedTitle : copy.settlingTitle}
            {b.frozenAt && <span className="font-normal text-muted">{f(copy.frozenSince, { day: i.shortDay(b.frozenAt) })}</span>}
          </p>
          <p className="text-sm text-ink-2">
            {closed
              ? copy.closedBody
              : f(copy.settlingBody, { reviewed: reviewedOk, people })}
          </p>
        </section>
      )}

      {active && (
        <div className="flex flex-col gap-2.5">
          <nav aria-label={copy.howToSettle} className="grid grid-cols-3 gap-1 rounded-full bg-tint p-1">
            {MODES.map((m) => (
              <Link
                key={m}
                href={`/t/${tripId}/cuentas?modo=${m}`}
                aria-current={m === mode ? "page" : undefined}
                className={`flex min-h-[42px] items-center justify-center rounded-full text-[13px] font-semibold ${m === mode ? "bg-surface shadow-card" : "text-muted"}`}
              >
                {copy.modes[m]}
              </Link>
            ))}
          </nav>
          <p className="px-2 text-sm text-muted">
            {copy.modes[`${mode}Hint`]}
            {mode === "hub" && !trip.hubSeatId && copy.pickHub}
          </p>
        </div>
      )}

      <section aria-label={copy.plan} className="flex flex-col gap-2.5">
        <h2 className="px-1 text-sm font-semibold text-muted">
          {plural(copy.transfers, b.plan.length)}
          {closed && b.plan.length > 0 && copy.notDone}
        </h2>
        <ul className="rounded-3xl bg-surface px-4.5 py-1 shadow-card">
          {b.plan.map((x) => (
            <TransferRow
              key={`${x.from}-${x.to}`}
              tripId={tripId}
              tripName={trip.name}
              currency={b.baseCurrency}
              transfer={{ ...x, pendingAmount: b.pending.find((p) => p.id === x.pendingSettlementId)?.baseAmount }}
              mySeatId={b.mySeatId}
              names={names}
              myHandles={myHandles}
              theirHandles={handlesOf(x.to)}
              initiallyOpen={x === openKey}
              readOnly={closed}
              potIHold={potIHold}
            />
          ))}
          {b.plan.length === 0 && <li className="py-4 text-muted">{copy.allSquare}</li>}
        </ul>
      </section>

      {looseRows.length > 0 && (
        <section aria-label={copy.toConfirm} className="flex flex-col gap-2.5">
          <h2 className="px-1 text-sm font-semibold text-muted">{copy.toConfirm}</h2>
          <ul className="rounded-3xl bg-surface px-4.5 py-1 shadow-card">
            {looseRows.map((x) => (
              <TransferRow
                key={x.pendingSettlementId}
                tripId={tripId}
                tripName={trip.name}
                currency={b.baseCurrency}
                transfer={x}
                mySeatId={b.mySeatId}
                names={names}
                myHandles={myHandles}
                theirHandles={handlesOf(x.to)}
                potIHold={potIHold}
              />
            ))}
          </ul>
        </section>
      )}

      {b.pot && (
        <PotSection
          tripId={tripId}
          currency={b.baseCurrency}
          pot={b.pot}
          mySeatId={b.mySeatId}
          names={names}
          people={trip.seats.filter((s) => s.status === "active" && !s.awaitingApproval).map((s) => ({ id: s.id as string, name: s.displayName }))}
          readOnly={closed}
        />
      )}

      <section aria-label={copy.perPerson} className="flex flex-col gap-3 px-1">
        <h2 className="text-sm font-semibold text-muted">{copy.perPerson}</h2>
        {[...b.balances]
          .sort((x, y) => y.balance - x.balance)
          .map((x) => (
            <div key={x.seatId} className="grid grid-cols-[64px_1fr_104px] items-center gap-2.5 text-sm">
              <span className="font-medium">{nameOf(x.seatId)}</span>
              <span className="relative h-2 overflow-hidden rounded-full bg-tint">
                <span
                  className={`absolute inset-y-0 left-0 rounded-full ${x.balance >= 0 ? "bg-ink" : "bg-accent"}`}
                  style={{ width: `${Math.max(3, Math.round((Math.abs(x.balance) / max) * 100))}%` }}
                />
              </span>
              <span className={`tabular text-right font-semibold ${x.balance < 0 ? "text-accent-text" : ""}`}>
                {x.balance > 0 ? "+" : ""}
                {money(x.balance, b.baseCurrency)}
              </span>
            </div>
          ))}
      </section>

      <HeldChanges tripId={tripId} items={heldList} canDecide={canManage} />

      {canManage && questions.length > 0 && (
        <section aria-label={copy.questions} className="flex flex-col gap-2.5">
          <h2 className="px-1 text-[15px] font-semibold">{copy.questionsTitle}</h2>
          <ul className="flex flex-col gap-2">
            {questions.map((q) => (
              <li key={q.seatId} className="flex flex-col gap-1 rounded-[22px] bg-surface px-4.5 py-4 shadow-card">
                <span className="text-[13px] font-semibold text-muted">{nameOf(q.seatId)}</span>
                <span className="text-[15px]">{q.note}</span>
              </li>
            ))}
          </ul>
          <p className="px-1 text-[13px] text-muted">{copy.questionsHint}</p>
        </section>
      )}

      <SummaryCard tripId={tripId} tripName={trip.name} url={summaryUrl} canManage={canManage} />

      {canManage && active && (
        <section aria-label={copy.settleLabel} className="flex flex-col gap-3 pt-2">
          <div className="flex flex-col gap-1 px-1">
            <h2 className="text-[15px] font-semibold">{copy.backHome}</h2>
            <p className="text-sm text-muted">{copy.backHomeBody}</p>
          </div>
          <StartSettling tripId={tripId} />
        </section>
      )}

      {canManage && b.phase === "settling" && (
        <section aria-label={copy.closeLabel} className="flex flex-col gap-3 pt-2">
          <div className="flex flex-col gap-1 px-1">
            <h2 className="text-[15px] font-semibold">{copy.closeTitle}</h2>
            <p className="text-sm text-muted">
              {blockers.length
                ? f(copy.closeBlocked, { list: i.list(blockers) })
                : copy.closeReady}
            </p>
          </div>
          {blockers.length === 0 && <CloseTrip tripId={tripId} warnings={warnings} />}
        </section>
      )}

      {closed && me?.role === "owner" && (
        <section aria-label={copy.reopenLabel} className="pt-2">
          <ReopenTrip tripId={tripId} />
        </section>
      )}
    </main>
  );
}
