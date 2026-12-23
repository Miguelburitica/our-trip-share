import Link from "next/link";
import { cacheLife } from "next/cache";
import { ui } from "@/app/ui/styles";
import { PushToggle } from "@/app/notifications/push-toggle";
import { DeviceLinkCard } from "@/app/device/device-link-card";
import { SignOutButton } from "@/app/offline/sign-out-button";
import QRCode from "qrcode";
import { requestOrigin } from "@/app/ui/origin";
import { backend } from "@/composition/server";
import { getI18n } from "@/app/i18n/server";
import { LanguageSelect } from "@/app/i18n/language-select";
import { loadTrip } from "../data";
import { SCREEN_LIFE } from "../screen-life";
import { AddPerson } from "./add-person";
import { ClaimRequests } from "./claim-requests";
import { HandlesForm } from "./handles-form";
import { InviteButton } from "./invite-button";
import { JoinLinkCard } from "./join-link-card";
import { OpenOnHash } from "./open-on-hash";
import { PotCard } from "./pot-card";

export default async function Viaje({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<{ nuevo?: string }>;
}) {
  const [{ tripId }, { nuevo }] = await Promise.all([params, searchParams]);
  return <ViajeScreen tripId={tripId} nuevo={nuevo} />;
}

async function ViajeScreen({ tripId: raw, nuevo }: { tripId: string; nuevo?: string }) {
  "use cache: private";
  cacheLife(SCREEN_LIFE);
  const [{ c, principal, trip, isGuest }, i] = await Promise.all([loadTrip(raw), getI18n()]);
  const { t, f, plural } = i;
  const copy = t.settings;
  const myHandles = await c.settlement.getMyHandles(principal, trip.id);
  const handles = myHandles.ok ? myHandles.value : [];
  // "Cómo te pagan" asks for attention only until there is one; after that it lives in "Más…".
  const hasHandles = handles.some((h) => h.value.trim() !== "");
  const albums = await c.photos.listAlbums(principal, trip.id);
  const albumCount = albums.ok ? albums.value.length : 0;
  const me = trip.seats.find((s) => s.id === trip.mySeatId);
  const canInvite = me?.role === "owner" || me?.role === "admin";
  const waiting = trip.seats.filter((s) => !s.linked && !s.pendingClaim).length;
  const real = backend() === "supabase";
  const requests = trip.seats
    .filter((s) => s.pendingClaim && (canInvite || s.createdBy === trip.mySeatId))
    .map((s) => ({ seatId: s.id as string, name: s.displayName, isNew: s.createdBy === null, since: i.when(s.pendingSince!) }));
  const joinUrl = real && trip.joinToken ? `${await requestOrigin()}/u/${trip.id}/${trip.joinToken}` : null;
  const qrSvg = joinUrl
    ? await QRCode.toString(joinUrl, { type: "svg", margin: 1, color: { dark: "#0E1F3A", light: "#00000000" } })
    : null;

  return (
    <main className={`flex flex-col gap-7 px-5 pt-14 pb-36 ${ui.desk}`}>
      <header className="flex flex-col gap-1 px-1">
        <h1 className="text-3xl font-bold tracking-tight">{trip.name}</h1>
        <p className="text-[15px] text-muted">
          {trip.startDate && trip.endDate ? `${trip.startDate} → ${trip.endDate} · ` : ""}
          {trip.baseCurrency}
        </p>
      </header>

      <div className={ui.cols}>
      <div className={ui.col}>
      {nuevo && canInvite && waiting > 0 && (
        <section className="flex flex-col gap-1 rounded-[28px] bg-tint px-5 py-5 max-lg:order-1">
          <p className="text-[17px] font-semibold">{copy.ready}</p>
          <p className="text-[15px] text-ink-2">
            {copy.readyBody}
          </p>
        </section>
      )}

      {real && isGuest && (
        <Link href={`/entrar?next=/t/${trip.id}/viaje`} className="flex items-center gap-3 rounded-[22px] bg-surface p-4.5 shadow-card max-lg:order-2">
          <span className="flex flex-1 flex-col">
            <span className="text-[15px] font-semibold">{copy.saveAccess}</span>
            <span className="text-[13px] text-muted">{copy.saveAccessBody}</span>
          </span>
          <span aria-hidden className="text-[20px] text-muted">›</span>
        </Link>
      )}

      {real && requests.length > 0 && (
        <div className="flex flex-col empty:hidden max-lg:order-3">
          <ClaimRequests tripId={trip.id} requests={requests} />
        </div>
      )}

      <section aria-label={copy.people} className="flex flex-col gap-2.5 max-lg:order-5">
        <h2 className="px-1 text-[15px] font-semibold">{f(copy.peopleCount, { n: trip.seats.filter((s) => !s.awaitingApproval).length })}</h2>
        <ul className="rounded-3xl bg-surface px-4.5 py-1 shadow-card">
          {trip.seats.filter((s) => !s.awaitingApproval).map((s) => (
            <li key={s.id} className="flex min-h-[58px] items-center gap-3">
              <span
                className={`flex size-9 flex-none items-center justify-center rounded-full text-[13px] font-semibold ${
                  s.id === trip.mySeatId ? "bg-ink text-bg" : s.linked ? "bg-tint-2" : "border-[1.5px] border-dashed border-dashed text-muted"
                }`}
              >
                {s.displayName.slice(0, 1)}
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-[15px] font-semibold">
                  {s.displayName}
                  {s.id === trip.mySeatId && copy.youSuffix}
                </span>
                <span className="text-[13px] text-muted">
                  {[copy.roles[s.role], s.linked ? (s.linkKind === "guest" ? copy.guest : "") : s.pendingClaim ? copy.askedToJoin : copy.notInYet]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {real && canInvite && s.role !== "owner" && s.id !== trip.mySeatId && (
                <InviteButton tripId={trip.id} seatId={s.id} recover={s.linked} />
              )}
            </li>
          ))}
        </ul>
        {trip.status !== "closed" && <AddPerson tripId={trip.id} />}
      </section>

      {!hasHandles && (
        <div className="flex flex-col empty:hidden max-lg:order-6">
          <HandlesForm tripId={trip.id} initial={handles} />
        </div>
      )}

      {real && (
        <nav className="flex flex-col items-center gap-4 pt-2 max-lg:order-8 lg:items-start lg:px-1">
          <Link href="/viajes" className="text-[15px] font-semibold text-accent-text">
            {copy.myTrips}
          </Link>
          {!isGuest && (
            <SignOutButton />
          )}
        </nav>
      )}
      </div>

      <div className={ui.col}>
      {real && (
        <div className="flex flex-col empty:hidden max-lg:order-4">
          <JoinLinkCard tripId={trip.id} tripName={trip.name} url={joinUrl} qrSvg={qrSvg} canManage={canInvite} />
        </div>
      )}

      {/* Phone only, right above "Más…" (same order, earlier in the DOM); the Mac has Fotos in the side menu. */}
      <Link href={`/t/${trip.id}/fotos`} className="flex items-center gap-3 rounded-[22px] bg-surface p-4.5 shadow-card max-lg:order-7 lg:hidden">
        <span className="flex flex-1 flex-col">
          <span className="text-[15px] font-semibold">{copy.toolPhotos}</span>
          <span className="text-[13px] text-muted">{albumCount === 0 ? copy.addAlbum : plural(copy.albums, albumCount)}</span>
        </span>
        <span aria-hidden className="text-[20px] text-muted">›</span>
      </Link>

      {/* On the Mac "Más…" stays open (OpenOnHash opens it there) and its summary is just a heading. */}
      <details id="mas" className="group max-lg:order-7">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-[22px] bg-surface p-4.5 shadow-card [&::-webkit-details-marker]:hidden lg:pointer-events-none lg:bg-transparent lg:px-1 lg:py-0 lg:shadow-none">
          <span className="flex flex-1 flex-col">
            <span className="text-[15px] font-semibold">{copy.more.title}</span>
            <span className="text-[13px] text-muted">{hasHandles ? copy.more.hintWithPay : copy.more.hint}</span>
          </span>
          <span aria-hidden className="text-[20px] text-muted transition-transform group-open:rotate-90 lg:hidden">›</span>
        </summary>
        <div className="flex flex-col gap-7 pt-5">
          {hasHandles && <HandlesForm tripId={trip.id} initial={handles} />}

          <section aria-label={copy.tools} className="flex flex-col gap-2.5">
            <h2 className="px-1 text-[15px] font-semibold">{copy.tools}</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2.5">
              <div className="rounded-[22px] bg-surface p-4.5 shadow-card">
                <p className="text-[15px] font-semibold">{copy.toolExpenses}</p>
                <p className="text-[13px] text-muted">{copy.toolOn}</p>
              </div>
              <Link href={`/t/${trip.id}/fotos`} className="rounded-[22px] bg-surface p-4.5 shadow-card">
                <p className="text-[15px] font-semibold">{copy.toolPhotos}</p>
                <p className="text-[13px] text-muted">{albumCount === 0 ? copy.addAlbum : plural(copy.albums, albumCount)}</p>
              </Link>
              <div className="rounded-[22px] bg-tint p-4.5">
                <p className="text-[15px] font-semibold text-ink-2">{copy.toolItinerary}</p>
                <p className="text-[13px] text-muted">{copy.soon}</p>
              </div>
            </div>
          </section>

          {real && <PushToggle />}

          {real && <DeviceLinkCard next={`/t/${trip.id}`} />}

          <section aria-label={t.common.language.label} className="flex flex-col gap-2.5">
            <h2 className="px-1 text-[15px] font-semibold">{t.common.language.label}</h2>
            <LanguageSelect />
          </section>

          {(trip.pot || (canInvite && trip.status !== "closed")) && (
            <PotCard
              tripId={trip.id}
              pot={trip.pot ? { holderSeatId: trip.pot.holderSeatId } : null}
              people={trip.seats
                .filter((s) => s.status === "active" && !s.awaitingApproval)
                .map((s) => ({ id: s.id as string, name: s.id === trip.mySeatId ? f(copy.nameYou, { name: s.displayName }) : s.displayName }))}
              canManage={canInvite && trip.status !== "closed"}
              mySeatId={trip.mySeatId}
            />
          )}
        </div>
      </details>
      <OpenOnHash detailsId="mas" openWhenWide />
      </div>
      </div>
    </main>
  );
}
