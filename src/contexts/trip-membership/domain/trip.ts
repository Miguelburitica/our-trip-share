import { conflict, DomainError, forbidden, invalidState, notFound, validationError } from "@/shared-kernel/errors";
import type { PrincipalId, SeatId, TripId } from "@/shared-kernel/ids";
import { isCurrencyCode, type CurrencyCode } from "@/shared-kernel/money/currency";
import { Seat, type PrincipalKind, type Role, type SeatProps } from "./seat";

export type TripStatus = "active" | "settling" | "closed";
export type SettleMode = "simplified" | "hub" | "direct";

export interface Principal {
  readonly id: PrincipalId;
  readonly kind: PrincipalKind;
}

export interface TripProps {
  id: TripId;
  name: string;
  startDate: string | null; // ISO date (yyyy-mm-dd)
  endDate: string | null;
  baseCurrency: CurrencyCode;
  status: TripStatus;
  settleMode: SettleMode;
  hubSeatId: SeatId | null;
  /** The trip's generic join link token (QR); null until an admin creates one. Only lets people ask to join. */
  joinToken: string | null;
  seats: SeatProps[];
  createdAt: Date;
}

export interface CreateTripInput {
  id: TripId;
  name: string;
  baseCurrency: string;
  startDate?: string | null;
  endDate?: string | null;
  creator: Principal & { displayName: string };
  people?: readonly string[];
  newSeatId: () => SeatId;
  now: Date;
}

/** What a close attempt must know from the other contexts. */
export interface ClosePreconditions {
  drafts: number;
  pendingSettlements: number;
  pendingApprovals: number;
}

const normalizeName = (name: string) => name.trim().replace(/\s+/g, " ");
const nameKey = (name: string) => normalizeName(name).toLocaleLowerCase("es");
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A personal link becomes this once it's been used, so the same link can't move the seat again. */
const USED = "used:";

/**
 * Aggregate root of the trip-membership context. Owns its seats and every rule
 * about who is on the trip and who may change it.
 */
export class Trip {
  private seats: Seat[];

  private constructor(private props: Omit<TripProps, "seats">, seats: Seat[]) {
    this.seats = seats;
  }

  static create(input: CreateTripInput): Trip {
    const name = normalizeName(input.name);
    if (!name) throw validationError("trip_name_required");
    if (name.length > 80) throw validationError("trip_name_too_long");
    if (!isCurrencyCode(input.baseCurrency)) {
      throw validationError("currency_unsupported", { currency: input.baseCurrency });
    }
    const startDate = input.startDate ?? null;
    const endDate = input.endDate ?? null;
    for (const d of [startDate, endDate]) {
      if (d !== null && !ISO_DATE.test(d)) throw validationError("date_invalid", { date: d });
    }
    if (startDate && endDate && endDate < startDate) {
      throw validationError("dates_reversed");
    }
    const creatorName = normalizeName(input.creator.displayName);
    if (!creatorName) throw validationError("creator_name_required");

    const ownerId = input.newSeatId();
    const seats: Seat[] = [
      new Seat({
        id: ownerId,
        displayName: creatorName,
        role: "owner",
        status: "active",
        link: { kind: input.creator.kind, principalId: input.creator.id },
        pendingClaim: null,
        defaultExcluded: false,
        inviteTokenHash: null,
        createdBy: null,
      }),
    ];
    const seen = new Set([nameKey(creatorName)]);
    for (const raw of input.people ?? []) {
      const display = normalizeName(raw);
      if (!display || seen.has(nameKey(display))) continue;
      seen.add(nameKey(display));
      seats.push(Trip.placeholder(input.newSeatId(), display, ownerId));
    }

    return new Trip(
      {
        id: input.id,
        name,
        startDate,
        endDate,
        baseCurrency: input.baseCurrency,
        status: "active",
        settleMode: "simplified",
        hubSeatId: null,
        joinToken: null,
        createdAt: input.now,
      },
      seats,
    );
  }

  static fromPrimitives(props: TripProps): Trip {
    const { seats, ...rest } = props;
    return new Trip({ ...rest, joinToken: rest.joinToken ?? null }, seats.map((s) => new Seat({ ...s })));
  }

  private static placeholder(id: SeatId, displayName: string, createdBy: SeatId | null): Seat {
    return new Seat({
      id,
      displayName,
      role: "member",
      status: "active",
      link: { kind: "none" },
      pendingClaim: null,
      defaultExcluded: false,
      inviteTokenHash: null,
      createdBy,
    });
  }

  // ---------- queries ----------

  get id() {
    return this.props.id;
  }
  get name() {
    return this.props.name;
  }
  get status() {
    return this.props.status;
  }
  get baseCurrency() {
    return this.props.baseCurrency;
  }
  get settleMode() {
    return this.props.settleMode;
  }
  get hubSeatId() {
    return this.props.hubSeatId;
  }
  get startDate() {
    return this.props.startDate;
  }
  get joinToken() {
    return this.props.joinToken;
  }
  get endDate() {
    return this.props.endDate;
  }
  /** The people of the trip (la vaca is not one of them; see `pot`). */
  get allSeats(): readonly Seat[] {
    return this.seats.filter((s) => !s.isPot);
  }
  /** La vaca, if the trip has one. */
  get pot(): Seat | null {
    return this.seats.find((s) => s.isPot) ?? null;
  }
  get owner(): Seat {
    const owner = this.seats.find((s) => s.role === "owner");
    if (!owner) throw invalidState("internal", { reason: "Trip without owner" });
    return owner;
  }

  seat(seatId: SeatId): Seat {
    const seat = this.seats.find((s) => s.id === seatId && !s.isPot);
    if (!seat) throw notFound("seat_not_in_trip", { seatId });
    return seat;
  }

  /** The seat a principal is linked to (pending claims don't count). */
  seatOf(principalId: PrincipalId): Seat | undefined {
    return this.seats.find((s) => s.principalId === principalId);
  }

  /** Resolves and authorizes the acting member: linked and not pending. */
  actor(principalId: PrincipalId): Seat {
    const seat = this.seatOf(principalId);
    if (!seat) throw forbidden("not_a_member");
    return seat;
  }

  /** Seats a new expense includes by default. */
  defaultParticipantIds(): SeatId[] {
    return this.allSeats.filter((s) => s.isActive && !s.defaultExcluded).map((s) => s.id);
  }

  // ---------- seats ----------

  addSeat(actorId: SeatId, displayName: string, newSeatId: SeatId): Seat {
    this.requireActiveMember(actorId);
    if (this.props.status === "closed") throw invalidState("trip_closed");
    const name = normalizeName(displayName);
    if (!name) throw validationError("name_required");
    if (this.seats.some((s) => nameKey(s.displayName) === nameKey(name))) {
      throw conflict("name_taken", { name });
    }
    const seat = Trip.placeholder(newSeatId, name, actorId);
    this.seats.push(seat);
    return seat;
  }

  renameSeat(actorId: SeatId, seatId: SeatId, displayName: string) {
    this.requireActiveMember(actorId);
    const name = normalizeName(displayName);
    if (!name) throw validationError("name_required");
    if (this.seats.some((s) => s.id !== seatId && nameKey(s.displayName) === nameKey(name))) {
      throw conflict("name_taken", { name });
    }
    this.seat(seatId)._update({ displayName: name });
  }

  /**
   * Issues (or re-issues) a personal invite; the previous link stops working. On a seat someone
   * already uses, it's the recovery path (new phone): they keep access until the new link is opened.
   */
  issueInvite(actorId: SeatId, seatId: SeatId, tokenHash: string) {
    this.requireAdmin(actorId);
    const seat = this.seat(seatId);
    if (seat.role === "owner") throw forbidden("reinvite_owner");
    seat._update({ inviteTokenHash: tokenHash, pendingClaim: seat.isLinked ? seat.pendingClaim : null });
  }

  /** The seat a personal link points to, and whether that link was already used. */
  private inviteTarget(tokenHash: string): { seat: Seat; used: boolean } {
    const seat = this.seats.find((s) => s.inviteTokenHash === tokenHash || s.inviteTokenHash === USED + tokenHash);
    if (!seat) throw forbidden("link_invalid");
    return { seat, used: seat.inviteTokenHash !== tokenHash };
  }

  seatForInvite(tokenHash: string): Seat {
    return this.inviteTarget(tokenHash).seat;
  }

  /** What opening a personal link would do for this viewer. */
  inviteState(tokenHash: string, viewer: PrincipalId | null): "open" | "recover" | "mine" | "taken" | "member" {
    const { seat, used } = this.inviteTarget(tokenHash);
    if (viewer !== null && seat.principalId === viewer) return "mine";
    if (viewer !== null && this.seats.some((s) => s.id !== seat.id && s.principalId === viewer)) return "member";
    if (used) return "taken";
    return seat.isLinked ? "recover" : "open";
  }

  /**
   * Personal link: links the opener immediately. A fresh link on a seat that is already in use moves
   * it to the opener (the admin re-sent it for a new phone). Each link works once.
   */
  claimWithInvite(tokenHash: string, principal: Principal): Seat {
    const { seat, used } = this.inviteTarget(tokenHash);
    if (seat.principalId === principal.id) return seat;
    if (used) throw new DomainError("already_claimed", "seat_claimed");
    this.ensurePrincipalFree(principal.id, seat.id);
    seat._update({ link: { kind: principal.kind, principalId: principal.id }, pendingClaim: null, inviteTokenHash: USED + tokenHash });
    return seat;
  }

  // ---------- generic join link (QR) ----------

  /** Creates or rotates the trip's generic link; the previous QR stops working. */
  issueJoinLink(actorId: SeatId, token: string) {
    this.requireAdmin(actorId);
    if (this.props.status === "closed") throw invalidState("trip_closed");
    this.props.joinToken = token;
  }

  /** Throws unless this is the trip's current generic link (and the trip is open). */
  assertJoinLink(token: string) {
    if (!this.props.joinToken || this.props.joinToken !== token) throw forbidden("link_invalid");
    if (this.props.status === "closed") throw invalidState("trip_closed");
  }

  /** The visitor's own pending request, if any. */
  pendingSeatOf(principalId: PrincipalId): Seat | undefined {
    return this.seats.find((s) => s.pendingClaim?.principalId === principalId);
  }

  /** Generic link, "Soy Leo": asks to be linked to an unclaimed seat. Picking again replaces the request. */
  requestClaimWithJoinLink(token: string, seatId: SeatId, principal: Principal, now: Date) {
    this.assertJoinLink(token);
    this.pendingSeatOf(principal.id)?._update({ pendingClaim: null });
    this.requestClaim(seatId, principal, now);
  }

  /** Generic link, "No estoy en la lista". */
  requestNewSeatWithJoinLink(token: string, displayName: string, principal: Principal, newSeatId: SeatId, now: Date): Seat {
    this.assertJoinLink(token);
    const name = normalizeName(displayName);
    if (this.seats.some((s) => nameKey(s.displayName) === nameKey(name))) {
      throw validationError("name_taken_pick");
    }
    this.pendingSeatOf(principal.id)?._update({ pendingClaim: null });
    return this.requestNewSeat(displayName, principal, newSeatId, now);
  }

  /**
   * A guest saved their access (linked an email): same principal, now an account.
   * Returns false when nothing changed, so callers can skip the write.
   */
  upgradeGuest(principalId: PrincipalId): boolean {
    const seat = this.seatOf(principalId);
    if (!seat || seat.link.kind !== "guest") return false;
    seat._update({ link: { kind: "user", principalId } });
    return true;
  }

  /** Generic link: creates a pending claim that sees nothing until approved. */
  requestClaim(seatId: SeatId, principal: Principal, now: Date) {
    const seat = this.seat(seatId);
    if (seat.isLinked) throw new DomainError("already_claimed", "seat_claimed");
    if (seat.pendingClaim && seat.pendingClaim.principalId !== principal.id) {
      throw new DomainError("already_claimed", "seat_claim_pending");
    }
    this.ensurePrincipalFree(principal.id, seat.id);
    seat._update({ pendingClaim: { principalId: principal.id, principalKind: principal.kind, requestedAt: now } });
  }

  /** "No estoy en la lista": a new seat with a pending claim. */
  requestNewSeat(displayName: string, principal: Principal, newSeatId: SeatId, now: Date): Seat {
    const name = normalizeName(displayName);
    if (!name) throw validationError("name_required");
    this.ensurePrincipalFree(principal.id, null);
    const seat = Trip.placeholder(newSeatId, name, null);
    seat._update({ pendingClaim: { principalId: principal.id, principalKind: principal.kind, requestedAt: now } });
    this.seats.push(seat);
    return seat;
  }

  approveClaim(actorId: SeatId, seatId: SeatId) {
    const actor = this.requireActiveMember(actorId);
    const seat = this.seat(seatId);
    if (!actor.isAdmin && seat.createdBy !== actor.id) {
      throw forbidden("claim_approve_forbidden");
    }
    const claim = seat.pendingClaim;
    if (!claim) throw invalidState("claim_none");
    if (seat.isLinked) throw new DomainError("already_claimed", "seat_claimed");
    this.ensurePrincipalFree(claim.principalId, seat.id);
    seat._update({ link: { kind: claim.principalKind, principalId: claim.principalId }, pendingClaim: null });
  }

  rejectClaim(actorId: SeatId, seatId: SeatId) {
    const actor = this.requireActiveMember(actorId);
    const seat = this.seat(seatId);
    if (!actor.isAdmin && seat.createdBy !== actor.id) throw forbidden("claim_reject_forbidden");
    if (!seat.pendingClaim) throw invalidState("claim_none");
    seat._update({ pendingClaim: null });
    // A seat the visitor created with "No estoy en la lista" goes away with the request.
    if (seat.createdBy === null && seat.role !== "owner" && !seat.isLinked) this.seats = this.seats.filter((x) => x !== seat);
  }

  /** Undo a claim: records stay on the seat, the principal loses access. */
  unlinkSeat(actorId: SeatId, seatId: SeatId) {
    this.requireAdmin(actorId);
    const seat = this.seat(seatId);
    if (seat.role === "owner") throw forbidden("unlink_owner");
    seat._update({ link: { kind: "none" }, pendingClaim: null });
  }

  setRole(actorId: SeatId, seatId: SeatId, role: Exclude<Role, "owner">) {
    const actor = this.requireActiveMember(actorId);
    if (actor.role !== "owner") throw forbidden("roles_owner_only");
    const seat = this.seat(seatId);
    if (seat.role === "owner") throw forbidden("role_owner_transfer");
    seat._update({ role });
  }

  transferOwnership(actorId: SeatId, toSeatId: SeatId) {
    const actor = this.requireActiveMember(actorId);
    if (actor.role !== "owner") throw forbidden("transfer_owner_only");
    const target = this.seat(toSeatId);
    if (!target.isActive || !target.isLinked) {
      throw validationError("transfer_target_invalid");
    }
    actor._update({ role: "admin" });
    target._update({ role: "owner" });
  }

  markLeft(actorId: SeatId, seatId: SeatId) {
    const actor = this.requireActiveMember(actorId);
    const seat = this.seat(seatId);
    if (actor.id !== seat.id && !actor.isAdmin) throw forbidden("mark_left_forbidden");
    if (seat.role === "owner") throw forbidden("owner_cannot_leave");
    seat._update({ status: "left" });
  }

  /** Removal only for seats that no expense or settlement references (checked by the caller). */
  removeSeat(actorId: SeatId, seatId: SeatId, isUsed: boolean) {
    this.requireAdmin(actorId);
    const seat = this.seat(seatId);
    if (seat.role === "owner") throw forbidden("remove_owner");
    if (isUsed) throw invalidState("seat_in_use");
    if (this.pot?.holderSeatId === seatId) throw invalidState("seat_holds_pot");
    this.seats = this.seats.filter((s) => s.id !== seatId);
    if (this.props.hubSeatId === seatId) this.props.hubSeatId = null;
  }

  setDefaultExcluded(actorId: SeatId, seatId: SeatId, excluded: boolean) {
    this.requireActiveMember(actorId);
    this.seat(seatId)._update({ defaultExcluded: excluded });
  }

  // ---------- la vaca ----------

  /** "¿Van a hacer vaca?": adds the group kitty, kept by `holderSeatId`. One per trip. */
  createPot(actorId: SeatId, holderSeatId: SeatId, newSeatId: SeatId): Seat {
    this.requireAdmin(actorId);
    if (this.props.status === "closed") throw invalidState("trip_closed");
    if (this.pot) throw conflict("pot_exists");
    this.requireHolder(holderSeatId);
    const pot = new Seat({
      id: newSeatId,
      displayName: "La vaca",
      role: "member",
      status: "active",
      link: { kind: "none" },
      pendingClaim: null,
      defaultExcluded: true,
      inviteTokenHash: null,
      createdBy: actorId,
      holderSeatId,
    });
    this.seats.push(pot);
    return pot;
  }

  /** Someone else keeps the money now. */
  changePotHolder(actorId: SeatId, holderSeatId: SeatId) {
    this.requireAdmin(actorId);
    const pot = this.pot;
    if (!pot) throw notFound("pot_missing");
    this.requireHolder(holderSeatId);
    pot._update({ holderSeatId });
  }

  /** Only while nobody has put money in or paid with it. */
  removePot(actorId: SeatId, isUsed: boolean) {
    this.requireAdmin(actorId);
    const pot = this.pot;
    if (!pot) throw notFound("pot_missing");
    if (isUsed) throw invalidState("pot_in_use");
    this.seats = this.seats.filter((s) => s !== pot);
  }

  private requireHolder(seatId: SeatId) {
    const holder = this.seat(seatId);
    if (!holder.isActive) throw validationError("pot_holder_inactive");
  }

  // ---------- trip settings & lifecycle ----------

  startSettling(actorId: SeatId) {
    this.requireAdmin(actorId);
    if (this.props.status !== "active") throw invalidState("trip_not_active");
    this.props.status = "settling";
  }

  close(actorId: SeatId, pending: ClosePreconditions) {
    this.requireAdmin(actorId);
    if (this.props.status !== "settling") throw invalidState("trip_settle_first");
    const blocking = Object.entries(pending).filter(([, count]) => count > 0);
    if (blocking.length > 0) {
      throw invalidState("trip_has_blockers", Object.fromEntries(blocking));
    }
    this.props.status = "closed";
  }

  reopen(actorId: SeatId) {
    const actor = this.requireActiveMember(actorId);
    if (actor.role !== "owner") throw forbidden("reopen_owner_only");
    if (this.props.status !== "closed") throw invalidState("trip_not_closed");
    this.props.status = "settling";
  }

  rename(actorId: SeatId, name: string) {
    this.requireAdmin(actorId);
    const n = normalizeName(name);
    if (!n) throw validationError("trip_name_required");
    this.props.name = n;
  }

  changeBaseCurrency(actorId: SeatId, code: string, hasSettlements: boolean) {
    this.requireAdmin(actorId);
    if (!isCurrencyCode(code)) throw validationError("currency_unsupported", { currency: code });
    if (hasSettlements) {
      throw new DomainError("currency_locked", "currency_locked");
    }
    this.props.baseCurrency = code;
  }

  changeSettleMode(actorId: SeatId, mode: SettleMode, hubSeatId: SeatId | null, hasSettlements: boolean) {
    const actor = this.requireAdmin(actorId);
    if (hasSettlements && actor.role !== "owner") {
      throw forbidden("settle_mode_owner_only");
    }
    if (mode === "hub") {
      if (!hubSeatId) throw validationError("hub_required");
      const hub = this.seat(hubSeatId);
      if (!hub.isActive) throw validationError("hub_inactive");
    }
    this.props.settleMode = mode;
    this.props.hubSeatId = mode === "hub" ? hubSeatId : null;
  }

  // ---------- helpers ----------

  private requireActiveMember(seatId: SeatId): Seat {
    const seat = this.seat(seatId);
    if (!seat.isLinked) throw forbidden("seat_not_linked");
    return seat;
  }

  private requireAdmin(seatId: SeatId): Seat {
    const seat = this.requireActiveMember(seatId);
    if (!seat.isAdmin) throw forbidden("admin_only");
    return seat;
  }

  private ensurePrincipalFree(principalId: PrincipalId, exceptSeat: SeatId | null) {
    const other = this.seats.find(
      (s) =>
        s.id !== exceptSeat &&
        (s.principalId === principalId || s.pendingClaim?.principalId === principalId),
    );
    if (other) throw conflict("already_in_trip", { seatId: other.id });
  }

  toPrimitives(): TripProps {
    return { ...this.props, seats: this.seats.map((s) => s.toPrimitives()) };
  }
}
