"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { parseAmount as parseTyped } from "@/app/ui/money";
import { useI18n } from "@/app/i18n/client";
import { AmountField } from "./amount-field";
import { CURRENCIES, isCurrencyCode } from "@/shared-kernel/money/currency";
import { FxRate } from "@/shared-kernel/money/fx-rate";
import { queueExpense, syncPending, withTimeout } from "@/app/offline/client";
import { deleteSplitGroupAction, quoteRateAction, recordExpenseAction, saveSplitGroupAction, scanReceiptAction } from "../actions";

const CATEGORIES = ["comida", "transporte", "super", "tragos", "alojamiento", "planes"] as const;

const CURRENCY_CODES = Object.keys(CURRENCIES);
const decimalsOf = (code: string) => (isCurrencyCode(code) ? CURRENCIES[code].exponent : 0);

/** "≈ $98.000" in the trip's currency, or null while there's no rate. */
function toBase(amount: number, from: string, to: string, rate: string | null): number | null {
  if (!rate || !amount || !isCurrencyCode(from) || !isCurrencyCode(to)) return null;
  try {
    return FxRate.parse(rate).convert(amount, from, to);
  } catch {
    return null;
  }
}

interface Person {
  id: string;
  name: string;
  initials: string;
}

interface Group {
  id: string;
  name: string;
  seatIds: string[];
  canDelete: boolean;
}

interface Presets {
  participants: string[];
  sameAsLast: string[] | null;
  preselected: boolean;
  groups: Group[];
}

/** Phone photos are 3–12MB: send a 1600px JPEG instead (enough to read, fast on mobile data). PDFs go as they are. */
async function shrinkPhoto(file: File): Promise<File> {
  if (file.type === "application/pdf") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (blob) return new File([blob], "factura.jpg", { type: "image/jpeg" });
  } catch {
    // Formats the browser can't decode go up as they are; the server checks type and size.
  }
  return file;
}

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function QuickAdd(props: {
  tripId: string;
  currency: string;
  mySeatId: string;
  people: Person[];
  /** La vaca, if the trip has one: it can pay (never owes). */
  pot?: { id: string; cash: number } | null;
  presets: Presets;
  /** Opened over another trip screen (desktop side panel): closing goes back to it. */
  overlay?: boolean;
}) {
  const i = useI18n();
  const { t, f, plural, money: fmt, parseAmount, parseRate, rateShort } = i;
  const copy = t.add;
  // The typed amount, with "," as the decimal mark whatever the language (see typedAmount).
  const [digits, setDigits] = useState("");
  // The expense's currency; the trip's (props.currency) unless they pick another.
  const [cur, setCur] = useState(props.currency);
  const [quote, setQuote] = useState<{ currency: string; rate: string | null } | null>(null);
  const [cardCharge, setCardCharge] = useState<string | null>(null);
  // A rate typed by hand (cash exchanged at a casa de cambio): "1 DOP = 62".
  const [manualRate, setManualRate] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("otro");
  // "+ Personalizado": the person names it. Stored as category "otro" with this title; null = not chosen.
  const [custom, setCustom] = useState<string | null>(null);
  const [payerId, setPayerId] = useState(props.mySeatId);
  const [choosingPayer, setChoosingPayer] = useState(false);
  const [selected, setSelected] = useState<string[]>(() => props.presets.participants);
  const [groups, setGroups] = useState<Group[]>(props.presets.groups);
  const [naming, setNaming] = useState<string | null>(null);
  const [groupError, setGroupError] = useState<string | null>(null);
  // `photo` is set when it was taken without signal: it stays on the phone and goes up with the expense.
  const [receipt, setReceipt] = useState<{ path: string | null; photo?: Blob; title: string | null; note: string | null } | null>(null);
  const [scanning, setScanning] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<null | { kind: "saved"; warnings: string[]; held?: boolean; paidBy?: string } | { kind: "queued" } | { kind: "error"; message: string }>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const foreign = cur !== props.currency;
  const amount = parseTyped(digits, cur) ?? 0;
  const rate = quote?.currency === cur ? quote.rate : null;
  const charged = cardCharge === null ? null : parseAmount(cardCharge, props.currency);
  const typedRate = manualRate === null ? null : parseRate(manualRate);
  const approxBase = foreign ? (charged ?? toBase(amount, cur, props.currency, typedRate ?? (manualRate === null ? rate : null))) : null;
  // A typed rate far from the day's is probably a typo ("39" for "3.900").
  const farFromDay = typedRate !== null && rate !== null && Math.abs(Number(typedRate) / Number(rate) - 1) > 0.25;

  useEffect(() => {
    if (!foreign) return;
    let live = true;
    quoteRateAction(props.tripId, cur).then((r) => live && setQuote({ currency: cur, rate: r.ok ? r.rate : null }));
    return () => {
      live = false;
    };
  }, [cur, foreign, props.tripId]);

  const pickCurrency = (code: string) => {
    setStatus(null);
    setCur(code);
    setDigits("");
    setCardCharge(null);
    setManualRate(null);
  };
  const payers: Person[] = props.pot ? [...props.people, { id: props.pot.id, name: copy.thePot, initials: "V" }] : props.people;
  const payer = payers.find((p) => p.id === payerId) ?? payers[0];
  const potPays = props.pot != null && payer.id === props.pot.id;
  const potShort = potPays && !foreign && amount > props.pot!.cash;
  const n = selected.length;
  const each = Math.floor(amount / Math.max(n, 1));
  const perPerson = !n || !amount
    ? copy.pickWho
    : amount % n
      ? f(copy.eachRange, { min: fmt(each, cur), max: fmt(each + 1, cur) })
      : f(copy.each, { amount: fmt(each, cur) });

  const type = (typed: string) => {
    setStatus(null);
    setDigits(typed);
  };
  const toggle = (id: string) => {
    setStatus(null);
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  const cannotSave = amount === 0 || n === 0 || pending;

  const everyone = props.people.map((p) => p.id);
  const matchedGroup = groups.find((g) => sameSet(g.seatIds, selected));
  const sameAsLast = props.presets.sameAsLast;
  const missing = props.people.filter((p) => !selected.includes(p.id)).map((p) => (p.id === props.mySeatId ? copy.youLower : p.name));
  const splitLabel =
    n === 0
      ? copy.pickWho
      : n === props.people.length
        ? copy.everyone
        : matchedGroup
          ? f(copy.groupWithCount, { group: matchedGroup.name, count: plural(copy.people, n) })
          : n === 1
            ? selected[0] === props.mySeatId
              ? copy.onlyYou
              : f(copy.only, { name: props.people.find((p) => p.id === selected[0])?.name ?? "" })
            : missing.length <= 2
              ? f(copy.allBut, { names: i.list(missing) })
              : f(copy.among, { n });

  const scan = async (file: File) => {
    setStatus(null);
    setScanning(true);
    const photo = await shrinkPhoto(file);
    const keepOnPhone = () =>
      setReceipt({ path: null, photo, title: null, note: copy.offlinePhoto });
    if (!navigator.onLine) {
      keepOnPhone();
      setScanning(false);
      return;
    }
    try {
      const form = new FormData();
      form.set("tripId", props.tripId);
      form.set("photo", photo);
      const r = await withTimeout(scanReceiptAction(form), 20_000);
      if (!r.ok) {
        setStatus({ kind: "error", message: r.message });
        return;
      }
      setReceipt({ path: r.receiptPath, title: r.title, note: r.note ?? (r.read ? null : copy.photoAttached) });
      if (r.currency && r.currency !== cur && CURRENCY_CODES.includes(r.currency)) {
        setCur(r.currency);
        setCardCharge(null);
        setManualRate(null);
      }
      if (r.amount) {
        const d = decimalsOf(r.currency ?? cur);
        setDigits(d ? `${Math.floor(r.amount / 10 ** d)},${String(r.amount % 10 ** d).padStart(d, "0")}` : String(r.amount));
      }
      // A name they already typed wins over what the receipt says.
      if (r.category && !custom?.trim()) {
        setCategory(r.category);
        setCustom(null);
      }
    } catch {
      // No answer: keep the photo here; it goes up with the expense when there's signal.
      keepOnPhone();
    } finally {
      setScanning(false);
    }
  };

  const pick = (ids: string[]) => {
    setStatus(null);
    setNaming(null);
    setSelected(ids);
  };
  const saveGroup = (name: string) =>
    startTransition(async () => {
      const r = await saveSplitGroupAction(props.tripId, name, selected);
      if (r.ok) {
        setGroups((gs) => [...gs, r.group]);
        setNaming(null);
        setGroupError(null);
      } else setGroupError(r.message);
    });
  const deleteGroup = (g: Group) =>
    startTransition(async () => {
      const r = await deleteSplitGroupAction(props.tripId, g.id);
      if (r.ok) setGroups((gs) => gs.filter((x) => x.id !== g.id));
      else setGroupError(r.message ?? copy.deleteGroupFailed);
    });
  const chip = (on: boolean) => `min-h-[38px] flex-none rounded-full px-3.5 text-[13px] font-semibold ${on ? "bg-ink text-bg" : "bg-tint"}`;

  const clear = () => {
    setDigits("");
    setReceipt(null);
    setCardCharge(null);
    setManualRate(null);
    setCustom(null);
  };

  const save = () =>
    startTransition(async () => {
      // The phone names the expense, so saving it again (offline retries) never duplicates it.
      const clientId = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const title = custom?.trim() || receipt?.title || undefined;
      const input = {
        amount,
        currency: cur,
        cardCharge: foreign ? charged : null,
        rate: foreign && cardCharge === null ? typedRate : null,
        category,
        payerSeatId: payer.id,
        participantIds: selected,
        title,
      };
      const what = title ?? i.category(category);
      const queue = async () => {
        await queueExpense({
          id: clientId,
          tripId: props.tripId,
          createdAt,
          input,
          photo: receipt?.photo ?? null,
          receiptPath: receipt?.path ?? null,
          label:
            f(copy.pendingLabel, { what, amount: fmt(amount, cur) }) +
            (payer.id === props.mySeatId ? "" : f(copy.pendingPaidBy, { name: potPays ? copy.thePot : payer.name })),
        });
        setStatus({ kind: "queued" });
        clear();
        // With signal but a photo still on the phone: send it all now.
        if (navigator.onLine) void syncPending();
      };
      if (!navigator.onLine || receipt?.photo) return queue();
      let result;
      try {
        result = await withTimeout(
          recordExpenseAction({ tripId: props.tripId, ...input, receiptPath: receipt?.path ?? null, clientId, occurredAt: createdAt }),
        );
      } catch {
        return queue();
      }
      if (result.ok) {
        setStatus({ kind: "saved", warnings: result.warnings, held: result.held, paidBy: payer.id === props.mySeatId ? undefined : potPays ? copy.thePot : payer.name });
        clear();
      } else {
        setStatus({ kind: "error", message: result.message });
      }
    });

  // The amount has the focus from the start, so the phone shows its own keyboard. On the Mac
  // (≥1024px) typing anywhere goes to the amount, Enter saves, Escape closes, and a pasted receipt is
  // read like a picked one.
  const close = () => (props.overlay ? router.back() : router.push(`/t/${props.tripId}`));
  const live = useRef({ save, scan, close, cannotSave });
  useEffect(() => {
    live.current = { save, scan, close, cannotSave };
  });
  const panel = useRef<HTMLElement>(null);
  const amountField = useRef<HTMLInputElement>(null);
  const customField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    amountField.current?.focus({ preventScroll: true });
    const typing = (el: EventTarget | null) =>
      el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
    const onKey = (e: KeyboardEvent) => {
      if (!wide.matches || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = live.current;
      const amount = amountField.current;
      if (e.key === "Escape") {
        e.preventDefault();
        k.close();
      } else if (e.key === "Enter") {
        const own = e.target === amount || e.target === customField.current;
        if (!own && (typing(e.target) || (e.target instanceof Element && panel.current?.contains(e.target) && e.target.closest("button, a")))) return;
        e.preventDefault();
        if (!k.cannotSave) k.save();
      } else if (amount && !typing(e.target) && /^([0-9.,]|Backspace)$/.test(e.key)) {
        // Focus moves before the key lands, so the field itself takes it.
        amount.focus({ preventScroll: true });
        amount.setSelectionRange(amount.value.length, amount.value.length);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const file = e.clipboardData?.files[0];
      if (!wide.matches || !file || !/^image\/|^application\/pdf$/.test(file.type)) return;
      e.preventDefault();
      void live.current.scan(file);
    };
    // The phone's keyboard covers the bottom of the page: end the sheet above it so Guardar stays in reach.
    const view = window.visualViewport;
    const fit = () => {
      if (!view || !panel.current) return;
      const covered = view.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - view.height - view.offsetTop);
      panel.current.style.bottom = `${covered}px`;
    };
    fit();
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  }, []);
  /** "Listo" on the phone's keyboard hides it; on the Mac Enter saves (above). */
  const hideKeyboard = () => {
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  const closeLink = (e: React.MouseEvent) => {
    if (!props.overlay || !window.matchMedia("(min-width: 1024px)").matches) return;
    e.preventDefault();
    router.back();
  };

  return (
    <>
    <Link href={`/t/${props.tripId}`} onClick={closeLink} aria-hidden="true" tabIndex={-1} className="fixed inset-0 z-30 hidden bg-[rgba(14,31,58,.32)] lg:block" />
    <main
      ref={panel}
      tabIndex={-1}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const file = e.dataTransfer.files[0];
        if (!file) return;
        e.preventDefault();
        void scan(file);
      }}
      className="fixed inset-0 z-30 mx-auto flex max-w-[480px] lg:inset-y-0 lg:right-0 lg:left-auto lg:mx-0 lg:w-[560px] lg:max-w-none lg:rounded-l-[32px] lg:outline-none lg:px-10 lg:pt-8 flex-col gap-4 overflow-x-hidden overflow-y-auto bg-bg px-5 pt-4 *:shrink-0">
      <header className="flex min-h-11 items-center justify-between gap-2">
        <Link href={`/t/${props.tripId}`} onClick={closeLink} aria-label={t.common.close} className="flex size-11 flex-none items-center justify-center rounded-full bg-tint">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </Link>
        <h1 className="min-w-0 text-center text-[17px] font-semibold">{copy.title}</h1>
        <label className="relative flex min-h-11 items-center gap-1 rounded-full bg-tint px-3.5 text-sm font-semibold">
          {cur}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
          <select
            aria-label={copy.currency}
            value={cur}
            onChange={(e) => pickCurrency(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {[props.currency, ...CURRENCY_CODES.filter((c) => c !== props.currency)].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </header>

      <div className="flex flex-col items-center gap-1.5 py-1">
        <AmountField ref={amountField} typed={digits} currency={cur} label={copy.amount} onType={type} onDone={hideKeyboard} />
        {foreign && (
          <span className="flex flex-wrap items-center justify-center gap-x-2 text-[13px] text-muted">
            {cardCharge !== null ? (
              <label className="flex flex-wrap items-center justify-center gap-1.5 font-semibold text-ink">
                {copy.cardCharged}
                <input
                  inputMode="decimal"
                  autoFocus
                  value={cardCharge}
                  onChange={(e) => setCardCharge(e.target.value)}
                  placeholder={props.currency}
                  aria-label={f(copy.cardChargedIn, { currency: props.currency })}
                  className="h-8 w-28 rounded-full bg-tint px-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                />
              </label>
            ) : manualRate !== null ? (
              <label className="flex flex-wrap items-center justify-center gap-1.5 font-semibold text-ink">
                1 {cur} =
                <input
                  inputMode="decimal"
                  autoFocus
                  value={manualRate}
                  onChange={(e) => setManualRate(e.target.value)}
                  placeholder={rate ? rateShort(rate) : props.currency}
                  aria-label={f(copy.howMany, { base: props.currency, currency: cur })}
                  className="h-8 w-24 rounded-full bg-tint px-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                />
                {props.currency}
                {approxBase !== null && <span className="font-normal text-muted">≈ {fmt(approxBase, props.currency)}</span>}
              </label>
            ) : (
              <span>
                {approxBase !== null
                  ? `≈ ${fmt(approxBase, props.currency)}`
                  : quote?.currency === cur && !rate
                    ? copy.noRate
                    : copy.findingRate}
              </span>
            )}
            {cardCharge === null && manualRate === null ? (
              <>
                <button type="button" onClick={() => setCardCharge("")} className="min-h-8 font-semibold text-accent-text">
                  {copy.askCard}
                </button>
                <button type="button" onClick={() => setManualRate("")} className="min-h-8 font-semibold text-accent-text">
                  {copy.setRate}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCardCharge(null);
                  setManualRate(null);
                }}
                className="min-h-8 font-semibold text-accent-text"
              >
                {copy.useDayRate}
              </button>
            )}
            {farFromDay && (
              <span role="status" className="w-full text-center font-medium text-accent-text">
                {f(copy.farRate, { rate: rateShort(rate!) })}
              </span>
            )}
          </span>
        )}
        {status?.kind === "saved" && status.held && (
          <span className="max-w-[300px] text-center text-[13px] font-medium text-accent-text">
            {copy.heldNote}
          </span>
        )}
        {status?.kind === "saved" && status.warnings.length > 0 && (
          <span className="text-[13px] font-medium text-accent-text">{status.warnings.join(" · ")}</span>
        )}
        {status?.kind === "error" && <span role="alert" className="text-[13px] font-medium text-accent-text">{status.message}</span>}
        <input
          ref={photoInput}
          type="file"
          accept="image/*,application/pdf"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void scan(file);
          }}
        />
        {receipt ? (
          <span className="flex max-w-full items-center gap-1 rounded-full bg-tint py-1 pr-1 pl-3.5 text-[13px] font-semibold">
            <CameraIcon />
            <span className="truncate">{receipt.title ? f(copy.receiptWith, { title: receipt.title }) : copy.receiptAttached}</span>
            <button type="button" aria-label={copy.removeReceipt} onClick={() => setReceipt(null)} className="flex size-7 flex-none items-center justify-center rounded-full">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </span>
        ) : (
          <button
            type="button"
            disabled={scanning}
            onClick={() => photoInput.current?.click()}
            className="flex min-h-9 items-center gap-1.5 rounded-full bg-tint px-3.5 py-1.5 text-[13px] font-semibold disabled:opacity-60"
          >
            <CameraIcon />
            {scanning ? copy.reading : copy.photo}
          </button>
        )}
        {receipt?.note && !amount && <span className="text-[13px] font-medium text-accent-text">{receipt.note}</span>}
      </div>

      <div role="group" aria-label={copy.category} className="flex flex-wrap gap-2">
        {CATEGORIES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={category === id}
            onClick={() => {
              setCategory(category === id ? "otro" : id);
              setCustom(null);
            }}
            className={`min-h-[42px] rounded-full px-4 text-sm font-semibold ${category === id ? "bg-ink text-bg" : "bg-tint"}`}
          >
            {i.category(id)}
          </button>
        ))}
        <button
          type="button"
          data-custom
          aria-pressed={custom !== null}
          onClick={() => {
            setCategory("otro");
            setCustom(custom === null ? "" : null);
          }}
          className={`min-h-[42px] rounded-full px-4 text-sm font-semibold ${custom !== null ? "bg-ink text-bg" : "border-[1.5px] border-dashed border-dashed text-muted"}`}
        >
          {copy.custom}
        </button>
        {custom !== null && (
          <input
            ref={customField}
            autoFocus
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) hideKeyboard();
            }}
            maxLength={40}
            enterKeyHint="done"
            placeholder={copy.customPlaceholder}
            aria-label={copy.customLabel}
            className="min-h-12 w-full rounded-2xl bg-tint px-4 text-[16px] font-semibold outline-none placeholder:font-normal placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent/50"
          />
        )}
      </div>

      {choosingPayer ? (
        <section aria-label={copy.whoPaid} className="flex flex-col gap-3 rounded-3xl bg-surface p-4 shadow-card">
          <span className="text-[15px] font-semibold">{copy.whoPaid}</span>
          <div role="radiogroup" aria-label={copy.whoPaidLabel} className="-mx-4 flex gap-3 overflow-x-auto px-4 [scrollbar-width:none]">
            {payers.map((p) => {
              const on = p.id === payer.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    setPayerId(p.id);
                    setChoosingPayer(false);
                    setStatus(null);
                  }}
                  className="flex w-[54px] flex-none flex-col items-center gap-1.5"
                >
                  <span className={`flex size-11 items-center justify-center rounded-full text-sm font-semibold ${on ? "bg-ink text-bg" : "bg-tint"}`}>
                    {p.initials}
                  </span>
                  <span className={`max-w-full truncate text-xs ${on ? "font-semibold" : "text-muted"}`}>
                    {p.id === props.mySeatId ? t.common.you : p.id === props.pot?.id ? t.common.pot : p.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
      <button
        type="button"
        aria-label={f(copy.paidChange, { paid: payer.id === props.mySeatId ? copy.paidYou : f(copy.paidBy, { name: payer.name }) })}
        onClick={() => setChoosingPayer(true)}
        className="flex min-h-[50px] items-center gap-2.5 rounded-[26px] bg-tint py-1.5 pr-4 pl-1.5 text-left"
      >
        <span className="flex size-[38px] flex-none items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-bg">{payer.initials}</span>
        <span className="text-[15px] font-semibold">{payer.id === props.mySeatId ? copy.paidYou : f(copy.paidBy, { name: payer.name })}</span>
        {potPays ? (
          <span className={`ml-auto text-[13px] ${potShort ? "font-semibold text-accent-text" : "text-muted"}`}>
            {potShort
              ? f(copy.potOnly, { amount: fmt(Math.max(0, props.pot!.cash), props.currency) })
              : f(copy.potHas, { amount: fmt(props.pot!.cash, props.currency) })}
          </span>
        ) : (
          <span className="ml-auto text-[13px] font-semibold text-muted">{copy.change}</span>
        )}
      </button>
      )}

      <section className="flex flex-col gap-3 rounded-3xl bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-[15px] font-semibold">{splitLabel}</span>
          <span className="tabular text-sm text-muted">{perPerson}</span>
        </div>
        <div role="group" aria-label={copy.whoIsIn} className="grid grid-cols-[repeat(auto-fit,minmax(3.125rem,1fr))] gap-y-3">
          {props.people.map((p) => {
            const on = selected.includes(p.id);
            return (
              <button key={p.id} type="button" aria-pressed={on} aria-label={p.id === props.mySeatId ? (on ? copy.removeYou : copy.addYou) : f(on ? copy.removePerson : copy.addPerson, { name: p.name })} onClick={() => toggle(p.id)} className="flex min-w-0 flex-col items-center gap-1.5">
                <span
                  className={`flex size-11 items-center justify-center rounded-full text-sm font-semibold ${on ? "bg-ink text-bg" : "border-[1.5px] border-dashed border-dashed bg-surface text-muted"}`}
                >
                  {p.initials}
                </span>
                <span className={`max-w-full truncate text-xs ${on ? "font-semibold" : "text-muted"}`}>{p.name}</span>
              </button>
            );
          })}
        </div>
        {(n !== props.people.length || sameAsLast || groups.length > 0) && (
        <div role="group" aria-label={copy.shortcuts} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          <button type="button" aria-pressed={n === props.people.length} onClick={() => pick(everyone)} className={chip(n === props.people.length)}>
            {copy.all}
          </button>
          {sameAsLast && (
            <button type="button" aria-pressed={sameSet(sameAsLast, selected)} onClick={() => pick(sameAsLast)} className={chip(sameSet(sameAsLast, selected))}>
              {copy.sameAsLast}
            </button>
          )}
          {groups.map((g) => {
            const on = g === matchedGroup;
            return (
              <span key={g.id} className={`flex flex-none items-center rounded-full ${on ? "bg-ink text-bg" : "bg-tint"}`}>
                <button type="button" aria-pressed={on} onClick={() => pick(g.seatIds)} className={`${chip(on)} ${on && g.canDelete ? "pr-1.5" : ""}`}>
                  {g.name}
                </button>
                {on && g.canDelete && (
                  <button type="button" aria-label={f(copy.deleteGroup, { name: g.name })} disabled={pending} onClick={() => deleteGroup(g)} className="flex size-[38px] items-center justify-center">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                      <path d="M18 6 6 18" />
                      <path d="m6 6 12 12" />
                    </svg>
                  </button>
                )}
              </span>
            );
          })}
          {n >= 2 && n < props.people.length && !matchedGroup && naming === null && (
            <button type="button" onClick={() => setNaming("")} className="min-h-[38px] flex-none rounded-full border-[1.5px] border-dashed border-dashed px-3.5 text-[13px] font-semibold text-muted">
              {copy.saveGroup}
            </button>
          )}
        </div>
        )}
        {naming !== null && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (naming.trim()) saveGroup(naming);
            }}
            className="flex gap-2"
          >
            <input
              autoFocus
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              maxLength={30}
              placeholder={copy.groupPlaceholder}
              aria-label={copy.groupName}
              className="h-11 min-w-0 flex-1 rounded-full bg-tint px-4 text-[15px] placeholder:text-muted outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
            />
            <button type="submit" disabled={!naming.trim() || pending} className="h-11 rounded-full bg-ink px-4 text-[14px] font-semibold text-bg disabled:opacity-50">
              {t.common.save}
            </button>
            <button type="button" onClick={() => setNaming(null)} className="h-11 px-2 text-[14px] font-semibold text-muted">
              {t.common.cancel}
            </button>
          </form>
        )}
        {groupError && <span role="alert" className="text-[13px] font-medium text-accent-text">{groupError}</span>}
      </section>

      {/* Always in reach: it sticks to the bottom of the sheet, above the keyboard. */}
      <div className="sticky bottom-0 -mx-5 mt-auto flex flex-col gap-2 bg-bg px-5 pt-2 pb-5 lg:-mx-10 lg:px-10">
      {status?.kind === "saved" || status?.kind === "queued" ? (
        <div role="status" className="flex min-h-14 items-center justify-between gap-2.5 rounded-[28px] bg-ink py-1.5 pr-1.5 pl-5.5 text-bg">
          <span className="text-[15px] font-medium">{status.kind === "queued"
              ? copy.queued
              : status.held
                ? copy.waitsAdmin
                : status.paidBy
                  ? f(copy.savedPaidBy, { name: status.paidBy })
                  : copy.saved}</span>
          <Link href={`/t/${props.tripId}/gastos`} className="flex min-h-11 flex-none items-center rounded-full bg-ink-2 px-4.5 text-sm font-semibold">
            {copy.seeExpenses}
          </Link>
        </div>
      ) : (
        <button
          type="button"
          disabled={cannotSave}
          onClick={save}
          className={`min-h-14 rounded-full text-[17px] font-semibold ${cannotSave ? "bg-tint-2 text-muted" : "bg-accent text-white"}`}
        >
          {pending ? t.common.saving : t.common.save}
        </button>
      )}
      <p className="hidden text-center text-[13px] text-muted lg:block">{copy.keyboardHint}</p>
      </div>
    </main>
    </>
  );
}

function CameraIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </svg>
  );
}
