export type DomainErrorCode =
  | "validation"
  | "forbidden"
  | "conflict"
  | "not_found"
  | "already_claimed"
  | "currency_locked"
  | "invalid_state";

/**
 * What exactly went wrong, as a stable key. The domain never words its errors: the presentation
 * layer looks the key up in its dictionaries (src/app/i18n) and fills in `details` (e.g. `{ max }`).
 * "internal" marks a broken invariant (a bug); its `details.reason` is for logs only.
 */
export const DOMAIN_ERROR_KEYS = [
  "admin_only",
  "admin_only_start_settling",
  "admin_only_summary_create",
  "admin_only_summary_revoke",
  "album_exists",
  "album_not_found",
  "album_remove_forbidden",
  "album_url_https",
  "album_url_required",
  "albums_too_many",
  "already_in_trip",
  "amount_positive",
  "amount_too_large",
  "amounts_mismatch",
  "card_charge_positive",
  "category_unknown",
  "changed_meanwhile",
  "claim_approve_forbidden",
  "claim_none",
  "claim_reject_forbidden",
  "creator_name_required",
  "currency_locked",
  "currency_unsupported",
  "date_invalid",
  "dates_reversed",
  "draft_needs_receipt",
  "expense_client_id_invalid",
  "expense_deleted",
  "expense_edited_meanwhile",
  "expense_exists",
  "expense_in_base_currency",
  "expense_not_draft",
  "expense_not_editable",
  "expense_not_found",
  "group_delete_forbidden",
  "group_name_invalid",
  "group_name_taken",
  "group_not_found",
  "group_seat_not_in_trip",
  "group_too_small",
  "groups_too_many",
  "handle_too_long",
  "handle_unknown_kind",
  "handles_too_many",
  "held_approve_admin_only",
  "held_not_pending",
  "held_reject_forbidden",
  "held_stale",
  "hub_inactive",
  "hub_not_in_trip",
  "hub_required",
  "internal",
  "link_invalid",
  "mark_left_forbidden",
  "name_required",
  "name_taken",
  "name_taken_pick",
  "not_a_member",
  "not_found_generic",
  "notice_not_found",
  "notice_not_yours",
  "owner_cannot_leave",
  "participants_repeated",
  "payer_amount_positive",
  "payer_amount_required",
  "payer_change_forbidden",
  "payer_required",
  "payers_repeated",
  "payments_dont_add_up",
  "pot_cannot_owe",
  "pot_exists",
  "pot_holder_inactive",
  "pot_in_use",
  "pot_missing",
  "rate_invalid",
  "rate_unavailable",
  "receipt_bad_type",
  "receipt_missing",
  "receipt_too_big",
  "receipt_wrong_trip",
  "receipts_too_many",
  "reinvite_owner",
  "remove_owner",
  "reopen_owner_only",
  "review_only_while_settling",
  "review_question_required",
  "review_question_too_long",
  "review_unknown_status",
  "role_owner_transfer",
  "roles_owner_only",
  "seat_claim_pending",
  "seat_claimed",
  "seat_holds_pot",
  "seat_in_use",
  "seat_not_in_trip",
  "seat_not_linked",
  "settle_mode_owner_only",
  "settlement_amount_positive",
  "settlement_confirm_receiver_only",
  "settlement_dispute_receiver_only",
  "settlement_not_disputed",
  "settlement_not_found",
  "settlement_not_involved",
  "settlement_not_pending",
  "settlement_offset_note",
  "settlement_resend_payer_only",
  "settlement_reverse_admin_only",
  "settlement_reverse_confirmed_only",
  "settlement_self",
  "settlement_unknown_method",
  "shares_dont_add_up",
  "shares_negative",
  "split_needs_someone",
  "summary_unavailable",
  "text_too_long",
  "transfer_owner_only",
  "transfer_target_invalid",
  "trip_closed",
  "trip_has_blockers",
  "trip_name_required",
  "trip_name_too_long",
  "trip_not_active",
  "trip_not_closed",
  "trip_not_found",
  "trip_not_settling",
  "trip_settle_first",
  "try_again",
  "unlink_owner",
] as const;

export type DomainErrorKey = (typeof DOMAIN_ERROR_KEYS)[number];

/** A business-rule violation with a stable code and key the presentation layer maps to copy. */
export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    readonly key: DomainErrorKey,
    readonly details: Record<string, unknown> = {},
  ) {
    super(typeof details.reason === "string" ? `${key}: ${details.reason}` : key);
    this.name = "DomainError";
  }
}

export const validationError = (key: DomainErrorKey, details?: Record<string, unknown>) =>
  new DomainError("validation", key, details);
export const forbidden = (key: DomainErrorKey, details?: Record<string, unknown>) =>
  new DomainError("forbidden", key, details);
export const conflict = (key: DomainErrorKey, details?: Record<string, unknown>) =>
  new DomainError("conflict", key, details);
export const notFound = (key: DomainErrorKey, details?: Record<string, unknown>) =>
  new DomainError("not_found", key, details);
export const invalidState = (key: DomainErrorKey, details?: Record<string, unknown>) =>
  new DomainError("invalid_state", key, details);
