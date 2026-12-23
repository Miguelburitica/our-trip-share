"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { cobroMessage, whatsappUrl } from "@/app/ui/cobro";
import { plainAmount } from "@/app/ui/money";
import { useI18n } from "@/app/i18n/client";
import { BigAmount } from "@/app/ui/big-amount";
import { confirmSettlementAction, disputeSettlementAction, recordSettlementAction, type SettleResult } from "./actions";

const METHODS = ["breb", "nequi", "cash", "daviplata", "bank"] as const;

const noSubscribe = () => () => {};
/** Browser-only values without a hydration mismatch: the server snapshot is "". */
const useBrowser = (read: () => string) => useSyncExternalStore(noSubscribe, read, () => "");

type Handle = { kind: string; value: string };

export interface SheetTransfer {
  from: string;
  to: string;
  amount: number;
  pendingSettlementId: string | null;
  /** The pending payment's amount, which can differ from what the plan says is owed now. */
  pendingAmount?: number;
  /** Liquidando: moved off the frozen plan by a later change. */
  adjusted?: boolean;
}

/**
 * A plan row that involves me opens a sheet: Cobrar when I'm owed (WhatsApp cobro, "Ya me pagó",
 * or confirm a pending payment) and Pagar when I owe ("Ya pagué"). Rows between other people stay
 * plain text.
 */
export function TransferRow(props: {
  tripId: string;
  tripName: string;
  currency: string;
  transfer: SheetTransfer;
  mySeatId: string;
  /** Display names; "Tú" is resolved here. */
  names: Record<string, string>;
  /** My saved "cómo me pagan", for the cobro message. */
  myHandles: Handle[];
  /** The receiver's details when I owe them (privacy: only debtors get them). */
  theirHandles: Handle[] | null;
  initiallyOpen?: boolean;
  /** Cerrado: no more payments, so no sheet. */
  readOnly?: boolean;
  /** La vaca's seat when I keep it: I collect and pay for it. */
  potIHold?: string | null;
}) {
  const { t: tr, f, money } = useI18n();
  const copy = tr.accounts.sheet;
  const { transfer: t, mySeatId, names } = props;
  const mine = (id: string) => id === mySeatId || (props.potIHold != null && id === props.potIHold);
  const collecting = mine(t.to);
  const paying = mine(t.from);
  const label = (id: string) => (id === mySeatId ? tr.common.you : (names[id] ?? tr.common.someone));
  const subtitle = t.pendingSettlementId
    ? collecting
      ? f(copy.paidYouClaim, { name: names[t.from] })
      : paying
        ? copy.youTold
        : copy.saysPaid
    : collecting
      ? t.to === props.potIHold
        ? copy.forPot
        : copy.paysYou
      : paying
        ? t.from === props.potIHold
          ? copy.returnFromPot
          : copy.youPay
        : copy.between;
  const note = t.adjusted && !t.pendingSettlementId ? f(copy.adjustment, { note: subtitle }) : subtitle;

  const dialog = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState(0);
  useEffect(() => {
    if (props.initiallyOpen) dialog.current?.showModal();
  }, [props.initiallyOpen]);

  const row = (
    <>
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="text-[15px] font-semibold">
          {label(t.from)} → {label(t.to)}
        </span>
        <span className={`text-[13px] ${t.pendingSettlementId && collecting ? "font-semibold text-accent-text" : "text-muted"}`}>{note}</span>
      </span>
      <span className="tabular text-[15px] font-semibold">{money(t.amount, props.currency)}</span>
    </>
  );

  if ((!collecting && !paying) || props.readOnly) return <li className="flex min-h-[58px] items-center gap-3">{row}</li>;

  return (
    <li>
      <button type="button" onClick={() => dialog.current?.showModal()} className="flex min-h-[58px] w-full items-center gap-3">
        {row}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="text-muted" aria-hidden="true">
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        aria-label={collecting ? f(copy.collectFrom, { name: names[t.from] }) : f(copy.payTo, { name: names[t.to] })}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        onClose={() => setSession((n) => n + 1)}
        className="m-0 mx-auto mt-auto w-full max-w-[480px] rounded-t-[32px] bg-bg p-0 text-ink lg:mb-auto lg:rounded-b-[32px] backdrop:bg-[rgba(14,31,58,.4)]"
      >
        <SheetBody key={session} {...props} collecting={collecting} close={() => dialog.current?.close()} />
      </dialog>
    </li>
  );
}

function SheetBody(props: {
  tripId: string;
  tripName: string;
  currency: string;
  transfer: SheetTransfer;
  names: Record<string, string>;
  myHandles: Handle[];
  theirHandles: Handle[] | null;
  collecting: boolean;
  close: () => void;
}) {
  const { t: tr, f, money, locale, handlesLine, handleKind } = useI18n();
  const copy = tr.accounts.sheet;
  const { transfer: t, names, collecting } = props;
  const other = collecting ? names[t.from] : names[t.to];
  const origin = useBrowser(() => window.location.origin);
  const [copiedHandle, setCopiedHandle] = useState<number | null>(null);
  const [method, setMethod] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<SettleResult>) =>
    startTransition(async () => {
      setError(null);
      const r = await action();
      if (r.ok) props.close();
      else setError(r.message);
    });

  const record = () =>
    method && run(() => recordSettlementAction({ tripId: props.tripId, from: t.from, to: t.to, amount: t.amount, method }));

  const message = () =>
    cobroMessage({
      debtorName: names[t.from],
      tripName: props.tripName,
      amount: t.amount,
      currency: props.currency,
      handle: handlesLine(props.myHandles),
      detailUrl: `${origin}/t/${props.tripId}/cuentas`,
      locale,
    });

  const methodPicker = (
    <div role="group" aria-label={collecting ? copy.howTheyPaid : copy.howYouPaid} className="flex flex-wrap gap-2">
      {METHODS.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={method === id}
          onClick={() => setMethod(id)}
          className={`min-h-[42px] rounded-full px-4 text-sm font-semibold ${method === id ? "bg-ink text-bg" : "bg-tint"}`}
        >
          {tr.accounts.methods[id]}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-5 px-5 pt-3 pb-8">
      <span aria-hidden="true" className="mx-auto h-1.5 w-10 rounded-full bg-tint-2 lg:hidden" />
      <header className="flex items-center justify-between">
        <h2 className="text-[17px] font-semibold">{f(collecting ? copy.collectFrom : copy.payTo, { name: other })}</h2>
        <button type="button" onClick={props.close} aria-label={tr.common.close} className="flex size-11 flex-none items-center justify-center rounded-full bg-tint">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </header>

      <div className="flex flex-col items-center gap-1">
        <BigAmount rem={2.75} className={`text-center ${collecting ? "" : "text-accent-text"}`}>
          {money(t.pendingSettlementId ? (t.pendingAmount ?? t.amount) : t.amount, props.currency)}
        </BigAmount>
        <span className="text-center text-sm text-muted">
          {t.pendingSettlementId
            ? collecting
              ? f(copy.pendingFrom, { name: other })
              : f(copy.pendingTo, { name: other })
            : collecting
              ? f(copy.owesYou, { name: other, trip: props.tripName })
              : f(copy.youOwe, { name: other })}
        </span>
      </div>

      {t.pendingSettlementId && collecting ? (
        <>
          <p className="rounded-2xl bg-accent-soft px-4 py-3 text-[15px] text-accent-text">
            {f(copy.checkFirst, { name: other })}
          </p>
          <button type="button" disabled={pending} onClick={() => run(() => confirmSettlementAction(props.tripId, t.pendingSettlementId!))} className="min-h-14 rounded-full bg-accent text-[17px] font-semibold text-white disabled:opacity-50">
            {copy.gotIt}
          </button>
          <button type="button" disabled={pending} onClick={() => run(() => disputeSettlementAction(props.tripId, t.pendingSettlementId!))} className="min-h-12 rounded-full bg-tint text-[15px] font-semibold disabled:opacity-50">
            {copy.didntGetIt}
          </button>
        </>
      ) : t.pendingSettlementId ? (
        <p className="rounded-2xl bg-tint px-4 py-3 text-[15px]">
          {f(copy.waiting, { name: other })}
        </p>
      ) : collecting ? (
        <>
          {props.myHandles.length > 0 ? (
            <p className="rounded-2xl bg-tint px-4 py-3 text-[14px]">
              <span className="font-semibold">{copy.inMessage}</span> {handlesLine(props.myHandles)}{" "}
              <a href={`/t/${props.tripId}/viaje#pagos`} className="font-semibold text-accent-text">
                {copy.change}
              </a>
            </p>
          ) : (
            <a href={`/t/${props.tripId}/viaje#pagos`} className="rounded-2xl bg-tint px-4 py-3 text-[14px]">
              <span className="font-semibold text-accent-text">{copy.addHandles}</span>
              {copy.addHandlesRest}
            </a>
          )}
          <a
            href={whatsappUrl(message())}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-14 items-center justify-center rounded-full bg-accent text-[17px] font-semibold text-white"
          >
            {copy.sendWhatsApp}
          </a>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard?.writeText(message());
              setCopied(true);
            }}
            className="-mt-2 min-h-11 text-[15px] font-semibold text-accent-text"
          >
            {copied ? copy.messageCopied : copy.copyMessage}
          </button>
          <div className="flex flex-col gap-3 rounded-3xl bg-surface p-4 shadow-card">
            <span className="text-[15px] font-semibold">{copy.paidYouHow}</span>
            {methodPicker}
            <button type="button" disabled={!method || pending} onClick={record} className="min-h-12 rounded-full bg-ink text-[15px] font-semibold text-bg disabled:bg-tint-2 disabled:text-muted">
              {pending ? tr.common.saving : copy.theyPaid}
            </button>
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard?.writeText(plainAmount(t.amount, props.currency));
              setCopied(true);
            }}
            className="-mt-2 min-h-11 text-[15px] font-semibold text-accent-text"
          >
            {copied ? copy.amountCopied : copy.copyAmount}
          </button>
          {props.theirHandles && props.theirHandles.length > 0 ? (
            <ul className="flex flex-col rounded-3xl bg-surface px-4 py-1 shadow-card">
              {props.theirHandles.map((h, i) => (
                <li key={i} className="flex min-h-[54px] items-center gap-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[13px] text-muted">{handleKind(h.kind)}</span>
                    <span className="truncate text-[15px] font-semibold">{h.value}</span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(h.value);
                      setCopiedHandle(i);
                    }}
                    className="min-h-10 rounded-full bg-tint px-4 text-[13px] font-semibold"
                  >
                    {copiedHandle === i ? copy.copied : copy.copy}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl bg-tint px-4 py-3 text-[14px] text-muted">{f(copy.noHandles, { name: other })}</p>
          )}
          <span className="px-1 text-[15px] font-semibold">{copy.howDidYouPay}</span>
          {methodPicker}
          <button type="button" disabled={!method || pending} onClick={record} className="min-h-14 rounded-full bg-accent text-[17px] font-semibold text-white disabled:bg-tint-2 disabled:text-muted">
            {pending ? tr.common.saving : copy.iPaid}
          </button>
          <p className="px-1 text-[13px] text-muted">{f(copy.theyConfirm, { name: other })}</p>
        </>
      )}

      {error && (
        <p role="alert" className="rounded-2xl bg-accent-soft px-4 py-3 text-[15px] text-accent-text">
          {error}
        </p>
      )}
    </div>
  );
}
