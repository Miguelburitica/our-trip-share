"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { leaveThisDevice } from "@/app/offline/leave-device";
import { ui } from "@/app/ui/styles";
import { switchPersonAction } from "./actions";

/** Group link on a borrowed phone: "¿No eres Mateo? Entrar como otra persona". */
export function SwitchPerson({ tripId, token, name, primary = false }: { tripId: string; token: string; name: string; primary?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      const ok = window.confirm(
        `Vas a salir de la sesión de ${name} en este teléfono. ${name} vuelve a entrar con su correo o con un enlace nuevo de quien organiza. ¿Seguir?`,
      );
      if (!ok || !(await leaveThisDevice("entras como otra persona"))) return;
      await switchPersonAction(tripId, token);
      router.refresh();
    });
  return (
    <button type="button" onClick={run} disabled={pending} className={primary ? ui.secondary : `${ui.link} min-h-11 self-center`}>
      {pending ? "Cambiando…" : `¿No eres ${name}? Entrar como otra persona`}
    </button>
  );
}
