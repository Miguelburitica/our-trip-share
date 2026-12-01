"use client";

import { disablePush } from "@/app/notifications/push";
import { forgetEverything } from "./client";
import { pendingStore } from "./pending-store";

/**
 * Before this phone stops being this person's (sign out, or someone else takes it over): warn about
 * expenses not sent yet, then drop the offline copies and this device's notices.
 * Returns false if the person chose to stay.
 */
export async function leaveThisDevice(action: string): Promise<boolean> {
  const waiting = (await pendingStore.list().catch(() => [])).filter((p) => p.status === "waiting").length;
  if (waiting > 0) {
    const n = waiting === 1 ? "1 gasto que aún no sube" : `${waiting} gastos que aún no suben`;
    if (!window.confirm(`En este teléfono hay ${n}. Si ${action} ahora, se pierden. ¿Seguir igual?`)) return false;
  }
  await disablePush().catch(() => {});
  await forgetEverything();
  return true;
}
