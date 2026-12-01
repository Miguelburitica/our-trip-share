"use client";

import { plural, type Plural } from "@/app/i18n/define";
import { disablePush } from "@/app/notifications/push";
import { forgetEverything } from "./client";
import { pendingStore } from "./pending-store";

/**
 * Before this phone stops being this person's (sign out, or someone else takes it over): warn about
 * expenses not sent yet, then drop the offline copies and this device's notices.
 * `confirm` words the warning ("…{n} gastos que aún no suben…"). Returns false if the person chose to stay.
 */
export async function leaveThisDevice(confirm: Plural): Promise<boolean> {
  const waiting = (await pendingStore.list().catch(() => [])).filter((p) => p.status === "waiting").length;
  if (waiting > 0) {
    if (!window.confirm(plural(confirm, waiting))) return false;
  }
  await disablePush().catch(() => {});
  await forgetEverything();
  return true;
}
