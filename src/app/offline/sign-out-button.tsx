"use client";

import { useTransition } from "react";
import { signOutAction } from "@/app/[lang]/t/[tripId]/actions";
import { useI18n } from "@/app/i18n/client";
import { leaveThisDevice } from "./leave-device";

/** "Cerrar sesión" that also wipes this phone's offline copies, warning about unsent expenses first. */
export function SignOutButton() {
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const signOut = () =>
    start(async () => {
      if (!(await leaveThisDevice(t.device.signOut.confirm))) return;
      await signOutAction();
    });
  return (
    <button type="button" onClick={signOut} disabled={pending} className="min-h-11 text-[15px] text-muted">
      {pending ? t.device.signOut.pending : t.device.signOut.cta}
    </button>
  );
}
