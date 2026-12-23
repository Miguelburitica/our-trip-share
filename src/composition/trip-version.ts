import { createHash } from "node:crypto";
import type { PrincipalId, TripId } from "@/shared-kernel/ids";
import type { Container } from "./container";
import { sharingReads } from "./share-reads";

/**
 * A fingerprint of everything the trip screens show this person. Same version, same screens: the
 * phone keeps its copies until this changes. Null when the caller isn't in the trip.
 *
 * It hashes the use cases' own answers, so it can't forget a table a screen reads. A screen that
 * starts showing something new must add it here.
 */
export function tripVersion(c: Container, principal: PrincipalId, tripId: TripId, now = new Date()): Promise<string | null> {
  return sharingReads(() => fingerprint(c, principal, tripId, now));
}

async function fingerprint(c: Container, principal: PrincipalId, tripId: TripId, now: Date): Promise<string | null> {
  const trip = await c.membership.getTrip(principal, tripId);
  if (!trip.ok) return null;
  const shown = await Promise.all([
    c.ledger.listTripExpenses(principal, tripId),
    c.ledger.listHeldChanges(principal, tripId),
    c.ledger.getQuickAddDefaults(principal, tripId),
    c.settlement.getTripBalances(principal, tripId),
    c.settlement.listMyNotices(principal, tripId),
    c.settlement.getMyHandles(principal, tripId),
    c.settlement.getHandlesToPay(principal, tripId),
    c.settlement.getMyShareReview(principal, tripId),
    c.settlement.listShareReviews(principal, tripId),
    c.settlement.getSummaryLink(principal, tripId),
    c.photos.listAlbums(principal, tripId),
  ]);
  // "Hoy" and "Ayer" change at midnight even if the trip doesn't.
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(now);
  return createHash("sha256").update(JSON.stringify([day, trip.value, shown])).digest("base64url").slice(0, 22);
}
