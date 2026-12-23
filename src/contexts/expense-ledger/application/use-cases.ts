import type { Clock } from "@/shared-kernel/clock";
import { conflict, forbidden, invalidState, notFound, validationError } from "@/shared-kernel/errors";
import { FxRate } from "@/shared-kernel/money/fx-rate";
import { isCurrencyCode } from "@/shared-kernel/money/currency";
import { ExpenseId, SplitGroupId, type IdGenerator, type PrincipalId, type SeatId, type TripId } from "@/shared-kernel/ids";
import { attempt, type Result } from "@/shared-kernel/result";
import { Expense, type Category, type Context, type ExpenseEffect, type ExpenseType, type MoneyInput } from "../domain/expense";
import type { FxInput } from "../domain/money-block";
import type { HeldChange } from "../domain/held-change";
import { isAdminSeat } from "../domain/trip-view";
import { evaluateGuards, type ExpenseWarning } from "../domain/guards";
import { SplitGroup } from "../domain/split-group";
import { suggestSplit } from "../domain/split-suggestion";
import {
  assertReceiptImage,
  isPdf,
  assertReceiptPaths,
  prefillFromReading,
  type ReceiptImage,
  type ReceiptPrefill,
} from "../domain/receipt";
import type {
  ExpenseMoneyChanged,
  ExpenseRepository,
  FxRateProvider,
  HeldChangeRepository,
  LedgerEventPublisher,
  ReopenCheck,
  MembershipReader,
  ReceiptCompressor,
  ReceiptReader,
  ReceiptStore,
  SplitGroupRepository,
} from "./ports";

/** A rate typed by hand: a positive decimal string ("3900", "59.5"), checked before it reaches the domain. */
function manualRate(rate: string): string {
  try {
    FxRate.parse(rate);
    return rate;
  } catch {
    throw validationError("rate_invalid");
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ExpenseLedgerDeps {
  expenses: ExpenseRepository;
  splitGroups: SplitGroupRepository;
  membership: MembershipReader;
  receipts: ReceiptStore;
  /** Optional: reads receipt photos; without it photos are attached but not read. */
  reader?: ReceiptReader | null;
  /** Shrinks the stored copy of receipt photos; absent stores them as uploaded. */
  compressor?: ReceiptCompressor | null;
  /** Optional: who hears about saved money changes. */
  events?: LedgerEventPublisher;
  /** Optional: daily FX rates; without it foreign-currency expenses wait for a rate ("tasa pendiente"). */
  rates?: FxRateProvider | null;
  /** Optional: R14 approvals while Liquidando (both needed). */
  held?: HeldChangeRepository | null;
  reopenCheck?: ReopenCheck | null;
  ids: IdGenerator;
  clock: Clock;
}

export interface ExpenseDTO {
  id: ExpenseId;
  type: ExpenseType;
  status: "draft" | "complete" | "deleted";
  category: Category;
  title: string | null;
  occurredAt: string;
  currency: string | null;
  amount: number | null;
  baseAmount: number | null;
  ratePending: boolean;
  /** "1 <currency> = fxRate <base>", frozen; null in the base currency or while pending. */
  fxRate: string | null;
  fxSource: "same_currency" | "api" | "manual" | "card_charge" | null;
  payers: Array<{ seatId: SeatId; amount: number }>;
  shares: Array<{ seatId: SeatId; amount: number; baseAmount: number | null }>;
  /** My share in base units; null if I'm not in it or while the rate is pending. */
  myShare: number | null;
  /** What I paid out of pocket, in base units; null if I paid none of it or while the rate is pending. */
  myPaid: number | null;
  /** Whether I'm among the people who paid (true even while the rate is pending). */
  paidByMe: boolean;
  /** Whether I'm among the people it's split between. */
  includesMe: boolean;
  /** Returned by a change that R14 held for approval (it isn't saved yet). */
  held?: boolean;
  moneyVersion: number;
  createdBy: SeatId;
  receiptCount: number;
}

export function toExpenseDTO(expense: Expense, mySeatId: SeatId | null): ExpenseDTO {
  const money = expense.money;
  const mine = mySeatId && money ? money.shareOf(mySeatId) : undefined;
  const paid = mySeatId ? money?.props.payers.find((p) => p.seatId === mySeatId) : undefined;
  return {
    id: expense.id,
    type: expense.type,
    status: expense.status,
    category: expense.category,
    title: expense.title,
    occurredAt: expense.occurredAt.toISOString(),
    currency: money?.props.currency ?? null,
    amount: money?.props.amount ?? null,
    baseAmount: money?.props.baseAmount ?? null,
    ratePending: money?.ratePending ?? false,
    fxRate: money && money.props.currency !== money.props.baseCurrency ? money.props.fxRate : null,
    fxSource: money?.props.fxSource ?? null,
    payers: money?.props.payers.map((p) => ({ seatId: p.seatId, amount: p.amount })) ?? [],
    shares: money?.props.shares.map((s) => ({ seatId: s.seatId, amount: s.amount, baseAmount: s.baseAmount })) ?? [],
    myShare: mine ? mine.baseAmount : null,
    myPaid: paid ? paid.baseAmount : null,
    paidByMe: paid !== undefined,
    includesMe: mine !== undefined,
    moneyVersion: expense.moneyVersion,
    createdBy: expense.createdBy,
    receiptCount: expense.toPrimitives().receiptPaths.length,
  };
}

export interface SpendingDTO {
  /** What I paid out of pocket. */
  paid: number;
  /** What I consumed: my share of every expense I'm in. */
  share: number;
  /** What the whole trip cost. */
  trip: number;
  /** Expenses I paid that aren't in `paid` yet because they have no rate. */
  paidPending: number;
}

/** My totals over a trip's expenses, in base units. Money received (refunds) subtracts; drafts don't count. */
export function spendingOf(expenses: readonly ExpenseDTO[]): SpendingDTO {
  const totals: SpendingDTO = { paid: 0, share: 0, trip: 0, paidPending: 0 };
  for (const e of expenses) {
    if (e.status !== "complete") continue;
    const sign = e.type === "money_received" ? -1 : 1;
    totals.paid += sign * (e.myPaid ?? 0);
    totals.share += sign * (e.myShare ?? 0);
    totals.trip += sign * (e.baseAmount ?? 0);
    if (e.paidByMe && e.ratePending) totals.paidPending++;
  }
  return totals;
}

export interface HeldChangeDTO {
  id: string;
  expenseId: ExpenseId;
  kind: HeldChange["kind"];
  title: string | null;
  category: Category;
  currency: string | null;
  amount: number | null;
  by: SeatId;
  at: string;
}

function toHeldChangeDTO(h: HeldChange): HeldChangeDTO {
  const p = h.proposed;
  return {
    id: h.id,
    expenseId: h.expenseId,
    kind: h.kind,
    title: p.title,
    category: p.category,
    currency: p.money?.currency ?? null,
    amount: p.money?.amount ?? null,
    by: h.by,
    at: h.at.toISOString(),
  };
}

export interface SplitGroupDTO {
  id: SplitGroupId;
  name: string;
  seatIds: SeatId[];
  canDelete: boolean;
}

export interface QuickAddDefaultsDTO {
  participants: SeatId[];
  sameAsLast: SeatId[] | null;
  preselected: boolean;
  groups: SplitGroupDTO[];
}

export interface ExpenseDetailDTO extends ExpenseDTO {
  splitMethod: "equal" | "exact" | null;
  notes: string | null;
  history: Array<{ at: string; by: SeatId; kind: string; moneyVersion: number }>;
}

/** Application service for the expense-ledger context. */
export class ExpenseLedgerUseCases {
  constructor(private readonly deps: ExpenseLedgerDeps) {}

  private async context(principalId: PrincipalId, tripId: TripId): Promise<Context> {
    const trip = await this.deps.membership.getTripView(tripId);
    if (!trip) throw notFound("trip_not_found");
    const actor = await this.deps.membership.seatOf(tripId, principalId);
    if (!actor) throw forbidden("not_a_member");
    return { actor, trip, now: this.deps.clock.now() };
  }

  /**
   * Best effort after the save: the expense is already stored, so a failing listener must not turn
   * a successful action into an error the user would retry (and duplicate).
   */
  private async publish(kind: ExpenseMoneyChanged["kind"], expense: Expense, ctx: Context, before: ExpenseEffect | null) {
    const after = expense.effect;
    if (!this.deps.events || (!before && !after)) return;
    try {
      await this.deps.events.moneyChanged({
        tripId: expense.tripId,
        expenseId: expense.id,
        kind,
        title: expense.title,
        category: expense.category,
        by: ctx.actor,
        at: ctx.now,
        before,
        after,
      });
    } catch (error) {
      console.error("ledger event listener failed", error);
    }
  }

  /**
   * Saves a money change and tells settlement, unless R14 holds it: while Liquidando, a change by
   * a non-admin that would move a settled person's balance waits for an admin. Returns true if held.
   */
  private async commit(
    kind: ExpenseMoneyChanged["kind"],
    expense: Expense,
    ctx: Context,
    before: ExpenseEffect | null,
    expectedVersion: number | null,
  ): Promise<boolean> {
    if (await this.mustHold(kind, expense, ctx, before)) {
      await this.deps.held!.add({
        id: this.deps.ids.next(),
        tripId: expense.tripId,
        expenseId: expense.id,
        kind,
        proposed: expense.toPrimitives(),
        baseVersion: expectedVersion,
        by: ctx.actor,
        at: ctx.now,
      });
      return true;
    }
    await this.deps.expenses.save(expense, expectedVersion);
    await this.publish(kind, expense, ctx, before);
    return false;
  }

  private async mustHold(kind: ExpenseMoneyChanged["kind"], expense: Expense, ctx: Context, before: ExpenseEffect | null) {
    if (!this.deps.held || !this.deps.reopenCheck) return false;
    if (ctx.trip.status !== "settling" || isAdminSeat(ctx.trip, ctx.actor)) return false;
    const after = expense.effect;
    if (!before && !after) return false;
    return this.deps.reopenCheck.reopens({
      tripId: expense.tripId,
      expenseId: expense.id,
      kind,
      title: expense.title,
      category: expense.category,
      by: ctx.actor,
      at: ctx.now,
      before,
      after,
    });
  }

  /** Changes waiting for approval: all of them for admins, your own for everyone else. */
  listHeldChanges(principalId: PrincipalId, tripId: TripId): Promise<Result<HeldChangeDTO[]>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      if (!this.deps.held) return [];
      const admin = isAdminSeat(ctx.trip, ctx.actor);
      const all = await this.deps.held.list(tripId);
      return all.filter((h) => admin || h.by === ctx.actor).map(toHeldChangeDTO);
    });
  }

  /** An admin applies a held change, unless the expense changed since (then it's dropped). */
  approveHeldChange(principalId: PrincipalId, tripId: TripId, id: string): Promise<Result<void>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      if (!isAdminSeat(ctx.trip, ctx.actor)) throw forbidden("held_approve_admin_only");
      const held = this.deps.held ? await this.deps.held.get(tripId, id) : null;
      if (!held) throw notFound("held_not_pending");
      const current = held.baseVersion === null ? null : await this.deps.expenses.get(held.expenseId);
      if (held.baseVersion !== null && current?.moneyVersion !== held.baseVersion) {
        await this.deps.held!.delete(tripId, id);
        throw conflict("held_stale");
      }
      const proposed = Expense.fromPrimitives(held.proposed);
      await this.deps.expenses.save(proposed, held.baseVersion);
      await this.deps.held!.delete(tripId, id);
      await this.publish(held.kind, proposed, { ...ctx, actor: held.by }, current?.effect ?? null);
    });
  }

  /** An admin turns it down, or its author withdraws it. */
  rejectHeldChange(principalId: PrincipalId, tripId: TripId, id: string): Promise<Result<void>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const held = this.deps.held ? await this.deps.held.get(tripId, id) : null;
      if (!held) throw notFound("held_not_pending");
      if (held.by !== ctx.actor && !isAdminSeat(ctx.trip, ctx.actor)) throw forbidden("held_reject_forbidden");
      await this.deps.held!.delete(tripId, id);
    });
  }

  /** For closing: how many changes still wait for approval. */
  async heldCount(tripId: TripId): Promise<number> {
    return this.deps.held ? (await this.deps.held.list(tripId)).length : 0;
  }

  private async load(tripId: TripId, expenseId: ExpenseId): Promise<Expense> {
    const expense = await this.deps.expenses.get(expenseId);
    if (!expense || expense.tripId !== tripId) throw notFound("expense_not_found");
    return expense;
  }

  /** The expense's day where the group is (rates are daily). */
  private static rateDay(at: Date) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(at);
  }

  /** A rate from the provider for a foreign-currency amount, or undefined ("tasa pendiente"). */
  private async fetchFx(currency: string, baseCurrency: string, at: Date): Promise<FxInput | undefined> {
    if (currency === baseCurrency || !this.deps.rates) return undefined;
    try {
      const rate = await this.deps.rates.rateFor(currency, baseCurrency, ExpenseLedgerUseCases.rateDay(at));
      return rate ? { kind: "rate", rate, source: "api" } : undefined;
    } catch (error) {
      console.error("fx rate lookup failed", error);
      return undefined;
    }
  }

  /**
   * The rate a money edit keeps: the frozen one (R: rates never move after creation), or the
   * card charge when the total didn't change. A new currency or a pending rate asks the provider.
   */
  private async keptFx(expense: Expense, input: MoneyInput, baseCurrency: string): Promise<FxInput | undefined> {
    if (input.fx || input.currency === baseCurrency) return input.fx;
    const m = expense.money?.props;
    if (m && m.currency === input.currency && m.fxRate) {
      if (m.fxSource === "card_charge" && m.amount === input.amount && m.baseAmount !== null) {
        return { kind: "card_charge", baseAmount: m.baseAmount };
      }
      return { kind: "rate", rate: m.fxRate, source: m.fxSource === "api" ? "api" : "manual" };
    }
    return this.fetchFx(input.currency, baseCurrency, expense.occurredAt);
  }

  /** Quick add's "≈ $98.000 COP" preview: today's rate from the provider, or null. */
  quoteRate(principalId: PrincipalId, tripId: TripId, currency: string): Promise<Result<{ rate: string | null }>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      if (!isCurrencyCode(currency)) throw validationError("currency_unsupported");
      const fx = await this.fetchFx(currency, ctx.trip.baseCurrency, ctx.now);
      return { rate: currency === ctx.trip.baseCurrency ? "1" : fx?.kind === "rate" ? fx.rate : null };
    });
  }

  /**
   * Sets a foreign-currency expense's base amount: what the card actually charged, or (without
   * one) the provider's rate for the expense's day, e.g. to settle a "tasa pendiente".
   */
  setExpenseRate(
    principalId: PrincipalId,
    tripId: TripId,
    expenseId: ExpenseId,
    expectedVersion: number,
    /** What the card charged, a rate typed by hand (cash exchanged), or neither: look it up again. */
    input: { cardCharge?: number | null; rate?: string | null },
  ): Promise<Result<ExpenseDTO>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const expense = await this.load(tripId, expenseId);
      const m = expense.money?.props;
      if (!m || m.currency === ctx.trip.baseCurrency) throw invalidState("expense_in_base_currency");
      const fx: FxInput | undefined =
        input.cardCharge != null
          ? { kind: "card_charge", baseAmount: input.cardCharge }
          : input.rate != null
            ? { kind: "rate", rate: manualRate(input.rate), source: "manual" }
            : await this.fetchFx(m.currency, ctx.trip.baseCurrency, expense.occurredAt);
      if (!fx) throw invalidState("rate_unavailable");
      const effect = expense.effect;
      expense.changeMoney(expectedVersion, { currency: m.currency, amount: m.amount, fx }, ctx);
      const held = await this.commit("edited", expense, ctx, effect, expectedVersion);
      return { ...toExpenseDTO(expense, ctx.actor), held };
    });
  }

  recordExpense(
    principalId: PrincipalId,
    tripId: TripId,
    input: MoneyInput & {
      type?: ExpenseType;
      category?: Category;
      title?: string | null;
      occurredAt?: Date;
      receiptPaths?: string[];
      /**
       * Set by a phone that saved the expense offline: retrying with the same id never records it
       * twice (the first copy is returned instead).
       */
      clientId?: string;
    },
  ): Promise<Result<{ expense: ExpenseDTO; warnings: ExpenseWarning[] }>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      if (input.clientId !== undefined) {
        if (!UUID.test(input.clientId)) throw validationError("expense_client_id_invalid");
        const already = await this.alreadyRecorded(tripId, ExpenseId(input.clientId), ctx);
        if (already) return { expense: already, warnings: [] };
      }
      assertReceiptPaths(input.receiptPaths ?? [], tripId);
      if (input.fx?.kind === "rate" && input.fx.source === "manual") manualRate(input.fx.rate);
      const fx = input.fx ?? (await this.fetchFx(input.currency, ctx.trip.baseCurrency, input.occurredAt ?? ctx.now));
      const id = ExpenseId(input.clientId ?? this.deps.ids.next());
      const expense = Expense.record({ ...input, fx, id }, ctx);
      const others = await this.deps.expenses.listByTrip(tripId);
      const held = await this.commit("created", expense, ctx, null, null);
      return { expense: { ...toExpenseDTO(expense, ctx.actor), held }, warnings: evaluateGuards(expense, others) };
    });
  }

  /** A retried offline save: the expense as already recorded (or waiting for approval), if any. */
  private async alreadyRecorded(tripId: TripId, id: ExpenseId, ctx: Context): Promise<ExpenseDTO | null> {
    const stored = await this.deps.expenses.get(id);
    if (stored) {
      if (stored.tripId !== tripId) throw validationError("expense_client_id_invalid");
      return { ...toExpenseDTO(stored, ctx.actor), held: false };
    }
    const waiting = (await this.deps.held?.list(tripId))?.find((h) => h.expenseId === id && h.kind === "created");
    return waiting ? { ...toExpenseDTO(Expense.fromPrimitives(waiting.proposed), ctx.actor), held: true } : null;
  }

  snapReceiptDraft(principalId: PrincipalId, tripId: TripId, receiptPath: string): Promise<Result<ExpenseDTO>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const expense = Expense.draft({ id: ExpenseId(this.deps.ids.next()), receiptPath }, ctx);
      await this.deps.expenses.save(expense, null);
      return toExpenseDTO(expense, ctx.actor);
    });
  }

  completeDraft(
    principalId: PrincipalId,
    tripId: TripId,
    expenseId: ExpenseId,
    input: MoneyInput & { category?: Category; title?: string | null },
  ): Promise<Result<ExpenseDTO>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const expense = await this.load(tripId, expenseId);
      const before = expense.moneyVersion;
      const effect = expense.effect;
      expense.completeDraft(input, ctx);
      const held = await this.commit("created", expense, ctx, effect, before);
      return { ...toExpenseDTO(expense, ctx.actor), held };
    });
  }

  editExpenseMoney(
    principalId: PrincipalId,
    tripId: TripId,
    expenseId: ExpenseId,
    expectedVersion: number,
    input: MoneyInput,
  ): Promise<Result<ExpenseDTO>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const expense = await this.load(tripId, expenseId);
      const effect = expense.effect;
      const fx = await this.keptFx(expense, input, ctx.trip.baseCurrency);
      expense.changeMoney(expectedVersion, { ...input, fx }, ctx);
      const held = await this.commit("edited", expense, ctx, effect, expectedVersion);
      return { ...toExpenseDTO(expense, ctx.actor), held };
    });
  }

  deleteExpense(principalId: PrincipalId, tripId: TripId, expenseId: ExpenseId): Promise<Result<{ held: boolean }>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const expense = await this.load(tripId, expenseId);
      const version = expense.moneyVersion;
      const effect = expense.effect;
      expense.delete(ctx);
      return { held: await this.commit("deleted", expense, ctx, effect, version) };
    });
  }

  listTripExpenses(principalId: PrincipalId, tripId: TripId): Promise<Result<ExpenseDTO[]>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const all = await this.deps.expenses.listByTrip(tripId);
      return all
        .filter((e) => e.status !== "deleted")
        .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
        .map((e) => toExpenseDTO(e, ctx.actor));
    });
  }

  /**
   * "Foto de la factura" in quick add: stores the photo under the trip and, when a reader is
   * configured, reads it to pre-fill the form. Nothing is recorded until the person saves.
   */
  scanReceipt(
    principalId: PrincipalId,
    tripId: TripId,
    image: ReceiptImage,
  ): Promise<Result<ReceiptPrefill & { receiptPath: string; read: boolean }>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      if (ctx.trip.status === "closed") throw invalidState("trip_closed");
      assertReceiptImage(image);
      const reader = this.deps.reader;
      // Reading uses the photo as uploaded; storing keeps a small copy. Both at once.
      const [receiptPath, reading] = await Promise.all([
        this.storeReceipt(tripId, image),
        reader
          ? reader.read(image, { baseCurrency: ctx.trip.baseCurrency }).catch((error) => {
              // The photo is stored and stays attached; the person just types the amount.
              console.error("receipt reader failed", error);
              return null;
            })
          : Promise.resolve(null),
      ]);
      if (!reader) return { receiptPath, read: false, amount: null, currency: null, title: null, category: null, note: null };
      return { receiptPath, read: reading !== null, ...prefillFromReading(reading, ctx.trip.baseCurrency) };
    });
  }

  /** A photo saved offline, uploaded later: stored (compressed) without reading it. */
  uploadReceipt(principalId: PrincipalId, tripId: TripId, image: ReceiptImage): Promise<Result<{ receiptPath: string }>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      if (ctx.trip.status === "closed") throw invalidState("trip_closed");
      assertReceiptImage(image);
      return { receiptPath: await this.storeReceipt(tripId, image) };
    });
  }

  private async storeReceipt(tripId: TripId, image: ReceiptImage): Promise<string> {
    let kept = image;
    try {
      // PDFs are kept as uploaded: they are already small, and their text must stay intact.
      if (this.deps.compressor && !isPdf(image)) kept = await this.deps.compressor.forStorage(image);
    } catch (error) {
      console.error("receipt compression failed, storing as uploaded", error);
    }
    return this.deps.receipts.put(tripId, this.deps.ids.next(), kept);
  }

  /** One expense with its split method and full history (Gastos › detalle). */
  getExpense(principalId: PrincipalId, tripId: TripId, expenseId: ExpenseId): Promise<Result<ExpenseDetailDTO>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const expense = await this.load(tripId, expenseId);
      if (expense.status === "deleted") throw notFound("expense_deleted");
      const p = expense.toPrimitives();
      return {
        ...toExpenseDTO(expense, ctx.actor),
        splitMethod: p.money?.splitMethod ?? null,
        notes: p.notes,
        history: p.history.map((h) => ({ at: h.at.toISOString(), by: h.by, kind: h.kind, moneyVersion: h.moneyVersion })),
      };
    });
  }

  /** A short-lived link to an expense's receipt photo, for members of the trip. */
  receiptUrl(principalId: PrincipalId, tripId: TripId, expenseId: ExpenseId, index = 0): Promise<Result<string>> {
    return attempt(async () => {
      await this.context(principalId, tripId);
      const expense = await this.load(tripId, expenseId);
      const path = expense.toPrimitives().receiptPaths[index];
      const url = path ? await this.deps.receipts.signedUrl(path) : null;
      if (!url) throw notFound("receipt_missing");
      return url;
    });
  }

  /** Split presets for quick add: the smart default, "Igual que el último" and saved groups. */
  getQuickAddDefaults(principalId: PrincipalId, tripId: TripId): Promise<Result<QuickAddDefaultsDTO>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const [expenses, groups] = await Promise.all([
        this.deps.expenses.listByTrip(tripId),
        this.deps.splitGroups.listByTrip(tripId),
      ]);
      return { ...suggestSplit(expenses, ctx.trip, ctx.now), groups: this.groupDTOs(groups, ctx) };
    });
  }

  saveSplitGroup(principalId: PrincipalId, tripId: TripId, input: { name: string; seatIds: SeatId[] }): Promise<Result<SplitGroupDTO>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const existing = await this.deps.splitGroups.listByTrip(tripId);
      const group = SplitGroup.create({ id: SplitGroupId(this.deps.ids.next()), ...input }, ctx, existing);
      await this.deps.splitGroups.add(group);
      return this.groupDTOs([group], ctx)[0];
    });
  }

  deleteSplitGroup(principalId: PrincipalId, tripId: TripId, id: SplitGroupId): Promise<Result<void>> {
    return attempt(async () => {
      const ctx = await this.context(principalId, tripId);
      const group = (await this.deps.splitGroups.listByTrip(tripId)).find((g) => g.id === id);
      if (!group) throw notFound("group_not_found");
      group.assertCanDelete(ctx);
      await this.deps.splitGroups.delete(tripId, id);
    });
  }

  private groupDTOs(groups: SplitGroup[], ctx: Context): SplitGroupDTO[] {
    return groups.flatMap((g) => {
      const seatIds = g.activeSeats(ctx);
      if (seatIds.length < 2) return [];
      let canDelete = true;
      try {
        g.assertCanDelete(ctx);
      } catch {
        canDelete = false;
      }
      return [{ id: g.id, name: g.name, seatIds, canDelete }];
    });
  }
}
