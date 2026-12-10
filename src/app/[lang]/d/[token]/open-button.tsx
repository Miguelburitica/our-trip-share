"use client";

import { useState, useTransition } from "react";
import { openDeviceLinkAction } from "@/app/device/actions";
import { leaveThisDevice } from "@/app/offline/leave-device";
import { useI18n } from "@/app/i18n/client";
import { ui } from "@/app/ui/styles";

/** "Abrir aquí": spends the one-time token. A session already here is left first (offline drafts warned about). */
export function OpenButton({ token, next, replacing }: { token: string; next?: string; replacing: boolean }) {
  const { t } = useI18n();
  const copy = t.device.link;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        disabled={pending}
        className={ui.primary}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            if (replacing && !(await leaveThisDevice(t.device.signOut.confirm))) return;
            const r = await openDeviceLinkAction(token, next);
            if (r) setError(r.message);
          })
        }
      >
        {pending ? copy.opening : copy.open}
      </button>
      {error && <p className={ui.error}>{error}</p>}
    </div>
  );
}
