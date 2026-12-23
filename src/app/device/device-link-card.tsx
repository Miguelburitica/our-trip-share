"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useI18n } from "@/app/i18n/client";
import { issueDeviceLinkAction } from "./actions";

/**
 * "Abrir en otro dispositivo": shows a QR (computer → phone) and a link to copy or share
 * (phone → computer). The link is made on demand, works once, and expires in an hour.
 */
export function DeviceLinkCard({ next }: { next?: string }) {
  const { t } = useI18n();
  const copy = t.device.link;
  const [link, setLink] = useState<{ url: string; qrSvg: string } | null>(null);
  const [error, setError] = useState<{ message: string; guest?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  const create = () =>
    startTransition(async () => {
      setError(null);
      setCopied(false);
      const r = await issueDeviceLinkAction(next);
      if (r.ok) setLink(r);
      else setError(r);
    });

  return (
    <section aria-label={copy.label} className="flex flex-col gap-2.5">
      <div className="flex flex-col px-1">
        <h2 className="text-[15px] font-semibold">{copy.title}</h2>
        <p className="text-[13px] text-muted">{link ? copy.ready : copy.body}</p>
      </div>
      {link ? (
        <div className="flex flex-col items-center gap-4 rounded-[28px] bg-surface px-5 py-5 shadow-card">
          <div
            role="img"
            aria-label={copy.qr}
            className="size-48 rounded-2xl bg-bg p-2 [&>svg]:size-full"
            dangerouslySetInnerHTML={{ __html: link.qrSvg }}
          />
          <div className="flex w-full gap-2">
            {canShare && (
              <button
                type="button"
                onClick={() => navigator.share({ url: link.url }).catch(() => {})}
                className="min-h-12 flex-1 rounded-full bg-ink text-[15px] font-semibold text-bg"
              >
                {copy.share}
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(link.url);
                setCopied(true);
              }}
              className="min-h-12 flex-1 rounded-full bg-tint text-[15px] font-semibold"
            >
              {copied ? copy.copied : copy.copy}
            </button>
          </div>
          <p className="text-center text-[13px] text-muted">{copy.warning}</p>
        </div>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={create}
          className="flex min-h-12 items-center justify-center self-start rounded-full bg-tint px-5 text-[15px] font-semibold disabled:opacity-50"
        >
          {pending ? copy.creating : copy.create}
        </button>
      )}
      {error && (
        <p className="px-1 text-[13px] text-accent-text">
          {error.message}{" "}
          {error.guest && (
            <Link href={`/entrar?next=${encodeURIComponent(next ?? "/viajes")}`} className="font-semibold underline">
              {t.settings.saveAccess}
            </Link>
          )}
        </p>
      )}
    </section>
  );
}
