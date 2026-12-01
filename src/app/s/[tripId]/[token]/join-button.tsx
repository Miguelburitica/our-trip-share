"use client";

import { useState, useTransition } from "react";
import { leaveThisDevice } from "@/app/offline/leave-device";
import { ui } from "@/app/ui/styles";
import { joinWithInviteAction } from "./actions";

/**
 * "Entrar como Juli". When this phone already has someone's session (Mateo, from another trip),
 * it says so and offers to enter as a different person instead of merging both into one.
 */
export function JoinButton({
  tripId,
  token,
  seatName,
  viewer,
  onlySwitch = false,
}: {
  tripId: string;
  token: string;
  seatName: string;
  viewer: { name: string; tripName: string } | null;
  /** The session is already in this trip as someone else: entering as them means switching. */
  onlySwitch?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const sameName = viewer && viewer.name.split(" ")[0].toLowerCase() === seatName.split(" ")[0].toLowerCase();
  const join = (asSomeoneElse: boolean) =>
    startTransition(async () => {
      if (asSomeoneElse) {
        const who = viewer?.name ?? "la otra persona";
        const ok = window.confirm(
          `Vas a salir de la sesión de ${who} en este teléfono. ${who} vuelve a entrar con su correo o con un enlace nuevo de quien organiza. ¿Seguir?`,
        );
        if (!ok || !(await leaveThisDevice(`entras como ${seatName}`))) return;
      }
      const r = await joinWithInviteAction(tripId, token, asSomeoneElse);
      if (r) setError(r.message);
    });

  return (
    <div className="flex flex-col gap-3">
      {error && <p className={ui.error}>{error}</p>}
      {!onlySwitch && (
        <button type="button" disabled={pending} onClick={() => join(false)} className={ui.primary}>
          {pending ? "Entrando…" : `Entrar como ${seatName}`}
        </button>
      )}
      {viewer && !sameName && (
        <>
          {!onlySwitch && (
            <p className={`${ui.hint} text-center`}>
              Este teléfono tiene la sesión de {viewer.name} ({viewer.tripName}). Si eres tú, entras con ella.
            </p>
          )}
          <button type="button" disabled={pending} onClick={() => join(true)} className={onlySwitch ? ui.secondary : ui.link}>
            ¿No eres {viewer.name}? Entrar como {seatName}
          </button>
        </>
      )}
    </div>
  );
}
