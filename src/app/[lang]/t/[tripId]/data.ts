import "server-only";
import { notFound } from "next/navigation";
import { requireSessionPrincipal } from "@/composition/auth";
import { getContainer } from "@/composition/server";
import { TripId } from "@/shared-kernel/ids";
import { getI18n } from "@/app/i18n/server";

/**
 * Loads what every trip screen needs, or 404s if the caller isn't a member. For screens, which are
 * `'use cache: private'`: kept by the browser, never by the server.
 */
export async function loadTrip(rawTripId: string) {
  const { id: principal, kind } = await requireSessionPrincipal(`/t/${rawTripId}`);
  const { t } = await getI18n();
  const c = await getContainer();
  const tripId = TripId(rawTripId);
  const trip = await c.membership.getTrip(principal, tripId);
  if (!trip.ok) notFound();
  const names = new Map(trip.value.seats.map((s) => [s.id as string, s.displayName]));
  if (trip.value.pot) names.set(trip.value.pot.seatId, t.common.pot);
  const nameOf = (seatId: string) => (seatId === trip.value.mySeatId ? t.common.you : (names.get(seatId) ?? t.common.someone));
  return { c, principal, isGuest: kind === "guest", tripId, trip: trip.value, nameOf };
}
