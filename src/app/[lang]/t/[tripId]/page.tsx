import { Suspense } from "react";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { PendingExpenses } from "@/app/offline/pending-list";
import { dayKey } from "@/app/ui/money";
import { getI18n } from "@/app/i18n/server";
import type { I18n } from "@/app/i18n/i18n";
import type { NoticeDTO } from "@/contexts/settlement/application/use-cases";
import { dismissNoticeAction } from "./actions";
import { loadTrip } from "./data";
import { SCREEN_LIFE } from "./screen-life";
import { ShareDay } from "./resumen-del-dia/share-day";
import { ReviewCard } from "./review-card";
import { BalanceBars } from "./balance-bars";
import { ui } from "@/app/ui/styles";
import { BigAmount } from "@/app/ui/big-amount";
import { spendingOf } from "@/contexts/expense-ledger/application/use-cases";
import { SpendingCard } from "./spending-card";
import { RowAmount } from "./row-amount";

export default async function Inicio({ params }: { params: Promise<{ tripId: string }> }) {
  return <InicioScreen tripId={(await params).tripId} />;
}

async function InicioScreen({ tripId: raw }: { tripId: string }) {
  "use cache: private";
  cacheLife(SCREEN_LIFE);
  const [{ c, principal, tripId, trip, nameOf }, i] = await Promise.all([loadTrip(raw), getI18n()]);
  const { t, f, plural, money } = i;
  const copy = t.home;
  const [balances, expenses, notices, review, held] = await Promise.all([
    c.settlement.getTripBalances(principal, tripId),
    c.ledger.listTripExpenses(principal, tripId),
    c.settlement.listMyNotices(principal, tripId),
    trip.status === "settling" ? c.settlement.getMyShareReview(principal, tripId) : null,
    trip.status === "settling" ? c.ledger.listHeldChanges(principal, tripId) : null,
  ]);
  if (!balances.ok || !expenses.ok || !notices.ok) throw new Error(copy.loadFailed);
  const b = balances.value;
  const owedToMe = b.myBalance > 0;
  const payers = b.plan.filter((t) => t.to === b.mySeatId).map((t) => nameOf(t.from));
  const myDebts = b.plan.filter((t) => t.from === b.mySeatId);
  const mine = owedToMe ? b.plan.filter((t) => t.to === b.mySeatId) : myDebts;
  const potIHold = b.pot && b.pot.holderSeatId === b.mySeatId ? b.pot.seatId : null;
  const pendingForMe = b.pending.filter((p) => p.to === b.mySeatId || p.to === potIHold);
  const drafts = expenses.value.filter((e) => e.status === "draft");
  const me = trip.seats.find((s) => s.id === trip.mySeatId);
  const joinRequests = trip.seats.filter(
    (s) => s.pendingClaim && (me?.role === "owner" || me?.role === "admin" || s.createdBy === trip.mySeatId),
  ).length;
  // Admins see every change waiting for approval; others only their own.
  const heldCount = held?.ok ? held.value.length : 0;
  const lastDay = expenses.value[0] ? dayKey(expenses.value[0].occurredAt) : null;
  const latest = expenses.value.filter((e) => e.status === "complete" && dayKey(e.occurredAt) === lastDay).slice(0, 3);
  const base = `/t/${tripId}`;
  // "Revisa tu parte" until they say "Todo bien" (a question keeps it open).
  const myReview = review?.ok ? review.value : null;
  const reviewing = trip.status === "settling" && myReview?.status !== "ok";
  const myItems = expenses.value
    .filter((e) => e.status === "complete" && e.myShare !== null && e.myShare !== 0)
    .map((e) => ({ id: e.id as string, title: i.expenseTitle(e), share: e.type === "money_received" ? -e.myShare! : e.myShare! }));

  return (
    <main className={`flex flex-col gap-8 px-5 pt-14 pb-36 ${ui.desk}`}>
      <header className="px-1">
        <h1 className="text-[22px] font-bold tracking-tight">{trip.name}</h1>
        <p className="text-sm text-muted">
          {[plural(copy.people, trip.seats.filter((s) => !s.awaitingApproval).length), trip.status === "active" ? "" : t.common.status[trip.status]]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>

      <div className={ui.cols}>
      <div className={ui.col}>
      <Suspense fallback={null}>
        <PendingExpenses />
      </Suspense>

      {reviewing && (
        <ReviewCard
          tripId={tripId}
          currency={b.baseCurrency}
          total={myItems.reduce((sum, i) => sum + i.share, 0)}
          items={myItems}
          question={myReview?.status === "question" ? myReview.note : null}
        />
      )}

      <section aria-label={copy.balanceLabel} className="flex flex-col gap-5 rounded-[28px] bg-tint px-6 py-7">
        <div className="flex flex-col gap-1.5">
          <span className="text-[15px] font-medium text-muted">
            {b.myBalance === 0 ? copy.even : owedToMe ? copy.owed : copy.owe}
          </span>
          <BigAmount className={owedToMe || b.myBalance === 0 ? "" : "text-accent-text"}>{money(Math.abs(b.myBalance), b.baseCurrency)}</BigAmount>
          <span className="text-sm text-muted">
            {owedToMe
              ? i.list(payers)
              : myDebts.map((d) => f(copy.oweTo, { name: nameOf(d.to) })).join(", ")}
            {pendingForMe.length > 0 && ` · ${f(copy.toConfirm, { n: pendingForMe.length })}`}
          </span>
          {b.pot && b.pot.holderSeatId === b.mySeatId && (
            <span className="text-sm font-medium text-ink-2">{f(copy.holdPot, { amount: money(b.pot.cash, b.baseCurrency) })}</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {mine.length > 0 && (
            <Link
              href={mine.length === 1 ? `${base}/cuentas?abrir=${owedToMe ? mine[0].from : mine[0].to}` : `${base}/cuentas`}
              className="flex min-h-[50px] items-center rounded-full bg-accent px-7 text-base font-semibold text-white"
            >
              {owedToMe ? copy.collect : copy.pay}
            </Link>
          )}
          <Link href={`${base}/cuentas`} className="flex min-h-11 items-center text-[15px] font-semibold">
            {copy.seeBalances}
          </Link>
        </div>
      </section>

      {expenses.value.length > 0 && <SpendingCard tripId={tripId} currency={b.baseCurrency} spending={spendingOf(expenses.value)} />}

      {(pendingForMe.length > 0 || drafts.length > 0 || notices.value.length > 0 || joinRequests > 0 || heldCount > 0) && (
        <section aria-label={copy.forYou} className="flex flex-col gap-3">
          <h2 className="px-1 text-[15px] font-semibold">{copy.forYou}</h2>
          {joinRequests > 0 && (
            <Link href={`${base}/viaje`} className="flex items-center gap-3.5 rounded-[22px] bg-surface px-4.5 py-4 shadow-card">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-semibold">
                  {plural(copy.joinRequests, joinRequests)}
                </span>
                <span className="text-sm text-muted">{plural(copy.approveInTrip, joinRequests)}</span>
              </span>
              <Chevron />
            </Link>
          )}
          {heldCount > 0 && (
            <Link href={`${base}/cuentas`} className="flex items-center gap-3.5 rounded-[22px] bg-surface px-4.5 py-4 shadow-card">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-semibold">
                  {plural(copy.heldWaiting, heldCount)}
                </span>
                <span className="text-sm text-muted">{me?.role === "owner" || me?.role === "admin" ? plural(copy.approveInBalances, heldCount) : copy.adminReviews}</span>
              </span>
              <Chevron />
            </Link>
          )}
          {notices.value.slice(0, 3).map((n) => {
            const lines = noticeLines(i, n, nameOf(n.by), b.baseCurrency);
            const text = (
              <>
                <span className="text-[15px] font-semibold text-accent-text">{lines.title}</span>
                <span className="text-sm text-accent-text/80">{lines.detail}</span>
              </>
            );
            return (
            <div key={n.id} role="status" className="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-[22px] bg-accent-soft px-4.5 py-4">
              {n.cause.kind === "deleted" ? (
                <span className="flex min-w-[min(100%,9rem)] flex-1 flex-col">{text}</span>
              ) : (
                <Link href={`${base}/gastos/${n.cause.expenseId}`} className="flex min-w-[min(100%,9rem)] flex-1 flex-col">
                  {text}
                </Link>
              )}
              <form action={dismissNoticeAction.bind(null, tripId, n.id)}>
                <button type="submit" className="flex min-h-11 items-center rounded-full bg-surface px-4 text-sm font-semibold">
                  {copy.gotIt}
                </button>
              </form>
            </div>
          );
          })}
          {(pendingForMe.length > 0 || drafts.length > 0) && (
          <Link href={pendingForMe.length ? `${base}/cuentas` : `${base}/gastos`} className="flex items-center gap-3.5 rounded-[22px] bg-surface px-4.5 py-4 shadow-card">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-semibold">
                {pendingForMe.length
                  ? pendingForMe[0].to === potIHold
                    ? f(copy.saysPotPaid, { name: nameOf(pendingForMe[0].from), amount: money(pendingForMe[0].baseAmount, b.baseCurrency) })
                    : f(copy.saysPaid, { name: nameOf(pendingForMe[0].from), amount: money(pendingForMe[0].baseAmount, b.baseCurrency) })
                  : plural(copy.drafts, drafts.length)}
              </span>
              <span className="text-sm text-muted">
                {pendingForMe.length ? copy.didItArrive : copy.completeIt}
                {pendingForMe.length + drafts.length > 1 && f(copy.andMore, { n: pendingForMe.length + drafts.length - 1 })}
              </span>
            </span>
            <Chevron />
          </Link>
          )}
        </section>
      )}

      </div>

      <div className={ui.col}>
      {latest.length > 0 && (
        <section aria-label={copy.latest} className="flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[15px] font-semibold">{copy.latest}</h2>
            {lastDay && <ShareDay tripId={tripId} day={lastDay} tripName={trip.name} />}
          </div>
          <div className="flex flex-col rounded-[22px] bg-surface px-4.5 py-1.5 shadow-card">
            {latest.map((e) => (
              <div key={e.id} className="flex min-h-[60px] flex-wrap items-center justify-between gap-x-3 py-1.5">
                <span className="flex min-w-[min(100%,8.5rem)] flex-1 flex-col">
                  <span className="line-clamp-2 text-[15px] font-semibold">{i.expenseTitle(e)}</span>
                  <span className="text-[13px] text-muted">{nameOf(e.payers[0]?.seatId)}</span>
                </span>
                {e.ratePending ? (
                  <span className="text-sm text-muted">{copy.ratePending}</span>
                ) : (
                  <RowAmount expense={e} currency={b.baseCurrency} />
                )}
              </div>
            ))}
          </div>
          <Link href={`${base}/gastos`} className="hidden px-1 text-[15px] font-semibold lg:block">
            {copy.seeAllExpenses}
          </Link>
        </section>
      )}

      <section aria-label={copy.groupBalances} className="hidden flex-col gap-3 lg:flex">
        <h2 className="px-1 text-[15px] font-semibold">{copy.groupBalances}</h2>
        <div className="flex flex-col gap-3.5 rounded-[22px] bg-surface px-5 py-5 shadow-card">
          <BalanceBars rows={b.balances.map((x) => ({ id: x.seatId, name: nameOf(x.seatId), balance: x.balance, amount: money(x.balance, b.baseCurrency) }))} />
        </div>
      </section>
      </div>
      </div>
    </main>
  );
}

/** The two lines of a notice card: "Ana anotó que pagaste $18.000" / "Peaje · Revisa que esté bien". */
function noticeLines(i: I18n, n: NoticeDTO, by: string, currency: string): { title: string; detail: string } {
  const { f, t } = i;
  const c = t.home.notice;
  const what = i.expenseTitle({ title: n.cause.title, category: n.cause.category, status: "complete" });
  const m = (units: number) => i.money(units, currency);
  if (n.reason === "paid" && n.paid) {
    const { before, after } = n.paid;
    if (before === 0) return { title: f(c.paidAdded, { by, amount: m(after) }), detail: f(c.checkIt, { what }) };
    if (after > 0) return { title: f(c.paidChanged, { by, amount: m(after) }), detail: f(c.before, { what, amount: m(before) }) };
    if (n.cause.kind === "deleted") return { title: f(c.paidDeleted, { by }), detail: f(c.paidDeletedDetail, { what, amount: m(before) }) };
    return { title: f(c.paidRemoved, { by, amount: m(before) }), detail: f(c.paidRemovedDetail, { what }) };
  }
  return {
    title: f(n.delta < 0 ? c.oweMore : c.owedMore, { amount: m(Math.abs(n.delta)) }),
    detail: f(c[n.cause.kind], { what, by }),
  };
}

function Chevron() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="flex-none text-muted" aria-hidden="true">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
