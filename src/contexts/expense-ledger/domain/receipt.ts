import { validationError } from "@/shared-kernel/errors";
import type { TripId } from "@/shared-kernel/ids";
import { CURRENCIES, isCurrencyCode, type CurrencyCode } from "@/shared-kernel/money/currency";
import { CATEGORIES, type Category } from "./expense";

/** Photos, and PDFs (hotel, airline and electronic invoices usually arrive as PDF). */
export const RECEIPT_MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type ReceiptMediaType = (typeof RECEIPT_MEDIA_TYPES)[number];
export const MAX_RECEIPT_BYTES = 4 * 1024 * 1024;

export interface ReceiptImage {
  readonly bytes: Uint8Array;
  readonly mediaType: ReceiptMediaType;
}

/** What a reader (OCR / vision model) found on the photo. Every field is a guess and may be null. */
export interface ReceiptReading {
  readonly isReceipt: boolean;
  /** Plain decimal with "." as separator, e.g. "184000" or "42.50". */
  readonly total: string | null;
  readonly currency: string | null;
  readonly merchant: string | null;
  /** YYYY-MM-DD */
  readonly date: string | null;
  readonly category: string | null;
}

/** What quick add pre-fills from a reading. The person always reviews before saving. */
export interface ReceiptPrefill {
  amount: number | null;
  currency: CurrencyCode | null;
  title: string | null;
  category: Category | null;
  /** Set when something was read but can't be used as is; the screen words it. */
  note: ReceiptNote | null;
}

/** Why the prefill is incomplete: unreadable photo, not a receipt, a currency we don't handle, no total. */
export type ReceiptNote =
  | { code: "unreadable" }
  | { code: "not_receipt" }
  | { code: "unsupported_currency"; currency: string; baseCurrency: string }
  | { code: "no_total" };

export const isPdf = (image: ReceiptImage) => image.mediaType === "application/pdf";

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

export function assertReceiptImage(image: ReceiptImage): void {
  if (!(RECEIPT_MEDIA_TYPES as readonly string[]).includes(image.mediaType)) throw validationError("receipt_bad_type");
  if (image.bytes.byteLength === 0 || image.bytes.byteLength > MAX_RECEIPT_BYTES) throw validationError("receipt_too_big");
  // The browser's type is only a claim: a "PDF" must really be one (it is served back as application/pdf).
  if (isPdf(image) && !PDF_SIGNATURE.every((b, i) => image.bytes[i] === b)) throw validationError("receipt_bad_type");
}

/** Receipts are stored under their trip, so a path is only ever attached to that trip's expenses. */
export const receiptPrefix = (tripId: TripId) => `${tripId}/`;

export function assertReceiptPaths(paths: readonly string[], tripId: TripId): void {
  if (paths.length > 5) throw validationError("receipts_too_many");
  const prefix = receiptPrefix(tripId);
  if (paths.some((p) => !p.startsWith(prefix) || p.includes(".."))) throw validationError("receipt_wrong_trip");
}

/** "184000" / "42.50" → stored units for the currency; null if it isn't a clean positive amount. */
export function decimalToUnits(total: string, code: CurrencyCode): number | null {
  const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(total.trim());
  if (!m) return null;
  const exponent = CURRENCIES[code].exponent;
  const fraction = (m[2] ?? "").padEnd(exponent + 1, "0");
  let units = Number(m[1]) * 10 ** exponent + Number(fraction.slice(0, exponent) || "0");
  if (Number(fraction[exponent]) >= 5) units += 1; // the digit past the currency's precision
  return units > 0 && Number.isSafeInteger(units) ? units : null;
}

/** Turns a reading into quick-add fields for a trip whose expenses are in `baseCurrency`. */
export function prefillFromReading(reading: ReceiptReading | null, baseCurrency: CurrencyCode): ReceiptPrefill {
  const empty: ReceiptPrefill = { amount: null, currency: null, title: null, category: null, note: null };
  if (!reading) return { ...empty, note: { code: "unreadable" } };
  if (!reading.isReceipt) return { ...empty, note: { code: "not_receipt" } };
  const code = reading.currency?.toUpperCase() ?? baseCurrency;
  const currency = isCurrencyCode(code) ? code : null;
  const title = reading.merchant?.trim().slice(0, 80) || null;
  const category = (CATEGORIES as readonly string[]).includes(reading.category ?? "") ? (reading.category as Category) : null;
  if (!currency) {
    return { ...empty, title, category, note: { code: "unsupported_currency", currency: code, baseCurrency } };
  }
  const amount = reading.total ? decimalToUnits(reading.total, currency) : null;
  return { amount, currency, title, category, note: amount === null ? { code: "no_total" } : null };
}
