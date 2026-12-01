import { isCurrencyCode } from "@/shared-kernel/money/currency";
import { formatMoney } from "@/shared-kernel/money/money";
import { intlLocale, type Locale } from "@/shared-kernel/locale";
import type { PrincipalId, SeatId, TripId } from "@/shared-kernel/ids";

/**
 * Quiet by default (PRODUCT_SPEC §6.9): only what needs someone *now* is pushed right away; the
 * rest waits for the evening digest. This module decides who hears what, in which words, in
 * Spanish or English: each phone gets its message in the language it was set to.
 */

/** Who is in a trip, as notifications sees it. Only linked seats (with a person behind) can hear. */
export interface TripDirectory {
  readonly tripId: TripId;
  readonly tripName: string;
  readonly baseCurrency: string;
  readonly seats: ReadonlyArray<{
    readonly seatId: SeatId;
    readonly name: string;
    readonly principalId: PrincipalId | null;
    readonly isAdmin: boolean;
  }>;
}

export interface PushMessage {
  readonly title: string;
  readonly body: string;
  /** Opened on tap (same origin). */
  readonly url: string;
  /** Same tag replaces the previous one on the phone instead of stacking. */
  readonly tag: string;
}

/** One person to tell, and the message in whichever language their phone uses. */
export interface Delivery {
  readonly to: PrincipalId;
  readonly message: (locale: Locale) => PushMessage;
}

/** How an expense is named in a notice: its title, else its category in the reader's language. */
export interface ExpenseLabel {
  readonly title: string | null;
  /** Null: "un gasto" / "an expense". */
  readonly category: string | null;
}

const CATEGORY_LABELS: Record<Locale, Record<string, string>> = {
  es: { comida: "Comida", transporte: "Transporte", super: "Súper", tragos: "Tragos", alojamiento: "Alojamiento", planes: "Planes", otro: "Otro" },
  en: { comida: "Food", transporte: "Transport", super: "Groceries", tragos: "Drinks", alojamiento: "Lodging", planes: "Activities", otro: "Other" },
};

const label = (what: ExpenseLabel, locale: Locale) =>
  what.title ?? (what.category ? CATEGORY_LABELS[locale][what.category] : null) ?? (locale === "en" ? "an expense" : "un gasto");

/** Every sentence a notice can say, per language. */
const COPY = {
  es: {
    someone: "Alguien",
    paidAdded: (by: string, amount: string, what: string) => `${by} anotó que pagaste ${amount} · ${what}`,
    paidRemoved: (by: string, amount: string, what: string) => `${by} quitó tu pago de ${amount} · ${what}`,
    paidChanged: (by: string, amount: string, what: string) => `${by} cambió lo que pagaste: ${amount} · ${what}`,
    shareGone: (what: string, before: string, by: string) => `${what}: ya no te toca (antes ${before}), por ${by}`,
    shareChanged: (what: string, before: string, after: string, by: string) => `${what}: tu parte ${before} → ${after}, editado por ${by}`,
    confirmPot: (from: string, amount: string) => `${from} dice que puso ${amount} en la vaca. Confírmalo.`,
    confirmPaid: (from: string, amount: string) => `${from} dice que te pagó ${amount}. Confírmalo.`,
    joinRequested: (name: string) => `${name} quiere entrar al viaje`,
    settling: (by: string) => `${by} empezó a liquidar. Revisa tu parte y mira a quién pagarle.`,
    question: (from: string, note: string) => `${from} pregunta: “${note}”`,
    toApprove: (by: string, what: string) => `${by} cambió ${what}: falta tu aprobación`,
    album: (by: string, album: string) => `${by} agregó un álbum (${album}). Sube ahí tus fotos del viaje.`,
    digestTitle: (trip: string) => `Hoy en ${trip}`,
    expenses: (n: number) => (n === 1 ? "1 gasto" : `${n} gastos`),
    owe: (amount: string) => `debes ${amount}`,
    owed: (amount: string) => `te deben ${amount}`,
    even: "estás a paz y salvo",
  },
  en: {
    someone: "Someone",
    paidAdded: (by: string, amount: string, what: string) => `${by} noted that you paid ${amount} · ${what}`,
    paidRemoved: (by: string, amount: string, what: string) => `${by} removed your ${amount} payment · ${what}`,
    paidChanged: (by: string, amount: string, what: string) => `${by} changed what you paid: ${amount} · ${what}`,
    shareGone: (what: string, before: string, by: string) => `${what}: you're no longer in it (was ${before}), by ${by}`,
    shareChanged: (what: string, before: string, after: string, by: string) => `${what}: your share ${before} → ${after}, edited by ${by}`,
    confirmPot: (from: string, amount: string) => `${from} says they put ${amount} in the kitty. Please confirm.`,
    confirmPaid: (from: string, amount: string) => `${from} says they paid you ${amount}. Please confirm.`,
    joinRequested: (name: string) => `${name} wants to join the trip`,
    settling: (by: string) => `${by} started settling up. Check your share and see who to pay.`,
    question: (from: string, note: string) => `${from} asks: “${note}”`,
    toApprove: (by: string, what: string) => `${by} changed ${what}: it needs your approval`,
    album: (by: string, album: string) => `${by} added an album (${album}). Upload your trip photos there.`,
    digestTitle: (trip: string) => `Today in ${trip}`,
    expenses: (n: number) => (n === 1 ? "1 expense" : `${n} expenses`),
    owe: (amount: string) => `you owe ${amount}`,
    owed: (amount: string) => `you're owed ${amount}`,
    even: "you're all square",
  },
} satisfies Record<Locale, unknown>;

const money = (units: number, currency: string, locale: Locale) =>
  isCurrencyCode(currency) ? formatMoney(units, currency, intlLocale(locale)) : String(units);
const nameOf = (dir: TripDirectory, seat: SeatId, locale: Locale) => dir.seats.find((s) => s.seatId === seat)?.name ?? COPY[locale].someone;
const linked = (dir: TripDirectory) => dir.seats.filter((s): s is typeof s & { principalId: PrincipalId } => s.principalId !== null);
const base = (dir: TripDirectory) => `/t/${dir.tripId}`;

/** A share (or payment) moved by this much, relative to what it was, counts as "changed" (§6.9: >10%). */
export const SHARE_CHANGE_THRESHOLD = 0.1;

export interface MoneyChange {
  readonly by: SeatId;
  readonly kind: "created" | "edited" | "deleted";
  readonly what: ExpenseLabel;
  readonly expenseId: string;
  /** Per seat, in base units: what they owed and paid before and after. */
  readonly seats: ReadonlyArray<{ seatId: SeatId; shareBefore: number; shareAfter: number; paidBefore: number; paidAfter: number }>;
}

/**
 * Edits and deletions that move someone's share by more than 10%, and any payment recorded or
 * removed in someone else's name. New expenses on their own go to the digest.
 */
export function moneyChangeDeliveries(dir: TripDirectory, change: MoneyChange): Delivery[] {
  const url = change.kind === "deleted" ? `${base(dir)}/gastos` : `${base(dir)}/gastos/${change.expenseId}`;
  const tag = `expense-${change.expenseId}`;
  return linked(dir).flatMap((seat): Delivery[] => {
    if (seat.seatId === change.by) return [];
    const s = change.seats.find((x) => x.seatId === seat.seatId);
    if (!s) return [];
    const say = (body: (l: Locale, by: string, what: string, m: (units: number) => string) => string): Delivery[] => [
      {
        to: seat.principalId,
        message: (l) => ({
          title: dir.tripName,
          body: body(l, nameOf(dir, change.by, l), label(change.what, l), (units) => money(units, dir.baseCurrency, l)),
          url,
          tag,
        }),
      },
    ];
    if (s.paidBefore !== s.paidAfter) {
      return say((l, by, what, m) =>
        s.paidBefore === 0
          ? COPY[l].paidAdded(by, m(s.paidAfter), what)
          : s.paidAfter === 0
            ? COPY[l].paidRemoved(by, m(s.paidBefore), what)
            : COPY[l].paidChanged(by, m(s.paidAfter), what),
      );
    }
    if (change.kind === "created" || s.shareBefore === 0) return [];
    if (Math.abs(s.shareAfter - s.shareBefore) / s.shareBefore <= SHARE_CHANGE_THRESHOLD) return [];
    return say((l, by, what, m) =>
      change.kind === "deleted" || s.shareAfter === 0
        ? COPY[l].shareGone(what, m(s.shareBefore), by)
        : COPY[l].shareChanged(what, m(s.shareBefore), m(s.shareAfter), by),
    );
  });
}

/** "Ya pagué": the receiver has a payment to confirm. */
export function settlementToConfirm(dir: TripDirectory, from: SeatId, to: SeatId, amount: number, potHolder?: SeatId): Delivery[] {
  const target = dir.seats.find((s) => s.seatId === (potHolder ?? to));
  if (!target?.principalId) return [];
  return [
    {
      to: target.principalId,
      message: (l) => ({
        title: dir.tripName,
        body: (potHolder ? COPY[l].confirmPot : COPY[l].confirmPaid)(nameOf(dir, from, l), money(amount, dir.baseCurrency, l)),
        url: `${base(dir)}/cuentas`,
        tag: `settle-${from}-${to}`,
      }),
    },
  ];
}

/** Someone asked to join through the group link: admins approve. */
export function joinRequested(dir: TripDirectory, name: string | null): Delivery[] {
  return linked(dir)
    .filter((s) => s.isAdmin)
    .map((s) => ({ to: s.principalId, message: (l: Locale) => ({ title: dir.tripName, body: COPY[l].joinRequested(name ?? COPY[l].someone), url: `${base(dir)}/viaje`, tag: "join" }) }));
}

/** The trip moves to Liquidando: everyone but whoever started it. */
export function settlingStarted(dir: TripDirectory, by: SeatId): Delivery[] {
  return linked(dir)
    .filter((s) => s.seatId !== by)
    .map((s) => ({
      to: s.principalId,
      message: (l: Locale) => ({ title: dir.tripName, body: COPY[l].settling(nameOf(dir, by, l)), url: base(dir), tag: "settling" }),
    }));
}

/** "Revisa tu parte" with a question: the organizers answer. */
export function shareQuestion(dir: TripDirectory, from: SeatId, note: string): Delivery[] {
  return linked(dir)
    .filter((s) => s.isAdmin && s.seatId !== from)
    .map((s) => ({
      to: s.principalId,
      message: (l: Locale) => ({ title: dir.tripName, body: COPY[l].question(nameOf(dir, from, l), note.slice(0, 90)), url: `${base(dir)}/cuentas`, tag: `question-${from}` }),
    }));
}

/** R14 while Liquidando: a change waits for an admin. */
export function changeToApprove(dir: TripDirectory, by: SeatId, what: ExpenseLabel): Delivery[] {
  return linked(dir)
    .filter((s) => s.isAdmin && s.seatId !== by)
    .map((s) => ({
      to: s.principalId,
      message: (l: Locale) => ({ title: dir.tripName, body: COPY[l].toApprove(nameOf(dir, by, l), label(what, l)), url: `${base(dir)}/cuentas`, tag: "held" }),
    }));
}

/** A shared album was added: everyone else learns where to put their photos. */
export function albumAdded(dir: TripDirectory, by: SeatId, albumName: (locale: Locale) => string): Delivery[] {
  return linked(dir)
    .filter((s) => s.seatId !== by)
    .map((s) => ({
      to: s.principalId,
      message: (l: Locale) => ({ title: dir.tripName, body: COPY[l].album(nameOf(dir, by, l), albumName(l)), url: `${base(dir)}/fotos`, tag: "album" }),
    }));
}

/** The evening digest for one person in one trip: "Hoy en Cartagena: 7 gastos · vas en −$230.000". */
export function digestMessage(dir: TripDirectory, expensesToday: number, balance: number, locale: Locale = "es"): PushMessage {
  const c = COPY[locale];
  const where =
    balance < 0 ? c.owe(money(-balance, dir.baseCurrency, locale)) : balance > 0 ? c.owed(money(balance, dir.baseCurrency, locale)) : c.even;
  return { title: c.digestTitle(dir.tripName), body: `${c.expenses(expensesToday)} · ${where}`, url: base(dir), tag: "digest" };
}
