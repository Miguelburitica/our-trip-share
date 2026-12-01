import { DAY } from "@/shared-kernel/clock";
import { forbidden, invalidState, validationError } from "@/shared-kernel/errors";
import type { SeatId, SettlementId, TripId } from "@/shared-kernel/ids";
import { isCurrencyCode, type CurrencyCode } from "@/shared-kernel/money/currency";
import { assertUnits } from "@/shared-kernel/money/money";

export const SETTLEMENT_METHODS = ["cash", "breb", "nequi", "daviplata", "bank", "paypal", "offset"] as const;
export type SettlementMethod = (typeof SETTLEMENT_METHODS)[number];
export type SettlementStatus = "pending" | "confirmed" | "disputed" | "reversed";

export const AUTO_CONFIRM_AFTER = 3 * DAY;

export interface SettlementProps {
  id: SettlementId;
  tripId: TripId;
  from: SeatId;
  to: SeatId;
  amount: number;
  currency: CurrencyCode;
  baseAmount: number;
  method: SettlementMethod;
  note: string | null;
  recordedBy: SeatId;
  recordedAt: Date;
  status: SettlementStatus;
  resolvedAt: Date | null;
  resolvedBy: SeatId | null;
}

export interface Actor {
  readonly seatId: SeatId;
  readonly isAdmin: boolean;
  /** La vaca's seat when this person keeps it: they send and receive for it. */
  readonly holderOf?: SeatId | null;
}

/** The actor is `seat`, or keeps the pot that `seat` is. */
const actsAs = (actor: Actor, seat: SeatId) => actor.seatId === seat || (actor.holderOf != null && actor.holderOf === seat);

/**
 * Aggregate: money a seat says it paid to another.
 * State machine: pending → confirmed | disputed; disputed → pending; confirmed → reversed.
 */
export class Settlement {
  private constructor(private props: SettlementProps) {}

  static record(
    input: {
      id: SettlementId;
      tripId: TripId;
      from: SeatId;
      to: SeatId;
      amount: number;
      currency: string;
      baseAmount: number;
      method: string;
      note?: string | null;
    },
    actor: Actor,
    now: Date,
  ): Settlement {
    if (input.from === input.to) throw validationError("settlement_self");
    const involved = actsAs(actor, input.from) || actsAs(actor, input.to);
    if (!involved && !actor.isAdmin) throw forbidden("settlement_not_involved");
    if (!isCurrencyCode(input.currency)) throw validationError("currency_unsupported");
    if (!(SETTLEMENT_METHODS as readonly string[]).includes(input.method)) throw validationError("settlement_unknown_method");
    const amount = assertUnits(input.amount);
    const baseAmount = assertUnits(input.baseAmount, "baseAmount");
    if (amount <= 0 || baseAmount <= 0) throw validationError("settlement_amount_positive");
    const note = input.note?.trim() || null;
    if (input.method === "offset" && !note) throw validationError("settlement_offset_note");

    const receiverRecorded = actsAs(actor, input.to);
    return new Settlement({
      id: input.id,
      tripId: input.tripId,
      from: input.from,
      to: input.to,
      amount,
      currency: input.currency,
      baseAmount,
      method: input.method as SettlementMethod,
      note,
      recordedBy: actor.seatId,
      recordedAt: now,
      status: receiverRecorded ? "confirmed" : "pending",
      resolvedAt: receiverRecorded ? now : null,
      resolvedBy: receiverRecorded ? actor.seatId : null,
    });
  }

  static fromPrimitives(props: SettlementProps): Settlement {
    return new Settlement({ ...props });
  }

  confirm(actor: Actor, now: Date) {
    if (!actsAs(actor, this.props.to)) throw forbidden("settlement_confirm_receiver_only");
    if (this.props.status !== "pending") throw invalidState("settlement_not_pending");
    this.resolve("confirmed", actor.seatId, now);
  }

  /** "No me llegó". */
  dispute(actor: Actor, now: Date) {
    if (!actsAs(actor, this.props.to)) throw forbidden("settlement_dispute_receiver_only");
    if (this.props.status !== "pending") throw invalidState("settlement_not_pending");
    this.resolve("disputed", actor.seatId, now);
  }

  resend(actor: Actor, now: Date) {
    if (!actsAs(actor, this.props.from)) throw forbidden("settlement_resend_payer_only");
    if (this.props.status !== "disputed") throw invalidState("settlement_not_disputed");
    this.props.status = "pending";
    this.props.recordedAt = now;
    this.props.resolvedAt = null;
    this.props.resolvedBy = null;
  }

  /** Lazily applied on read or by a scheduled job. Returns true if it changed. */
  autoConfirmIfDue(now: Date): boolean {
    if (this.props.status !== "pending") return false;
    if (now.getTime() - this.props.recordedAt.getTime() < AUTO_CONFIRM_AFTER) return false;
    this.resolve("confirmed", null, now);
    return true;
  }

  /** Corrections never edit a confirmed payment: an admin reverses it. */
  reverse(actor: Actor, now: Date) {
    if (!actor.isAdmin) throw forbidden("settlement_reverse_admin_only");
    if (this.props.status !== "confirmed") throw invalidState("settlement_reverse_confirmed_only");
    this.resolve("reversed", actor.seatId, now);
  }

  private resolve(status: SettlementStatus, by: SeatId | null, now: Date) {
    this.props.status = status;
    this.props.resolvedAt = now;
    this.props.resolvedBy = by;
  }

  get id() {
    return this.props.id;
  }
  get from() {
    return this.props.from;
  }
  get to() {
    return this.props.to;
  }
  get baseAmount() {
    return this.props.baseAmount;
  }
  get status() {
    return this.props.status;
  }
  get recordedAt() {
    return this.props.recordedAt;
  }

  toPrimitives(): SettlementProps {
    return { ...this.props };
  }
}
