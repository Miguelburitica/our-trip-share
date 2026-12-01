"use server";

import { redirect } from "next/navigation";
import { ensurePrincipal, startFreshGuest } from "@/composition/auth";
import { getContainer } from "@/composition/server";
import { TripId } from "@/shared-kernel/ids";
import { ERROR_COPY } from "@/app/ui/copy";

export type JoinState = { message: string } | null;

/** "Entrar como Juli": a guest session on this device if needed, then the compare-and-set claim. */
export async function joinWithInviteAction(tripId: string, token: string, asSomeoneElse = false): Promise<JoinState> {
  // A borrowed phone: whoever is signed in here isn't the person opening the link.
  const principal = asSomeoneElse ? await startFreshGuest() : await ensurePrincipal();
  const c = await getContainer();
  const result = await c.membership.claimWithInvite(TripId(tripId), token, principal);
  if (!result.ok) return { message: result.error.message || ERROR_COPY[result.error.code] };
  redirect(`/t/${result.value.id}`);
}
