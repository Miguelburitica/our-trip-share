"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { leaveThisDevice } from "@/app/offline/leave-device";
import { ui } from "@/app/ui/styles";
import { useI18n } from "@/app/i18n/client";
import { switchPersonAction } from "./actions";

/** Group link on a borrowed phone: "¿No eres Mateo? Entrar como otra persona". */
export function SwitchPerson({ tripId, token, name, primary = false }: { tripId: string; token: string; name: string; primary?: boolean }) {
  const { t, f } = useI18n();
  const copy = t.join;
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      const ok = window.confirm(f(copy.leaveSession, { name }));
      if (!ok || !(await leaveThisDevice(copy.leaveDevice))) return;
      await switchPersonAction(tripId, token);
      router.refresh();
    });
  return (
    <button type="button" onClick={run} disabled={pending} className={primary ? ui.secondary : `${ui.link} min-h-11 self-center`}>
      {pending ? copy.switching : f(copy.notYouOther, { name })}
    </button>
  );
}
