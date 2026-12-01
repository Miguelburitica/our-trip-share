"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getRequestI18n } from "@/app/i18n/server";
import { plural } from "@/app/i18n/define";
import { requirePrincipal } from "@/composition/auth";
import { getContainer } from "@/composition/server";
import { SeatId, SettlementId, TripId } from "@/shared-kernel/ids";
import type { Result } from "@/shared-kernel/result";

export type SettleResult = { ok: true; warning?: string } | { ok: false; message: string };

async function done<T>(tripId: string, r: Result<T>, warning?: (v: T) => string | undefined): Promise<SettleResult> {
  if (!r.ok) return { ok: false, message: (await getRequestI18n()).error(r.error) };
  revalidatePath(`/t/${tripId}`, "layout");
  return { ok: true, warning: warning?.(r.value) };
}

/**
 * "Ya pagué" (sender, pending) and "Ya me pagó" (receiver, confirmed). Input is untrusted: the
 * settlement context checks that the caller is one of the two seats and validates the method.
 */
export async function recordSettlementAction(input: {
  tripId: string;
  from: string;
  to: string;
  amount: number;
  method: string;
}): Promise<SettleResult> {
  const { id: principal } = await requirePrincipal();
  const c = await getContainer();
  const from = SeatId(String(input.from));
  const to = SeatId(String(input.to));
  const r = await c.settlement.recordSettlement(principal, TripId(input.tripId), { from, to, amount: Number(input.amount), method: String(input.method) });
  if (r.ok && r.value.status === "pending") {
    after(async () => {
      // Money into la vaca is confirmed by whoever holds it.
      const trip = await c.membership.getTrip(principal, TripId(input.tripId));
      const pot = trip.ok ? trip.value.pot : null;
      await c.notifications.settlementRecorded(TripId(input.tripId), {
        from,
        to,
        amount: Number(input.amount),
        pending: true,
        potHolder: pot && pot.seatId === to ? pot.holderSeatId : undefined,
      });
    });
  }
  const { t } = await getRequestI18n();
  return done(input.tripId, r, (v) => (v.overpaymentCredit > 0 ? t.accounts.credit : undefined));
}

export async function confirmSettlementAction(tripId: string, id: string): Promise<SettleResult> {
  const { id: principal } = await requirePrincipal();
  const c = await getContainer();
  return done(tripId, await c.settlement.confirmSettlement(principal, TripId(tripId), SettlementId(String(id))));
}

export async function disputeSettlementAction(tripId: string, id: string): Promise<SettleResult> {
  const { id: principal } = await requirePrincipal();
  const c = await getContainer();
  return done(tripId, await c.settlement.disputeSettlement(principal, TripId(tripId), SettlementId(String(id))));
}

/** "Empezar a liquidar": the trip moves to Liquidando and the plan freezes (R9). */
export async function startSettlingAction(tripId: string): Promise<SettleResult> {
  const { id: principal } = await requirePrincipal();
  const c = await getContainer();
  const started = await c.membership.startSettling(principal, TripId(tripId));
  if (!started.ok) return done(tripId, started);
  // If this fails the plan still freezes on the next read of Cuentas.
  await c.settlement.freezePlan(principal, TripId(tripId));
  after(() => c.notifications.settlingStarted(TripId(tripId), principal));
  return done(tripId, started);
}

export async function closeTripAction(tripId: string): Promise<SettleResult> {
  const { id: principal } = await requirePrincipal();
  const c = await getContainer();
  const r = await c.membership.closeTrip(principal, TripId(tripId));
  if (!r.ok && r.error.code === "invalid_state" && Object.keys(r.error.details).length > 0) {
    const blockers: Record<string, { one: string; other: string }> = (await getRequestI18n()).t.accounts.closeErrors;
    const lines = Object.entries(r.error.details).map(([k, n]) => (blockers[k] ? plural(blockers[k], Number(n)) : k));
    return { ok: false, message: lines.join(". ") };
  }
  return done(tripId, r);
}

export async function reopenTripAction(tripId: string): Promise<SettleResult> {
  const { id: principal } = await requirePrincipal();
  const c = await getContainer();
  return done(tripId, await c.membership.reopenTrip(principal, TripId(tripId)));
}

/** "Revisa tu parte": "Todo bien" or a question for the organizer. */
export async function reviewShareAction(tripId: string, status: "ok" | "question", note?: string): Promise<SettleResult> {
  const { id: principal } = await requirePrincipal();
  const c = await getContainer();
  const r = await c.settlement.reviewMyShare(principal, TripId(tripId), { status: String(status), note: note ? String(note).slice(0, 400) : null });
  if (r.ok && status === "question" && note) after(() => c.notifications.shareQuestion(TripId(tripId), principal, String(note)));
  return done(tripId, r);
}

/** "Compartir resumen": creates (or replaces) the read-only link, or turns it off. */
export async function summaryLinkAction(tripId: string, on: boolean): Promise<SettleResult> {
  const { id: principal } = await requirePrincipal();
  const c = await getContainer();
  if (on) return done(tripId, await c.settlement.createSummaryLink(principal, TripId(tripId)));
  return done(tripId, await c.settlement.revokeSummaryLink(principal, TripId(tripId)));
}
