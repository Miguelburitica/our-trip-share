import Link from "next/link";
import { cacheLife } from "next/cache";
import { getI18n } from "@/app/i18n/server";
import { rich } from "@/app/i18n/rich";
import { loadTrip } from "../data";
import { SCREEN_LIFE } from "../screen-life";
import { CloseTrip, ReopenTrip, StartSettling } from "./lifecycle";
import { PotSection } from "./pot-section";
import { SummaryCard } from "./summary-card";
import { HeldChanges } from "../held-changes";
import { heldItems } from "../held";
import { requestOrigin } from "@/app/ui/origin";
import { TransferRow } from "./transfer-sheet";
import { BalanceBars } from "../balance-bars";
import { ui } from "@/app/ui/styles";

const MODES = ["simplified", "hub", "direct"] as const;

export default async function Cuentas({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<{ modo?: string; abrir?: string }>;
}) {
  const [{ tripId }, { modo, abrir }] = await Promise.all([params, searchParams]);
  return <CuentasScreen tripId={tripId} modo={modo} abrir={abrir} />;
}

async function CuentasScreen({ tripId: raw, modo, abrir }: { tripId: string; modo?: string; abrir?: string }) {
  "use cache: private";
  cacheLife(SCREEN_LIFE);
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
    <main className={`flex flex-col gap-6 px-5 pt-14 pb-36 ${ui.desk}`}>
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

      <div className={ui.cols}>
      <div className={ui.col}>
      {!active && (
        <section aria-label={copy.tripState} className="flex flex-col gap-1 rounded-[28px] bg-tint px-5 py-4.5 max-lg:order-1">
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
        <div className="flex flex-col gap-2.5 max-lg:order-2">
          <nav aria-label={copy.howToSettle} className="flex flex-wrap gap-1 rounded-[25px] bg-tint p-1">
            {MODES.map((m) => (
              <Link
                key={m}
                href={`/t/${tripId}/cuentas?modo=${m}`}
                aria-current={m === mode ? "page" : undefined}
                className={`flex min-h-[42px] flex-1 items-center justify-center rounded-full px-2.5 text-center text-[13px] whitespace-nowrap font-semibold ${m === mode ? "bg-surface shadow-card" : "text-muted"}`}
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

      <section aria-label={copy.plan} className="flex flex-col gap-2.5 max-lg:order-3">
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
        <section aria-label={copy.toConfirm} className="flex flex-col gap-2.5 max-lg:order-4">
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

      <div className="flex flex-col empty:hidden max-lg:order-7">
        <HeldChanges tripId={tripId} items={heldList} canDecide={canManage} />
      </div>

      {canManage && questions.length > 0 && (
        <section aria-label={copy.questions} className="flex flex-col gap-2.5 max-lg:order-8">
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

      {canManage && active && (
        <section aria-label={copy.settleLabel} className="flex flex-col gap-3 pt-2 max-lg:order-10">
          <div className="flex flex-col gap-1 px-1">
            <h2 className="text-[15px] font-semibold">{copy.backHome}</h2>
            <p className="text-sm text-muted">{copy.backHomeBody}</p>
          </div>
          <StartSettling tripId={tripId} />
        </section>
      )}

      {canManage && b.phase === "settling" && (
        <section aria-label={copy.closeLabel} className="flex flex-col gap-3 pt-2 max-lg:order-11">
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
        <section aria-label={copy.reopenLabel} className="pt-2 max-lg:order-12">
          <ReopenTrip tripId={tripId} />
        </section>
      )}
      </div>
      <div className={ui.col}>
      <section aria-label={copy.perPerson} className="flex flex-col gap-3 px-1 max-lg:order-6">
        <h2 className="text-sm font-semibold text-muted">{copy.perPerson}</h2>
        <BalanceBars rows={b.balances.map((x) => ({ id: x.seatId, name: nameOf(x.seatId), balance: x.balance, amount: money(x.balance, b.baseCurrency) }))} />
      </section>

      {b.pot && (
        <div className="flex flex-col max-lg:order-5">
        <PotSection
          tripId={tripId}
          currency={b.baseCurrency}
          pot={b.pot}
          mySeatId={b.mySeatId}
          names={names}
          people={trip.seats.filter((s) => s.status === "active" && !s.awaitingApproval).map((s) => ({ id: s.id as string, name: s.displayName }))}
          readOnly={closed}
        />
        </div>
      )}

      <div className="flex flex-col empty:hidden max-lg:order-9">
        <SummaryCard tripId={tripId} tripName={trip.name} url={summaryUrl} canManage={canManage} />
      </div>
      </div>
      </div>
    </main>
  );
}
