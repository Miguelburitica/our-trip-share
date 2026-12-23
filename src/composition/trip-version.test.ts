import { describe, expect, it, vi } from "vitest";
import { DAY, fixedClock } from "@/shared-kernel/clock";
import { PrincipalId, sequentialIds, TripId, type SeatId } from "@/shared-kernel/ids";
import { InMemoryExpenseRepository } from "@/contexts/expense-ledger/infrastructure/in-memory-expense-repository";
import { InMemoryTripRepository } from "@/contexts/trip-membership/infrastructure/in-memory-trip-repository";
import { createMemoryContainer } from "./container";
import { DEMO_PRINCIPAL, seedCartagena } from "./demo-seed";
import { shareable, sharingReads } from "./share-reads";
import { tripVersion } from "./trip-version";

const NOW = "2026-11-22T20:00:00-05:00";
const setup = async () => {
  const clock = fixedClock(NOW);
  const c = createMemoryContainer({ clock, ids: sequentialIds("id") });
  const tripId = await seedCartagena(c);
  const trip = await c.membership.getTrip(DEMO_PRINCIPAL, tripId);
  if (!trip.ok) throw trip.error;
  const seat = (name: string) => trip.value.seats.find((s) => s.displayName === name)!.id as SeatId;
  const version = (who = DEMO_PRINCIPAL, now = new Date(NOW)) => tripVersion(c, who, tripId, now);
  return { c, clock, tripId, seat, version };
};

describe("tripVersion", () => {
  it("stays the same while nothing changes, and moves at midnight", async () => {
    const { clock, version } = await setup();
    const first = await version();
    expect(first).toMatch(/^[\w-]{22}$/);
    clock.advance(3 * 60 * 60 * 1000 - 1);
    expect(await version()).toBe(first);
    expect(await version(DEMO_PRINCIPAL, new Date(Date.parse(NOW) + DAY))).not.toBe(first);
  });

  it("moves with an expense, a payment, an album and a saved group", async () => {
    const { c, tripId, seat, version } = await setup();
    const seen = [await version()];
    const moved = async (change: Promise<{ ok: boolean }>) => {
      expect((await change).ok).toBe(true);
      const next = await version();
      expect(seen).not.toContain(next);
      seen.push(next);
    };
    await moved(c.ledger.recordExpense(DEMO_PRINCIPAL, tripId, { currency: "COP", amount: 50_000, category: "otro", title: "Taxi" }));
    await moved(c.settlement.recordSettlement(DEMO_PRINCIPAL, tripId, { from: seat("Juli"), to: seat("Mateo"), amount: 100_000, method: "cash" }));
    await moved(c.photos.addAlbum(DEMO_PRINCIPAL, tripId, { url: "https://photos.app.goo.gl/abc123" }));
    await moved(c.ledger.saveSplitGroup(DEMO_PRINCIPAL, tripId, { name: "Los del taxi", seatIds: [seat("Mateo"), seat("Ana")] }));
  });

  it("is null for someone who isn't in the trip", async () => {
    const { c, version } = await setup();
    expect(await version(PrincipalId("stranger"))).toBeNull();
    expect(await tripVersion(c, DEMO_PRINCIPAL, TripId("nope"))).toBeNull();
  });
});

describe("shared reads", () => {
  it("reads the trip and its expenses once for a whole version check", async () => {
    const trips = vi.spyOn(InMemoryTripRepository.prototype, "get");
    const expenses = vi.spyOn(InMemoryExpenseRepository.prototype, "listByTrip");
    const { version } = await setup();
    trips.mockClear();
    expenses.mockClear();
    await version();
    expect([trips.mock.calls.length, expenses.mock.calls.length]).toEqual([1, 1]);
    vi.restoreAllMocks();
  });

  it("reads again outside the scope and in the next one", async () => {
    let reads = 0;
    const read = shareable(async (id: string) => `${id}${++reads}`);
    expect(await sharingReads(() => Promise.all([read("a"), read("a"), read("b")]))).toEqual(["a1", "a1", "b2"]);
    expect([await read("a"), await read("a")]).toEqual(["a3", "a4"]);
    expect(await sharingReads(() => read("a"))).toBe("a5");
  });
});
