import Link from "next/link";
import { cacheLife } from "next/cache";
import { getI18n } from "@/app/i18n/server";
import { loadTrip } from "../data";
import { SCREEN_LIFE } from "../screen-life";
import { QuickAdd } from "./quick-add";

/**
 * Quick add for a trip. `overlay`: opened over another trip screen (the `@panel` slot), so closing
 * it on the Mac goes back to that screen.
 */
export async function NuevoGastoView({ tripId: raw, overlay = false }: { tripId: string; overlay?: boolean }) {
  "use cache: private";
  cacheLife(SCREEN_LIFE);
  const [{ c, principal, tripId, trip }, { t }] = await Promise.all([loadTrip(raw), getI18n()]);
  const copy = t.add;
  if (trip.status === "closed") {
    return (
      <main className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 px-8 text-center">
        <h1 className="text-[22px] font-bold tracking-tight">{copy.closedTitle}</h1>
        <p className="text-[15px] text-muted">{copy.closedBody}</p>
        <Link href={`/t/${tripId}/cuentas`} className="mt-2 flex min-h-12 items-center rounded-full bg-tint px-6 text-[15px] font-semibold">
          {copy.goToBalances}
        </Link>
      </main>
    );
  }
  const [presets, balances] = await Promise.all([
    c.ledger.getQuickAddDefaults(principal, tripId),
    trip.pot ? c.settlement.getTripBalances(principal, tripId) : null,
  ]);
  if (!presets.ok) throw new Error(copy.prepareFailed);
  // La vaca can pay; quick add warns when it doesn't have enough.
  const pot = trip.pot && balances?.ok && balances.value.pot ? { id: trip.pot.seatId as string, cash: balances.value.pot.cash } : null;
  const people = trip.seats
    .filter((s) => s.status === "active" && !s.awaitingApproval)
    .map((s) => ({
      id: s.id as string,
      name: s.id === trip.mySeatId ? t.common.you : s.displayName,
      initials: s.displayName.slice(0, s.displayName.length > 4 && s.displayName.startsWith("An") ? 2 : 1),
    }));
  return (
    <QuickAdd
      tripId={trip.id}
      currency={trip.baseCurrency}
      mySeatId={trip.mySeatId}
      people={people}
      pot={pot}
      presets={presets.value}
      overlay={overlay}
    />
  );
}
