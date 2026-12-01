"use client";

import { useTransition } from "react";
import { signOutAction } from "@/app/t/[tripId]/actions";
import { leaveThisDevice } from "./leave-device";

/** "Cerrar sesión" that also wipes this phone's offline copies, warning about unsent expenses first. */
export function SignOutButton() {
  const [pending, start] = useTransition();
  const signOut = () =>
    start(async () => {
      if (!(await leaveThisDevice("cierras sesión"))) return;
      await signOutAction();
    });
  return (
    <button type="button" onClick={signOut} disabled={pending} className="min-h-11 text-[15px] text-muted">
      {pending ? "Cerrando…" : "Cerrar sesión"}
    </button>
  );
}
