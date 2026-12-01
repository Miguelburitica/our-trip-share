"use client";

import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@/app/i18n/client";
import { disablePush, enablePush, pushState, type PushState } from "./push";

/** "Avisos en este teléfono": turns Web Push on or off for this device. */
export function PushToggle() {
  const { t, locale } = useI18n();
  const copy = t.device.push;
  const [state, setState] = useState<PushState | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    pushState().then(setState).catch(() => setState("unsupported"));
  }, []);

  if (state === null) return null;
  const canToggle = state === "on" || state === "off";
  const toggle = () => start(async () => setState(await (state === "on" ? disablePush() : enablePush(locale)).catch(() => "off" as const)));

  return (
    <section aria-label={copy.label} className="flex flex-col gap-2.5 rounded-[22px] bg-surface px-4.5 py-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px] font-semibold">{copy.title}</span>
        {canToggle && (
          <button
            type="button"
            role="switch"
            aria-checked={state === "on"}
            onClick={toggle}
            disabled={pending}
            className={`relative h-8 w-[52px] flex-none rounded-full transition-colors ${state === "on" ? "bg-accent" : "bg-tint-2"} disabled:opacity-60`}
          >
            <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-all ${state === "on" ? "left-[24px]" : "left-1"}`} />
            <span className="sr-only">{state === "on" ? copy.turnOff : copy.turnOn}</span>
          </button>
        )}
      </div>
      <p className="text-[13px] text-muted">{state === "install-first" ? copy.installFirst : copy[state]}</p>
    </section>
  );
}
