import { describe, expect, it } from "vitest";
import { fixedClock, DAY } from "@/shared-kernel/clock";
import { PrincipalId, sequentialIds, type SeatId } from "@/shared-kernel/ids";
import { TripMembershipUseCases } from "@/contexts/trip-membership/application/use-cases";
import type { Trip } from "@/contexts/trip-membership/domain/trip";
import { hashTokenService } from "@/contexts/trip-membership/infrastructure/hash-token-service";
import { InMemoryTripRepository } from "@/contexts/trip-membership/infrastructure/in-memory-trip-repository";
import { conflict } from "@/shared-kernel/errors";
import { FixedRateProvider } from "@/contexts/expense-ledger/infrastructure/fixed-rate-provider";
import { spendingOf } from "@/contexts/expense-ledger/application/use-cases";
import { createMemoryContainer } from "./container";
import { DEMO_PRINCIPAL, seedCartagena } from "./demo-seed";

const setup = async () => {
  const clock = fixedClock("2026-11-22T20:00:00-05:00");
  const c = createMemoryContainer({ clock, ids: sequentialIds("id") });
  const tripId = await seedCartagena(c);
  const trip = await c.membership.getTrip(DEMO_PRINCIPAL, tripId);
  if (!trip.ok) throw trip.error;
  const seat = (name: string) => trip.value.seats.find((s) => s.displayName === name)!.id as SeatId;
  return { c, clock, tripId, seat };
};

describe("Use cases wired through the composition root", () => {
  it("reproduces the Cartagena balances and simplified plan end to end", async () => {
    const { c, tripId, seat } = await setup();
    const r = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    if (!r.ok) throw r.error;
    expect(r.value.myBalance).toBe(1_687_000);
    expect(r.value.plan).toHaveLength(5);
    expect(r.value.plan).toContainEqual({ from: seat("Juli"), to: seat("Mateo"), amount: 641_000, pendingSettlementId: null, adjusted: false });
  });

  it("tells what I paid apart from my share", async () => {
    const { c, tripId, seat } = await setup();
    const record = (input: Parameters<typeof c.ledger.recordExpense>[2]) => c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, input);
    const spending = async () => {
      const r = await c.ledger.listTripExpenses(DEMO_PRINCIPAL, tripId);
      if (!r.ok) throw r.error;
      return { list: r.value, totals: spendingOf(r.value) };
    };
    const seeded = await spending();
    // Mateo paid the 2.400.000 Airbnb and nothing else; his share of the trip is 713.000.
    expect(seeded.totals).toEqual({ paid: 2_400_000, share: 713_000, trip: 4_332_000, paidPending: 0 });
    expect(seeded.list.filter((e) => e.paidByMe)).toMatchObject([{ title: "Airbnb Getsemaní", myPaid: 2_400_000, myShare: 400_000 }]);

    // Paid for others: it's mine to have paid, not mine to cover.
    await record({ currency: "COP", amount: 100_000, category: "otro", title: "Souvenirs", split: { method: "equal", participants: [seat("Ana"), seat("Leo")] } });
    // A refund Mateo received takes from both.
    await record({ type: "money_received", currency: "COP", amount: 60_000, split: { method: "equal", participants: [seat("Mateo"), seat("Ana")] } } as Parameters<typeof record>[0]);
    // No rate yet: counted apart, not as zero.
    await record({ currency: "USD", amount: 1_000 });
    const { totals, list } = await spending();
    expect(totals).toEqual({ paid: 2_440_000, share: 683_000, trip: 4_372_000, paidPending: 1 });
    expect(list.find((e) => e.title === "Souvenirs")).toMatchObject({ category: "otro", myPaid: 100_000, myShare: null, includesMe: false });
  });

  it("lets a guest join with a personal link and record a pending payment", async () => {
    const { c, clock, tripId, seat } = await setup();
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!invite.ok) throw invite.error;
    const juli = { id: PrincipalId("guest-juli"), kind: "guest" as const };
    const joined = await c.membership.claimWithInvite(tripId, invite.value.token, juli);
    expect(joined.ok && joined.value.mySeatId).toBe(seat("Juli"));

    const paid = await c.settlement.recordSettlement(juli.id, tripId, {
      from: seat("Juli"),
      to: seat("Mateo"),
      amount: 641_000,
      method: "breb",
    });
    expect(paid.ok && paid.value.status).toBe("pending");

    const balances = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    if (!balances.ok) throw balances.error;
    expect(balances.value.balances.find((b) => b.seatId === seat("Juli"))!.balance).toBe(-641_000);
    expect(balances.value.plan.find((t) => t.from === seat("Juli"))!.pendingSettlementId).not.toBeNull();

    clock.advance(3 * DAY);
    const later = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    if (!later.ok) throw later.error;
    expect(later.value.balances.find((b) => b.seatId === seat("Juli"))!.settled).toBe(true);
  });

  it("tells a settled member when a later expense changes their balance (R14)", async () => {
    const { c, tripId, seat } = await setup();
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!invite.ok) throw invite.error;
    const juli = { id: PrincipalId("guest-juli"), kind: "guest" as const };
    await c.membership.claimWithInvite(tripId, invite.value.token, juli);
    // Mateo records Juli's payment: confirmed at once.
    const paid = await c.settlement.recordSettlement(DEMO_PRINCIPAL, tripId, { from: seat("Juli"), to: seat("Mateo"), amount: 641_000, method: "breb" });
    expect(paid.ok && paid.value.status).toBe("confirmed");

    const dinner = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
      currency: "COP",
      amount: 60_000,
      title: "Cena",
      split: { method: "equal", participants: [seat("Juli"), seat("Leo")] },
    });
    if (!dinner.ok) throw dinner.error;
    const all = await c.settlement.listMyNotices(juli.id, tripId);
    if (!all.ok) throw all.error;
    // The demo seed has Mateo recording expenses Juli paid: those are "paid" notices, not R14.
    expect(all.value.filter((n) => n.reason === "paid").length).toBeGreaterThan(0);
    const notices = { value: all.value.filter((n) => n.reason === "reopened") };
    expect(notices.value).toMatchObject([{ delta: -30_000, cause: { kind: "created", title: "Cena" }, by: seat("Mateo") }]);
    // Mateo made the change and Leo never settled: neither gets a notice.
    const mateoNotices = await c.settlement.listMyNotices(DEMO_PRINCIPAL, tripId);
    expect(mateoNotices.ok && mateoNotices.value).toEqual([]);

    const other = await c.settlement.dismissNotice(DEMO_PRINCIPAL, tripId, notices.value[0].id);
    expect(!other.ok && other.error.code).toBe("forbidden");
    expect((await c.settlement.dismissNotice(juli.id, tripId, notices.value[0].id)).ok).toBe(true);
    const after = await c.settlement.listMyNotices(juli.id, tripId);
    expect(after.ok && after.value.filter((n) => n.reason === "reopened")).toEqual([]);
  });

  it("tells the driver when someone else records the toll they paid", async () => {
    const { c, tripId, seat } = await setup();
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Leo"));
    if (!invite.ok) throw invite.error;
    const leo = { id: PrincipalId("guest-leo"), kind: "guest" as const };
    await c.membership.claimWithInvite(tripId, invite.value.token, leo);
    const before = await c.settlement.listMyNotices(leo.id, tripId);
    const seen = new Set(before.ok ? before.value.map((n) => n.id) : []);

    const toll = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
      currency: "COP",
      amount: 18_000,
      title: "Peaje",
      payers: [{ seatId: seat("Leo") }],
      split: { method: "equal", participants: [seat("Mateo"), seat("Juli"), seat("Leo")] },
    });
    if (!toll.ok) throw toll.error;
    const notices = await c.settlement.listMyNotices(leo.id, tripId);
    if (!notices.ok) throw notices.error;
    expect(notices.value.filter((n) => !seen.has(n.id))).toMatchObject([
      { reason: "paid", paid: { before: 0, after: 18_000 }, delta: 12_000, cause: { kind: "created", title: "Peaje" }, by: seat("Mateo") },
    ]);
  });

  it("scans a receipt: stores it, pre-fills from the reader, and attaches it on save", async () => {
    const clock = fixedClock("2026-11-22T20:00:00-05:00");
    const reader = { read: async () => ({ isReceipt: true, total: "96000", currency: "COP", merchant: "Bar Bajo", date: null, category: "tragos" }) };
    const c = createMemoryContainer({ clock, ids: sequentialIds("id"), reader });
    const tripId = await seedCartagena(c);
    const photo = { bytes: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg" as const };

    const scan = await c.ledger.scanReceipt(DEMO_PRINCIPAL, tripId, photo);
    if (!scan.ok) throw scan.error;
    expect(scan.value).toMatchObject({ read: true, amount: 96_000, title: "Bar Bajo", category: "tragos", note: null });
    expect(scan.value.receiptPath.startsWith(`${tripId}/`)).toBe(true);

    const saved = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
      currency: "COP",
      amount: scan.value.amount!,
      title: scan.value.title,
      receiptPaths: [scan.value.receiptPath],
    });
    if (!saved.ok) throw saved.error;
    expect(saved.value.expense.receiptCount).toBe(1);
    const url = await c.ledger.receiptUrl(DEMO_PRINCIPAL, tripId, saved.value.expense.id);
    expect(url.ok && url.value).toMatch(/^data:image\/jpeg;base64,/);

    const foreign = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { currency: "COP", amount: 1000, receiptPaths: ["other-trip/x.jpg"] });
    expect(!foreign.ok && foreign.error.code).toBe("validation");
  });

  it("reads the photo as uploaded but stores the compressed copy", async () => {
    const seen: number[] = [];
    const reader = { read: async (img: { bytes: Uint8Array }) => (seen.push(img.bytes.byteLength), null) };
    const compressor = { forStorage: async () => ({ bytes: new Uint8Array([9]), mediaType: "image/webp" as const }) };
    const c = createMemoryContainer({ ids: sequentialIds("id"), reader, compressor });
    const tripId = await seedCartagena(c);
    const scan = await c.ledger.scanReceipt(DEMO_PRINCIPAL, tripId, { bytes: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg" });
    if (!scan.ok) throw scan.error;
    expect(seen).toEqual([3]);
    expect(scan.value.receiptPath).toMatch(/\.webp$/);

    // A failing compressor still keeps the photo, as uploaded.
    const broken = createMemoryContainer({ ids: sequentialIds("id"), reader: null, compressor: { forStorage: async () => { throw new Error("boom"); } } });
    const t2 = await seedCartagena(broken);
    const kept = await broken.ledger.scanReceipt(DEMO_PRINCIPAL, t2, { bytes: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg" });
    expect(kept.ok && kept.value.receiptPath).toMatch(/\.jpg$/);
  });

  it("takes a PDF invoice: read as sent, stored byte for byte, and rejects a fake PDF", async () => {
    const seen: string[] = [];
    const reader = {
      read: async (img: { mediaType: string }) => (
        seen.push(img.mediaType),
        { isReceipt: true, total: "1240000", currency: "COP", merchant: "Hotel Casa San Agustín", date: null, category: "alojamiento" }
      ),
    };
    let compressed = 0;
    const compressor = { forStorage: async () => (compressed++, { bytes: new Uint8Array([9]), mediaType: "image/webp" as const }) };
    const c = createMemoryContainer({ ids: sequentialIds("id"), reader, compressor });
    const tripId = await seedCartagena(c);
    const pdf = { bytes: new TextEncoder().encode("%PDF-1.7\n%…"), mediaType: "application/pdf" as const };

    const scan = await c.ledger.scanReceipt(DEMO_PRINCIPAL, tripId, pdf);
    if (!scan.ok) throw scan.error;
    expect(seen).toEqual(["application/pdf"]);
    expect(compressed).toBe(0);
    expect(scan.value).toMatchObject({ amount: 1_240_000, title: "Hotel Casa San Agustín", category: "alojamiento" });
    expect(scan.value.receiptPath).toMatch(/\.pdf$/);
    const saved = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { currency: "COP", amount: 1_240_000, receiptPaths: [scan.value.receiptPath] });
    if (!saved.ok) throw saved.error;
    const url = await c.ledger.receiptUrl(DEMO_PRINCIPAL, tripId, saved.value.expense.id);
    expect(url.ok && Buffer.from(url.value.split(",")[1], "base64").toString()).toBe("%PDF-1.7\n%…");

    const fake = await c.ledger.uploadReceipt(DEMO_PRINCIPAL, tripId, { bytes: new TextEncoder().encode("<html>"), mediaType: "application/pdf" });
    expect(!fake.ok && fake.error.code).toBe("validation");
  });

  it("still attaches the photo when the reader fails or isn't configured", async () => {
    const failing = { read: async () => { throw new Error("boom"); } };
    for (const reader of [failing, null]) {
      const c = createMemoryContainer({ ids: sequentialIds("id"), reader });
      const tripId = await seedCartagena(c);
      const scan = await c.ledger.scanReceipt(DEMO_PRINCIPAL, tripId, { bytes: new Uint8Array([1]), mediaType: "image/png" });
      if (!scan.ok) throw scan.error;
      expect(scan.value).toMatchObject({ read: false, amount: null });
      expect(scan.value.receiptPath).toMatch(/\.png$/);
    }
  });

  it("edits a split to exact amounts after the fact and keeps the history", async () => {
    const { c, tripId, seat } = await setup();
    const dinner = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
      currency: "COP",
      amount: 184_000,
      title: "Cena",
      split: { method: "equal", participants: [seat("Mateo"), seat("Ana"), seat("Juli")] },
    });
    if (!dinner.ok) throw dinner.error;
    const id = dinner.value.expense.id;
    // Ana only had a soup: 30.000; the other two split the rest.
    const edited = await c.ledger.editExpenseMoney(DEMO_PRINCIPAL, tripId, id, 1, {
      currency: "COP",
      amount: 184_000,
      split: { method: "exact", shares: [{ seatId: seat("Mateo"), amount: 77_000 }, { seatId: seat("Ana"), amount: 30_000 }, { seatId: seat("Juli"), amount: 77_000 }] },
    });
    if (!edited.ok) throw edited.error;
    const detail = await c.ledger.getExpense(DEMO_PRINCIPAL, tripId, id);
    if (!detail.ok) throw detail.error;
    expect(detail.value.splitMethod).toBe("exact");
    expect(detail.value.shares.find((s) => s.seatId === seat("Ana"))!.amount).toBe(30_000);
    expect(detail.value.history.map((h) => h.kind)).toEqual(["created", "money_changed"]);
    const stale = await c.ledger.editExpenseMoney(DEMO_PRINCIPAL, tripId, id, 1, { currency: "COP", amount: 1_000 });
    expect(!stale.ok && stale.error.code).toBe("conflict");

    expect((await c.ledger.deleteExpense(DEMO_PRINCIPAL, tripId, id)).ok).toBe(true);
    const gone = await c.ledger.getExpense(DEMO_PRINCIPAL, tripId, id);
    expect(!gone.ok && gone.error.code).toBe("not_found");
    const list = await c.ledger.listTripExpenses(DEMO_PRINCIPAL, tripId);
    expect(list.ok && list.value.some((e) => e.id === id)).toBe(false);
  });

  it("offers quick-add presets: same as last, and saved groups shared by the trip", async () => {
    const { c, tripId, seat } = await setup();
    const before = await c.ledger.getQuickAddDefaults(DEMO_PRINCIPAL, tripId);
    if (!before.ok) throw before.error;
    expect(before.value.groups).toEqual([]);

    const pair = [seat("Mateo"), seat("Ana")];
    for (let i = 0; i < 2; i++) {
      const r = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
        currency: "COP",
        amount: 50_000,
        split: { method: "equal", participants: pair },
      });
      if (!r.ok) throw r.error;
    }
    const saved = await c.ledger.saveSplitGroup(DEMO_PRINCIPAL, tripId, { name: "Carro 1", seatIds: [seat("Ana"), seat("Leo")] });
    if (!saved.ok) throw saved.error;
    const dup = await c.ledger.saveSplitGroup(DEMO_PRINCIPAL, tripId, { name: "carro 1", seatIds: pair });
    expect(!dup.ok && dup.error.code).toBe("validation");

    const after = await c.ledger.getQuickAddDefaults(DEMO_PRINCIPAL, tripId);
    if (!after.ok) throw after.error;
    expect(after.value).toMatchObject({ participants: pair, sameAsLast: pair, preselected: true });
    expect(after.value.groups).toEqual([{ id: saved.value.id, name: "Carro 1", seatIds: [seat("Ana"), seat("Leo")], canDelete: true }]);

    const removed = await c.ledger.deleteSplitGroup(DEMO_PRINCIPAL, tripId, saved.value.id);
    expect(removed.ok).toBe(true);
    const gone = await c.ledger.getQuickAddDefaults(DEMO_PRINCIPAL, tripId);
    expect(gone.ok && gone.value.groups).toEqual([]);
  });

  it("returns a duplicate warning on quick add and blocks strangers", async () => {
    const { c, tripId } = await setup();
    const first = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { currency: "COP", amount: 184_000 });
    const second = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { currency: "COP", amount: 184_000 });
    expect(first.ok).toBe(true);
    expect(second.ok && second.value.warnings.map((w) => w.code)).toEqual(["possible_duplicate"]);
    const stranger = await c.ledger.recordExpense(PrincipalId("nobody"), tripId, { currency: "COP", amount: 1000 });
    expect(!stranger.ok && stranger.error.code).toBe("forbidden");
  });

  it("refuses to remove a seat that has expenses", async () => {
    const { c, tripId, seat } = await setup();
    const r = await c.membership.removeSeat(DEMO_PRINCIPAL, tripId, seat("Caro"));
    expect(!r.ok && r.error.code).toBe("invalid_state");
  });

  it("detects a stale money edit as a conflict", async () => {
    const { c, tripId } = await setup();
    const created = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { currency: "COP", amount: 60_000 });
    if (!created.ok) throw created.error;
    const id = created.value.expense.id;
    const a = await c.ledger.editExpenseMoney(DEMO_PRINCIPAL, tripId, id, 1, { currency: "COP", amount: 66_000 });
    const b = await c.ledger.editExpenseMoney(DEMO_PRINCIPAL, tripId, id, 1, { currency: "COP", amount: 70_000 });
    expect(a.ok).toBe(true);
    expect(!b.ok && b.error.code).toBe("conflict");
  });

  it("previews a personal link without a session, then reports who holds it", async () => {
    const { c, tripId, seat } = await setup();
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!invite.ok) throw invite.error;
    const token = invite.value.token;
    const juli = { id: PrincipalId("guest-juli"), kind: "guest" as const };

    const before = await c.membership.previewInvite(tripId, token, null);
    expect(before.ok && before.value).toMatchObject({ seatName: "Juli", organizer: "Mateo", state: "open" });
    const organizer = await c.membership.previewInvite(tripId, token, DEMO_PRINCIPAL);
    expect(organizer.ok && organizer.value.state).toBe("member");
    await c.membership.claimWithInvite(tripId, token, juli);
    const mine = await c.membership.previewInvite(tripId, token, juli.id);
    const stranger = await c.membership.previewInvite(tripId, token, PrincipalId("someone-else"));
    const member = await c.membership.previewInvite(tripId, token, DEMO_PRINCIPAL);
    expect(mine.ok && mine.value.state).toBe("mine");
    expect(stranger.ok && stranger.value.state).toBe("taken");
    expect(member.ok && member.value.state).toBe("member");

    const wrong = await c.membership.previewInvite(tripId, "not-a-token", null);
    expect(!wrong.ok && wrong.error.code).toBe("forbidden");
  });

  it("shares payment details only with people who owe you", async () => {
    const { c, tripId, seat } = await setup();
    const saved = await c.settlement.setMyHandles(DEMO_PRINCIPAL, tripId, [{ kind: "breb", value: "@mateo" }]);
    expect(saved.ok && saved.value).toEqual([{ kind: "breb", value: "@mateo" }]);
    const mine = await c.settlement.getMyHandles(DEMO_PRINCIPAL, tripId);
    expect(mine.ok && mine.value).toEqual([{ kind: "breb", value: "@mateo" }]);

    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!invite.ok) throw invite.error;
    const juli = { id: PrincipalId("guest-juli"), kind: "guest" as const };
    await c.membership.claimWithInvite(tripId, invite.value.token, juli);
    // In the Cartagena plan Juli owes Mateo, so she sees how to pay him; Mateo owes nobody.
    const forJuli = await c.settlement.getHandlesToPay(juli.id, tripId);
    expect(forJuli.ok && forJuli.value).toEqual([{ seatId: seat("Mateo"), handles: [{ kind: "breb", value: "@mateo" }] }]);
    const forMateo = await c.settlement.getHandlesToPay(DEMO_PRINCIPAL, tripId);
    expect(forMateo.ok && forMateo.value).toEqual([]);
  });

  it("joins through the generic link: pick a name, wait, get approved", async () => {
    const { c, tripId, seat } = await setup();
    const link = await c.membership.issueJoinLink(DEMO_PRINCIPAL, tripId);
    if (!link.ok) throw link.error;
    const leo = { id: PrincipalId("guest-leo"), kind: "guest" as const };

    const preview = await c.membership.previewJoinLink(tripId, link.value.token, null);
    if (!preview.ok) throw preview.error;
    expect(preview.value.state).toBe("open");
    expect(preview.value.seats.map((s) => s.firstName)).toContain("Leo");
    expect(preview.value.seats.map((s) => s.firstName)).not.toContain("Mateo");

    expect((await c.membership.requestJoin(tripId, link.value.token, leo, { seatId: seat("Leo") })).ok).toBe(true);
    const waiting = await c.membership.previewJoinLink(tripId, link.value.token, leo.id);
    expect(waiting.ok && waiting.value).toMatchObject({ state: "pending", pendingSeatName: "Leo" });
    const blind = await c.membership.getTrip(leo.id, tripId);
    expect(!blind.ok && blind.error.code).toBe("forbidden");

    // "No estoy en la lista" stays out of splits and balances until approved.
    const sofi = { id: PrincipalId("guest-sofi"), kind: "guest" as const };
    expect((await c.membership.requestJoin(tripId, link.value.token, sofi, { newName: "Sofi" })).ok).toBe(true);
    const balances = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    const sofiSeat = (await c.membership.getTrip(DEMO_PRINCIPAL, tripId));
    if (!sofiSeat.ok || !balances.ok) throw new Error("setup");
    const pendingSofi = sofiSeat.value.seats.find((s) => s.displayName === "Sofi")!;
    expect(pendingSofi.awaitingApproval).toBe(true);
    expect(balances.value.balances.some((b) => b.seatId === pendingSofi.id)).toBe(false);

    expect((await c.membership.approveClaim(DEMO_PRINCIPAL, tripId, seat("Leo"))).ok).toBe(true);
    const inside = await c.membership.getTrip(leo.id, tripId);
    expect(inside.ok && inside.value.mySeatId).toBe(seat("Leo"));
  });

  it("turns a guest's seats into account seats when they save their access", async () => {
    const { c, tripId, seat } = await setup();
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Ana"));
    if (!invite.ok) throw invite.error;
    const ana = { id: PrincipalId("guest-ana"), kind: "guest" as const };
    await c.membership.claimWithInvite(tripId, invite.value.token, ana);

    expect((await c.membership.guestSavedAccess(ana.id)).ok).toBe(true);
    const trip = await c.membership.getTrip(ana.id, tripId);
    expect(trip.ok && trip.value.seats.find((s) => s.id === seat("Ana"))?.linkKind).toBe("user");
  });
});

describe("Foreign-currency expenses", () => {
  const build = async (rates: FixedRateProvider | null) => {
    const c = createMemoryContainer({ clock: fixedClock("2026-11-22T20:00:00-05:00"), ids: sequentialIds("fx"), rates });
    const tripId = await seedCartagena(c);
    return { c, tripId };
  };

  it("freezes the day's rate on creation and keeps it through edits", async () => {
    const rates = new FixedRateProvider({ "USD:COP": "4000" });
    const { c, tripId } = await build(rates);
    const quote = await c.ledger.quoteRate(DEMO_PRINCIPAL, tripId, "USD");
    expect(quote.ok && quote.value.rate).toBe("4000");
    const r = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { currency: "USD", amount: 2_550 });
    if (!r.ok) throw r.error;
    expect(r.value.expense).toMatchObject({ amount: 2_550, baseAmount: 102_000, fxRate: "4000", fxSource: "api", ratePending: false });

    // The provider moves, the expense doesn't: an edit keeps the frozen rate.
    (rates as unknown as { rates: Record<string, string> }).rates["USD:COP"] = "5000";
    const edited = await c.ledger.editExpenseMoney(DEMO_PRINCIPAL, tripId, r.value.expense.id, 1, { currency: "USD", amount: 3_000 });
    expect(edited.ok && edited.value).toMatchObject({ baseAmount: 120_000, fxRate: "4000" });
  });

  it("waits for a rate when none can be had, then takes the card charge", async () => {
    const { c, tripId } = await build(null);
    const r = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { currency: "EUR", amount: 1_000 });
    if (!r.ok) throw r.error;
    expect(r.value.expense).toMatchObject({ ratePending: true, baseAmount: null });
    const before = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);

    const noRate = await c.ledger.setExpenseRate(DEMO_PRINCIPAL, tripId, r.value.expense.id, 1, {});
    expect(!noRate.ok && noRate.error.code).toBe("invalid_state");
    const charged = await c.ledger.setExpenseRate(DEMO_PRINCIPAL, tripId, r.value.expense.id, 1, { cardCharge: 47_300 });
    expect(charged.ok && charged.value).toMatchObject({ ratePending: false, baseAmount: 47_300, fxSource: "card_charge" });
    const after = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    // Now it counts: Mateo paid 47.300 and owes his share of it.
    const myShare = charged.ok ? charged.value.myShare! : 0;
    expect(after.ok && before.ok && after.value.myBalance - before.value.myBalance).toBe(47_300 - myShare);
  });
});

describe("Rates typed by hand", () => {
  it("records a cash exchange rate, keeps it through edits, and lets it be corrected later", async () => {
    const rates = new FixedRateProvider({ "DOP:COP": "59" });
    const c = createMemoryContainer({ clock: fixedClock("2026-11-22T20:00:00-05:00"), ids: sequentialIds("fx"), rates });
    const tripId = await seedCartagena(c);
    // RD$1.500 at the casa de cambio's 62 instead of the day's 59.
    const r = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { currency: "DOP", amount: 150_000, fx: { kind: "rate", rate: "62", source: "manual" } });
    if (!r.ok) throw r.error;
    expect(r.value.expense).toMatchObject({ baseAmount: 93_000, fxRate: "62", fxSource: "manual" });

    const edited = await c.ledger.editExpenseMoney(DEMO_PRINCIPAL, tripId, r.value.expense.id, 1, { currency: "DOP", amount: 200_000 });
    expect(edited.ok && edited.value).toMatchObject({ baseAmount: 124_000, fxRate: "62", fxSource: "manual" });

    const fixed = await c.ledger.setExpenseRate(DEMO_PRINCIPAL, tripId, r.value.expense.id, 2, { rate: "60.5" });
    expect(fixed.ok && fixed.value).toMatchObject({ baseAmount: 121_000, fxRate: "60.5", fxSource: "manual" });

    const bad = await c.ledger.setExpenseRate(DEMO_PRINCIPAL, tripId, r.value.expense.id, 3, { rate: "abc" });
    expect(!bad.ok && bad.error.key).toBe("rate_invalid");
  });
});

describe("Read-only summary link", () => {
  it("shows totals and who pays whom to whoever has the link, until it's turned off", async () => {
    const { c, tripId, seat } = await setup();
    expect((await c.settlement.getSummaryLink(DEMO_PRINCIPAL, tripId)).ok && null).toBeNull();
    const created = await c.settlement.createSummaryLink(DEMO_PRINCIPAL, tripId);
    if (!created.ok) throw created.error;
    expect(created.value.length).toBeGreaterThanOrEqual(24);

    const summary = await c.settlement.publicSummary(created.value);
    if (!summary.ok) throw summary.error;
    expect(summary.value.total).toBe(4_332_000);
    expect(summary.value.plan).toHaveLength(5);
    expect(summary.value.people.find((p) => p.seatId === seat("Mateo"))).toMatchObject({ paid: 2_400_000, balance: 1_687_000 });
    const info = await c.membership.publicTripInfo(summary.value.tripId);
    expect(info.ok && info.value.name).toBe("Cartagena");

    // A member can't create or turn it off; the admin can.
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!invite.ok) throw invite.error;
    const juli = PrincipalId("guest-juli");
    await c.membership.claimWithInvite(tripId, invite.value.token, { id: juli, kind: "guest" });
    expect((await c.settlement.createSummaryLink(juli, tripId)).ok).toBe(false);
    const seen = await c.settlement.getSummaryLink(juli, tripId);
    expect(seen.ok && seen.value).toBe(created.value);
    await c.settlement.revokeSummaryLink(DEMO_PRINCIPAL, tripId);
    const gone = await c.settlement.publicSummary(created.value);
    expect(!gone.ok && gone.error.code).toBe("not_found");
    expect((await c.settlement.publicSummary("short")).ok).toBe(false);
  });
});

describe("La vaca", () => {
  it("takes contributions, pays expenses and refunds the leftover through its holder", async () => {
    const { c, tripId, seat } = await setup();
    // Mateo (owner) keeps the vaca; Juli joins and puts money in.
    expect((await c.membership.createPot(DEMO_PRINCIPAL, tripId, seat("Mateo"))).ok).toBe(true);
    const again = await c.membership.createPot(DEMO_PRINCIPAL, tripId, seat("Mateo"));
    expect(!again.ok && again.error.code).toBe("conflict");
    const trip = await c.membership.getTrip(DEMO_PRINCIPAL, tripId);
    if (!trip.ok) throw trip.error;
    const vaca = trip.value.pot!.seatId;
    expect(trip.value.seats.some((s) => s.id === vaca)).toBe(false);

    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!invite.ok) throw invite.error;
    const juli = PrincipalId("guest-juli");
    await c.membership.claimWithInvite(tripId, invite.value.token, { id: juli, kind: "guest" });
    const put = await c.settlement.recordSettlement(juli, tripId, { from: seat("Juli"), to: vaca, amount: 300_000, method: "nequi" });
    if (!put.ok) throw put.error;
    expect(put.value.status).toBe("pending");
    // Mateo keeps it, so he confirms what reached the vaca.
    expect((await c.settlement.confirmSettlement(DEMO_PRINCIPAL, tripId, put.value.id)).ok).toBe(true);
    const mine = await c.settlement.recordSettlement(DEMO_PRINCIPAL, tripId, { from: seat("Leo"), to: vaca, amount: 100_000, method: "cash" });
    expect(mine.ok && mine.value.status).toBe("confirmed");

    const owes = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
      currency: "COP",
      amount: 10_000,
      split: { method: "equal", participants: [vaca, seat("Leo")] },
    });
    expect(!owes.ok && owes.error.key).toBe("pot_cannot_owe");
    const paid = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
      currency: "COP",
      amount: 240_000,
      title: "Almuerzo",
      payers: [{ seatId: vaca }],
      split: { method: "equal", participants: [seat("Juli"), seat("Leo"), seat("Mateo")] },
    });
    if (!paid.ok) throw paid.error;

    const b = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    if (!b.ok) throw b.error;
    expect(b.value.pot).toMatchObject({ seatId: vaca, holderSeatId: seat("Mateo"), cash: 160_000 });
    expect(b.value.balances.some((x) => x.seatId === vaca)).toBe(false);
    // 160.000 left: 3/4 to Juli, 1/4 to Leo, handed out by Mateo.
    expect(b.value.plan).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ from: vaca, to: seat("Juli"), amount: 120_000 }),
        expect.objectContaining({ from: vaca, to: seat("Leo"), amount: 40_000 }),
      ]),
    );
  });
});

describe("La vaca while Liquidando", () => {
  it("keeps refunding the vaca's leftover to contributors after the plan froze", async () => {
    const { c, tripId, seat } = await setup();
    await c.membership.startSettling(DEMO_PRINCIPAL, tripId);
    const before = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    if (!before.ok) throw before.error;
    await c.membership.createPot(DEMO_PRINCIPAL, tripId, seat("Mateo"));
    const trip = await c.membership.getTrip(DEMO_PRINCIPAL, tripId);
    const vaca = trip.ok ? trip.value.pot!.seatId : (null as never);
    // Mateo records that Leo put 60.000 in.
    await c.settlement.recordSettlement(DEMO_PRINCIPAL, tripId, { from: seat("Leo"), to: vaca, amount: 60_000, method: "cash" });
    const after = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    if (!after.ok) throw after.error;
    expect(after.value.pot?.cash).toBe(60_000);
    expect(after.value.plan.filter((t) => t.from === vaca || t.to === vaca)).toEqual([
      { from: vaca, to: seat("Leo"), amount: 60_000, adjusted: false, pendingSettlementId: null },
    ]);
    // People's frozen rows don't move.
    expect(after.value.plan.filter((t) => t.from !== vaca && t.to !== vaca)).toEqual(before.value.plan);
  });
});

describe("R14 approvals while Liquidando", () => {
  it("holds a member's change that reopens a settled balance until an admin approves it", async () => {
    const { c, tripId, seat } = await setup();
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!invite.ok) throw invite.error;
    const juli = PrincipalId("guest-juli");
    await c.membership.claimWithInvite(tripId, invite.value.token, { id: juli, kind: "guest" });
    // Leo already settled with Mateo (Mateo recorded it: confirmed).
    await c.settlement.recordSettlement(DEMO_PRINCIPAL, tripId, { from: seat("Leo"), to: seat("Mateo"), amount: 653_000, method: "cash" });
    await c.membership.startSettling(DEMO_PRINCIPAL, tripId);
    const before = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);

    // Juli adds a taxi shared with Leo: it would move Leo's settled balance, so it waits.
    const taxi = await c.ledger.recordExpense(juli, tripId, {
      currency: "COP",
      amount: 40_000,
      title: "Taxi",
      split: { method: "equal", participants: [seat("Juli"), seat("Leo")] },
    });
    if (!taxi.ok) throw taxi.error;
    expect(taxi.value.expense.held).toBe(true);
    const unchanged = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    expect(unchanged.ok && before.ok && unchanged.value.balances).toEqual(before.ok ? before.value.balances : []);

    // A change that touches nobody settled goes straight through.
    const solo = await c.ledger.recordExpense(juli, tripId, { currency: "COP", amount: 10_000, split: { method: "equal", participants: [seat("Juli")] } });
    expect(solo.ok && solo.value.expense.held).toBe(false);

    const mine = await c.ledger.listHeldChanges(juli, tripId);
    expect(mine.ok && mine.value).toMatchObject([{ kind: "created", title: "Taxi", amount: 40_000, by: seat("Juli") }]);
    const closing = await c.membership.closeTrip(DEMO_PRINCIPAL, tripId);
    expect(!closing.ok && closing.error.details).toMatchObject({ pendingApprovals: 1 });

    const id = mine.ok ? mine.value[0].id : "";
    expect((await c.ledger.approveHeldChange(juli, tripId, id)).ok).toBe(false);
    expect((await c.ledger.approveHeldChange(DEMO_PRINCIPAL, tripId, id)).ok).toBe(true);
    const after = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    if (!after.ok || !before.ok) throw new Error("balances");
    const leo = (b: typeof after.value) => b.balances.find((x) => x.seatId === seat("Leo"))!.balance;
    expect(leo(after.value) - leo(before.value)).toBe(-20_000);
    // Leo hears about it, attributed to Juli.
    const notices = await c.settlement.listMyNotices(DEMO_PRINCIPAL, tripId);
    expect(notices.ok && notices.value).toEqual([]);
    expect((await c.ledger.listHeldChanges(DEMO_PRINCIPAL, tripId)).ok).toBe(true);
  });

  it("drops a held edit when the expense changed in the meantime, and lets its author withdraw", async () => {
    const { c, tripId, seat } = await setup();
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!invite.ok) throw invite.error;
    const juli = PrincipalId("guest-juli");
    await c.membership.claimWithInvite(tripId, invite.value.token, { id: juli, kind: "guest" });
    await c.settlement.recordSettlement(DEMO_PRINCIPAL, tripId, { from: seat("Leo"), to: seat("Mateo"), amount: 653_000, method: "cash" });
    await c.membership.startSettling(DEMO_PRINCIPAL, tripId);
    const list = await c.ledger.listTripExpenses(DEMO_PRINCIPAL, tripId);
    const taxi = list.ok ? list.value.find((e) => e.title === "Taxi aeropuerto")! : (null as never);

    const held = await c.ledger.editExpenseMoney(juli, tripId, taxi.id, taxi.moneyVersion, { currency: "COP", amount: 100_000 });
    expect(held.ok && held.value.held).toBe(true);
    // Mateo (admin) edits it directly first.
    await c.ledger.editExpenseMoney(DEMO_PRINCIPAL, tripId, taxi.id, taxi.moneyVersion, { currency: "COP", amount: 88_000 });
    const pending = await c.ledger.listHeldChanges(DEMO_PRINCIPAL, tripId);
    const id = pending.ok ? pending.value[0].id : "";
    const stale = await c.ledger.approveHeldChange(DEMO_PRINCIPAL, tripId, id);
    expect(!stale.ok && stale.error.code).toBe("conflict");
    expect((await c.ledger.listHeldChanges(DEMO_PRINCIPAL, tripId)).ok && (await c.ledger.heldCount(tripId))).toBe(0);

    const del = await c.ledger.deleteExpense(juli, tripId, taxi.id);
    expect(del.ok && del.value.held).toBe(true);
    const again = await c.ledger.listHeldChanges(juli, tripId);
    expect((await c.ledger.rejectHeldChange(juli, tripId, again.ok ? again.value[0].id : "")).ok).toBe(true);
    expect(await c.ledger.heldCount(tripId)).toBe(0);
  });
});

describe("Liquidando and Cerrado", () => {
  const joinJuli = async (c: Awaited<ReturnType<typeof setup>>["c"], tripId: Awaited<ReturnType<typeof setup>>["tripId"], juliSeat: SeatId) => {
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, juliSeat);
    if (!invite.ok) throw invite.error;
    const juli = PrincipalId("guest-juli");
    await c.membership.claimWithInvite(tripId, invite.value.token, { id: juli, kind: "guest" });
    return juli;
  };

  it("freezes the plan and only adds adjustments for later changes (R9)", async () => {
    const { c, tripId, seat } = await setup();
    const before = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    if (!before.ok) throw before.error;
    expect(before.value).toMatchObject({ phase: "active", frozenAt: null });

    expect((await c.membership.startSettling(DEMO_PRINCIPAL, tripId)).ok).toBe(true);
    expect((await c.settlement.freezePlan(DEMO_PRINCIPAL, tripId)).ok).toBe(true);
    await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
      currency: "COP",
      amount: 60_000,
      title: "Taxi",
      payers: [{ seatId: seat("Ana") }],
      split: { method: "equal", participants: [seat("Ana"), seat("Leo")] },
    });

    // The mode switch no longer changes anything once frozen.
    const after = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId, "direct");
    if (!after.ok) throw after.error;
    expect(after.value.phase).toBe("settling");
    expect(after.value.frozenAt).not.toBeNull();
    expect(after.value.plan.filter((t) => !t.adjusted)).toEqual(before.value.plan);
    expect(after.value.plan.filter((t) => t.adjusted)).toEqual([
      { from: seat("Leo"), to: seat("Ana"), amount: 30_000, adjusted: true, pendingSettlementId: null },
    ]);
  });

  it("freezes on the first read when the freeze after starting was missed", async () => {
    const { c, tripId } = await setup();
    await c.membership.startSettling(DEMO_PRINCIPAL, tripId);
    const r = await c.settlement.getTripBalances(DEMO_PRINCIPAL, tripId);
    expect(r.ok && r.value.frozenAt).toBe("2026-11-23T01:00:00.000Z");
  });

  it("closes only with no pending payments, then is read-only until the owner reopens", async () => {
    const { c, tripId, seat } = await setup();
    const juli = await joinJuli(c, tripId, seat("Juli"));
    expect((await c.membership.startSettling(juli, tripId)).ok).toBe(false);
    await c.membership.startSettling(DEMO_PRINCIPAL, tripId);
    const paid = await c.settlement.recordSettlement(juli, tripId, { from: seat("Juli"), to: seat("Mateo"), amount: 641_000, method: "nequi" });
    if (!paid.ok) throw paid.error;

    const blocked = await c.membership.closeTrip(DEMO_PRINCIPAL, tripId);
    expect(!blocked.ok && blocked.error).toMatchObject({ code: "invalid_state", details: { pendingSettlements: 1 } });

    await c.settlement.confirmSettlement(DEMO_PRINCIPAL, tripId, paid.value.id);
    expect((await c.membership.closeTrip(juli, tripId)).ok).toBe(false);
    expect((await c.membership.closeTrip(DEMO_PRINCIPAL, tripId)).ok).toBe(true);

    const expense = await c.ledger.recordExpense(juli, tripId, { currency: "COP", amount: 10_000 });
    expect(!expense.ok && expense.error.code).toBe("invalid_state");
    const payment = await c.settlement.recordSettlement(DEMO_PRINCIPAL, tripId, { from: seat("Leo"), to: seat("Mateo"), amount: 1_000, method: "cash" });
    expect(!payment.ok && payment.error.code).toBe("invalid_state");
    const closed = await c.settlement.getTripBalances(juli, tripId);
    expect(closed.ok && closed.value.phase).toBe("closed");

    expect((await c.membership.reopenTrip(juli, tripId)).ok).toBe(false);
    expect((await c.membership.reopenTrip(DEMO_PRINCIPAL, tripId)).ok).toBe(true);
    const reopened = await c.membership.getTrip(DEMO_PRINCIPAL, tripId);
    expect(reopened.ok && reopened.value.status).toBe("settling");
  });

  it("keeps questions from \"Revisa tu parte\" between the person and the admins", async () => {
    const { c, tripId, seat } = await setup();
    const juli = await joinJuli(c, tripId, seat("Juli"));
    const early = await c.settlement.reviewMyShare(juli, tripId, { status: "ok" });
    expect(!early.ok && early.error.code).toBe("invalid_state");

    await c.membership.startSettling(DEMO_PRINCIPAL, tripId);
    const empty = await c.settlement.reviewMyShare(juli, tripId, { status: "question", note: "  " });
    expect(!empty.ok && empty.error.code).toBe("validation");
    await c.settlement.reviewMyShare(juli, tripId, { status: "question", note: "¿La lancha era para todos?" });
    await c.settlement.reviewMyShare(DEMO_PRINCIPAL, tripId, { status: "ok" });

    const admin = await c.settlement.listShareReviews(DEMO_PRINCIPAL, tripId);
    expect(admin.ok && admin.value).toEqual({
      ok: 1,
      questions: [expect.objectContaining({ seatId: seat("Juli"), note: "¿La lancha era para todos?" })],
    });
    const member = await c.settlement.listShareReviews(juli, tripId);
    expect(member.ok && member.value).toEqual({ ok: 1, questions: [] });
    const mine = await c.settlement.getMyShareReview(juli, tripId);
    expect(mine.ok && mine.value?.status).toBe("question");
  });
});

describe("Concurrent trip writes", () => {
  /** A repository whose first `failures` saves lose a race, like save_trip's version check. */
  class RacyTrips extends InMemoryTripRepository {
    failures = 0;
    override async save(trip: Trip) {
      if (this.failures-- > 0) throw conflict("changed_meanwhile");
      return super.save(trip);
    }
  }

  const build = (trips: InMemoryTripRepository) =>
    new TripMembershipUseCases({
      trips,
      tokens: hashTokenService,
      settlements: { hasSettlements: async () => false },
      seatUsage: { isSeatUsed: async () => false },
      closeChecks: { pending: async () => ({ drafts: 0, pendingSettlements: 0, pendingApprovals: 0 }) },
      ids: sequentialIds("r"),
      clock: fixedClock("2026-11-22T20:00:00-05:00"),
    });

  it("retries on fresh data when another write got there first", async () => {
    const trips = new RacyTrips();
    const uc = build(trips);
    const created = await uc.createTrip({ principal: { id: DEMO_PRINCIPAL, kind: "user" }, displayName: "Mateo", name: "Tayrona", baseCurrency: "COP" });
    if (!created.ok) throw created.error;
    trips.failures = 2;
    const added = await uc.addSeat(DEMO_PRINCIPAL, created.value.id, "Leo");
    expect(added.ok && added.value.seats.map((s) => s.displayName)).toEqual(["Mateo", "Leo"]);
  });

  it("gives up after three lost races", async () => {
    const trips = new RacyTrips();
    const uc = build(trips);
    const created = await uc.createTrip({ principal: { id: DEMO_PRINCIPAL, kind: "user" }, displayName: "Mateo", name: "Tayrona", baseCurrency: "COP" });
    if (!created.ok) throw created.error;
    trips.failures = 3;
    const added = await uc.addSeat(DEMO_PRINCIPAL, created.value.id, "Leo");
    expect(!added.ok && added.error.code).toBe("conflict");
  });
});

describe("Expenses saved offline", () => {
  const id = "3f1c2a9e-8b4d-4c6e-9a7f-1e2d3c4b5a69";

  it("records a retried expense once, on the date it was taken", async () => {
    const { c, tripId, seat } = await setup();
    const input = {
      currency: "COP",
      amount: 18_000,
      title: "Peaje",
      payers: [{ seatId: seat("Leo") }],
      split: { method: "equal" as const, participants: [seat("Mateo"), seat("Leo")] },
      occurredAt: new Date("2026-11-22T09:15:00-05:00"),
      clientId: id,
    };
    const first = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, input);
    const again = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, input);
    if (!first.ok || !again.ok) throw new Error("not saved");
    expect(first.value.expense.id).toBe(id);
    expect(again.value.expense).toEqual(first.value.expense);
    const all = await c.ledger.listTripExpenses(DEMO_PRINCIPAL, tripId);
    expect(all.ok && all.value.filter((e) => e.id === id)).toHaveLength(1);
    expect(first.value.expense.occurredAt).toBe(new Date("2026-11-22T09:15:00-05:00").toISOString());

    const bad = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { ...input, clientId: "not-a-uuid" });
    expect(!bad.ok && bad.error.code).toBe("validation");
  });

  it("doesn't duplicate a retried expense that is waiting for approval", async () => {
    const { c, tripId, seat } = await setup();
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!invite.ok) throw invite.error;
    const juli = PrincipalId("guest-juli");
    await c.membership.claimWithInvite(tripId, invite.value.token, { id: juli, kind: "guest" });
    await c.settlement.recordSettlement(DEMO_PRINCIPAL, tripId, { from: seat("Leo"), to: seat("Mateo"), amount: 653_000, method: "cash" });
    await c.membership.startSettling(DEMO_PRINCIPAL, tripId);
    const taxi = { currency: "COP", amount: 40_000, title: "Taxi", split: { method: "equal" as const, participants: [seat("Juli"), seat("Leo")] }, clientId: id };
    const first = await c.ledger.recordExpense(juli, tripId, taxi);
    const again = await c.ledger.recordExpense(juli, tripId, taxi);
    expect(first.ok && first.value.expense.held).toBe(true);
    expect(again.ok && again.value.expense).toMatchObject({ id, held: true });
    const held = await c.ledger.listHeldChanges(juli, tripId);
    expect(held.ok && held.value).toHaveLength(1);
  });

  it("uploads a photo taken offline without reading it", async () => {
    let reads = 0;
    const c = createMemoryContainer({ ids: sequentialIds("id"), reader: { read: async () => (reads++, null) } });
    const tripId = await seedCartagena(c);
    const up = await c.ledger.uploadReceipt(DEMO_PRINCIPAL, tripId, { bytes: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg" });
    expect(up.ok && up.value.receiptPath.startsWith(`${tripId}/`)).toBe(true);
    expect(reads).toBe(0);
  });
});

describe("Push notifications", () => {
  const sub = (n: string) => ({ endpoint: `https://push.example/${n}`, p256dh: "k", auth: "a" });

  const withPush = async (gone: string[] = []) => {
    const sent: Array<{ endpoint: string; body: string; title: string }> = [];
    const push = {
      send: async (s: { endpoint: string }, m: { body: string; title: string }) => {
        if (gone.includes(s.endpoint)) return "gone" as const;
        sent.push({ endpoint: s.endpoint, body: m.body, title: m.title });
        return "sent" as const;
      },
    };
    const clock = fixedClock("2026-11-22T20:00:00-05:00");
    const c = createMemoryContainer({ clock, ids: sequentialIds("id"), push });
    const tripId = await seedCartagena(c);
    const trip = await c.membership.getTrip(DEMO_PRINCIPAL, tripId);
    if (!trip.ok) throw trip.error;
    const seat = (name: string) => trip.value.seats.find((s) => s.displayName === name)!.id as SeatId;
    const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Leo"));
    if (!invite.ok) throw invite.error;
    const leo = PrincipalId("guest-leo");
    await c.membership.claimWithInvite(tripId, invite.value.token, { id: leo, kind: "guest" });
    return { c, tripId, seat, leo, sent };
  };

  it("tells the driver on their phone when someone else records the toll they paid", async () => {
    const { c, tripId, seat, leo, sent } = await withPush();
    await c.notifications.subscribe(leo, sub("leo-phone"));
    await c.notifications.subscribe(DEMO_PRINCIPAL, sub("mateo-phone"));
    const r = await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
      currency: "COP",
      amount: 18_000,
      title: "Peaje",
      payers: [{ seatId: seat("Leo") }],
      split: { method: "equal", participants: [seat("Mateo"), seat("Leo")] },
    });
    expect(r.ok).toBe(true);
    expect(sent).toEqual([{ endpoint: "https://push.example/leo-phone", title: "Cartagena", body: "Mateo anotó que pagaste $18.000 · Peaje" }]);
  });

  it("forgets a phone the push service says is gone", async () => {
    const { c, tripId, leo, sent } = await withPush(["https://push.example/old"]);
    await c.notifications.subscribe(leo, sub("old"));
    await c.notifications.subscribe(leo, sub("new"));
    await c.notifications.joinRequested(tripId, "Nadie");
    await c.membership.startSettling(DEMO_PRINCIPAL, tripId);
    await c.notifications.settlingStarted(tripId, DEMO_PRINCIPAL);
    await c.notifications.settlingStarted(tripId, DEMO_PRINCIPAL);
    expect(sent.map((s) => s.endpoint)).toEqual(["https://push.example/new", "https://push.example/new"]);
  });

  it("sends the evening digest to members of trips with expenses today", async () => {
    const { c, leo, sent } = await withPush();
    await c.notifications.subscribe(leo, sub("leo-phone"));
    expect(await c.notifications.sendDigest()).toBe(1);
    expect(sent[0]).toMatchObject({ title: "Hoy en Cartagena" });
    expect(sent[0].body).toMatch(/^\d+ gastos · (debes|te deben) \$/);
  });

  it("writes each phone's notices in the language it was set to", async () => {
    const { c, tripId, seat, leo, sent } = await withPush();
    await c.notifications.subscribe(leo, sub("leo-phone"), "en");
    await c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, {
      currency: "COP",
      amount: 18_000,
      title: "Peaje",
      payers: [{ seatId: seat("Leo") }],
      split: { method: "equal", participants: [seat("Mateo"), seat("Leo")] },
    });
    await c.notifications.setLocale(leo, "es");
    await c.notifications.joinRequested(tripId, "Nadie");
    await c.notifications.settlingStarted(tripId, DEMO_PRINCIPAL);
    expect(sent.map((s) => s.body)).toEqual(["Mateo noted that you paid $18,000 · Peaje", "Mateo empezó a liquidar. Revisa tu parte y mira a quién pagarle."]);
  });

  it("sends nothing when push isn't configured", async () => {
    const c = createMemoryContainer({ ids: sequentialIds("id") });
    expect(c.notifications.enabled).toBe(false);
    expect(await c.notifications.sendDigest()).toBe(0);
  });
});

describe("Opening a link on a phone that already has a session", () => {
  it("says whose session it is, from another trip or from this one", async () => {
    const { c, tripId, seat } = await setup();
    const juli = PrincipalId("guest-juli");
    const toJuli = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat("Juli"));
    if (!toJuli.ok) throw toJuli.error;
    await c.membership.claimWithInvite(tripId, toJuli.value.token, { id: juli, kind: "guest" });

    // Ana organizes another trip and sends Caro's link; it's opened on Juli's phone.
    const ana = PrincipalId("user-ana");
    const other = await c.membership.createTrip({ principal: { id: ana, kind: "user" }, displayName: "Ana", name: "Tayrona", baseCurrency: "COP", people: ["Caro"] });
    if (!other.ok) throw other.error;
    const caro = other.value.seats.find((s) => s.displayName === "Caro")!.id as SeatId;
    const toCaro = await c.membership.issueInvite(ana, other.value.id, caro);
    if (!toCaro.ok) throw toCaro.error;
    const preview = await c.membership.previewInvite(other.value.id, toCaro.value.token, juli);
    expect(preview.ok && preview.value).toMatchObject({ state: "open", seatName: "Caro", viewer: { name: "Juli", tripName: "Cartagena" } });

    // Opened by Ana herself: she's in this trip under her own name.
    const own = await c.membership.previewInvite(other.value.id, toCaro.value.token, ana);
    expect(own.ok && own.value).toMatchObject({ state: "member", viewer: { name: "Ana", tripName: "Tayrona" } });

    // No session: nobody to warn about.
    const fresh = await c.membership.previewInvite(other.value.id, toCaro.value.token, null);
    expect(fresh.ok && fresh.value.viewer).toBeNull();

    const link = await c.membership.issueJoinLink(ana, other.value.id);
    if (!link.ok) throw link.error;
    const group = await c.membership.previewJoinLink(other.value.id, link.value.token, juli);
    expect(group.ok && group.value).toMatchObject({ state: "open", viewer: { name: "Juli", tripName: "Cartagena" } });
  });
});

describe("Shared photo albums", () => {
  it("lets any member add an album, tells the group, and only the adder or an organizer removes it", async () => {
    const sent: string[] = [];
    const push = { send: async (s: { endpoint: string }, m: { body: string }) => (sent.push(`${s.endpoint} ${m.body}`), "sent" as const) };
    const c = createMemoryContainer({ ids: sequentialIds("al"), push });
    const tripId = await seedCartagena(c);
    const trip = await c.membership.getTrip(DEMO_PRINCIPAL, tripId);
    if (!trip.ok) throw trip.error;
    const seat = (name: string) => trip.value.seats.find((s) => s.displayName === name)!.id as SeatId;
    const join = async (name: string) => {
      const invite = await c.membership.issueInvite(DEMO_PRINCIPAL, tripId, seat(name));
      if (!invite.ok) throw invite.error;
      const p = PrincipalId(`guest-${name}`);
      await c.membership.claimWithInvite(tripId, invite.value.token, { id: p, kind: "guest" });
      return p;
    };
    const leo = await join("Leo");
    const juli = await join("Juli");
    await c.notifications.subscribe(juli, { endpoint: "https://push.example/juli", p256dh: "k", auth: "a" });

    const added = await c.photos.addAlbum(leo, tripId, { url: "photos.app.goo.gl/AbC123" });
    expect(added.ok && added.value).toMatchObject({ provider: "google", label: null, canRemove: true });
    expect(sent).toEqual(["https://push.example/juli Leo agregó un álbum (Google Fotos). Sube ahí tus fotos del viaje."]);

    const seen = await c.photos.listAlbums(juli, tripId);
    expect(seen.ok && seen.value.map((a) => [a.url, a.canRemove])).toEqual([["https://photos.app.goo.gl/AbC123", false]]);
    const id = added.ok ? added.value.id : "";
    const juliRemoves = await c.photos.removeAlbum(juli, tripId, id);
    expect(!juliRemoves.ok && juliRemoves.error.code).toBe("forbidden");
    expect((await c.photos.removeAlbum(DEMO_PRINCIPAL, tripId, id)).ok).toBe(true);

    const stranger = await c.photos.listAlbums(PrincipalId("nobody"), tripId);
    expect(!stranger.ok && stranger.error.code).toBe("forbidden");
  });
});
