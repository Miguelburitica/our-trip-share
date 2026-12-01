"use client";

import { useState, useTransition } from "react";
import { useI18n } from "@/app/i18n/client";
import { rich } from "@/app/i18n/rich";
import { reviewShareAction } from "./cuentas/actions";

/**
 * "Revisa tu parte" (PRODUCT_SPEC §6.6): once the trip is Liquidando, each person checks the
 * expenses they're in and says "Todo bien" or asks the organizer, privately.
 */
export function ReviewCard(props: {
  tripId: string;
  currency: string;
  total: number;
  items: Array<{ id: string; title: string; share: number }>;
  question: string | null;
}) {
  const { t, plural, money } = useI18n();
  const copy = t.home.review;
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState(props.question ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const send = (status: "ok" | "question") =>
    startTransition(async () => {
      setError(null);
      const r = await reviewShareAction(props.tripId, status, status === "question" ? note : undefined);
      if (!r.ok) setError(r.message);
      else setAsking(false);
    });

  return (
    <section aria-label={copy.title} className="flex flex-col gap-4 rounded-[28px] bg-surface px-5 py-5 shadow-card">
      <div className="flex flex-col gap-1">
        <h2 className="text-[17px] font-semibold">{copy.title}</h2>
        <p className="text-[15px] text-ink-2">
          {rich(copy.yourShare, {
            amount: <strong className="tabular font-semibold text-ink">{money(props.total, props.currency)}</strong>,
            count: plural(copy.expenses, props.items.length),
          })}
        </p>
      </div>

      {props.items.length > 0 && (
        <details className="group -mx-1 rounded-2xl bg-tint px-4 py-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-[15px] font-semibold">
            {copy.seeMine}
            <span aria-hidden className="text-muted transition-transform group-open:rotate-90">›</span>
          </summary>
          <ul className="flex flex-col pb-2">
            {props.items.map((i) => (
              <li key={i.id} className="flex min-h-10 items-center justify-between gap-3 text-[15px]">
                <span className="truncate">{i.title}</span>
                <span className="tabular font-semibold">{money(i.share, props.currency)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {props.question && !asking && (
        <div className="flex flex-col gap-0.5 rounded-2xl bg-accent-soft px-4 py-3 text-accent-text">
          <p className="text-[15px] font-semibold">“{props.question}”</p>
          <p className="text-[13px] text-accent-text/80">{copy.yourQuestion}</p>
        </div>
      )}

      {asking ? (
        <div className="flex flex-col gap-2.5">
          <label htmlFor="review-note" className="px-1 text-[15px] font-semibold">
            {copy.whatsOff}
          </label>
          <textarea
            id="review-note"
            value={note}
            maxLength={280}
            rows={3}
            autoFocus
            onChange={(e) => setNote(e.target.value)}
            placeholder={copy.placeholder}
            className="w-full resize-none rounded-2xl bg-tint px-4 py-3 text-[16px] outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent/50"
          />
          <p className="px-1 text-[13px] text-muted">{copy.private}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending || !note.trim()}
              onClick={() => send("question")}
              className="min-h-12 flex-1 rounded-full bg-ink text-[15px] font-semibold text-bg disabled:bg-tint-2 disabled:text-muted"
            >
              {pending ? copy.sending : copy.send}
            </button>
            <button type="button" disabled={pending} onClick={() => setAsking(false)} className="min-h-12 flex-1 rounded-full bg-tint text-[15px] font-semibold">
              {t.common.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => send("ok")}
            className="min-h-12 flex-1 rounded-full bg-accent text-[15px] font-semibold text-white disabled:opacity-60"
          >
            {props.question ? copy.clear : copy.allGood}
          </button>
          <button type="button" disabled={pending} onClick={() => setAsking(true)} className="min-h-12 flex-1 rounded-full bg-tint text-[15px] font-semibold">
            {props.question ? copy.changeQuestion : copy.ask}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-accent-text">
          {error}
        </p>
      )}
    </section>
  );
}
