import { currentPrincipal } from "@/composition/auth";
import { getContainer } from "@/composition/server";
import { tripVersion } from "@/composition/trip-version";
import { TripId } from "@/shared-kernel/ids";

/** Asked by `KeepFresh`: did anything this person sees in the trip change? Null: no session or not a member. */
export async function GET(_req: Request, { params }: { params: Promise<{ tripId: string }> }) {
  const { tripId } = await params;
  const principal = await currentPrincipal();
  const version = principal ? await tripVersion(await getContainer(), principal.id, TripId(tripId)) : null;
  return Response.json({ version }, { headers: { "cache-control": "private, no-store" } });
}
