import { cache, Suspense } from "react";
import { currentPrincipal } from "@/composition/auth";
import { getContainer } from "@/composition/server";
import { tripVersion } from "@/composition/trip-version";
import { TripId } from "@/shared-kernel/ids";
import { getI18n } from "@/app/i18n/server";
import { OfflineSync } from "@/app/offline/offline-sync";
import { SideNav } from "@/app/ui/side-nav";
import { TabBar } from "@/app/ui/tab-bar";
import { KeepFresh } from "./keep-fresh";

/**
 * Static shell: the tab bar pill (phone) or the side menu (≥1024px) renders instantly; each screen
 * streams in behind loading.tsx. `panel` holds quick add when it opens over another screen.
 */
export default function TripLayout({
  children,
  panel,
  params,
}: {
  children: React.ReactNode;
  panel: React.ReactNode;
  params: Promise<{ tripId: string }>;
}) {
  return (
    <div className="mx-auto min-h-dvh max-w-[480px] lg:flex lg:max-w-none">
      <Suspense fallback={<div aria-hidden="true" className="hidden w-[248px] flex-none lg:block" />}>
        <TripSideNav params={params} />
      </Suspense>
      <div className="lg:min-w-0 lg:flex-1">{children}</div>
      {panel}
      <Suspense fallback={null}>
        <OfflineSync />
      </Suspense>
      <Suspense fallback={null}>
        <TripFreshness params={params} />
      </Suspense>
      <Suspense
        fallback={
          <div aria-hidden="true" className="fixed inset-x-0 bottom-[22px] z-20 mx-auto h-[68px] w-[calc(100%-32px)] max-w-[448px] rounded-full bg-ink lg:hidden" />
        }
      >
        <TripTabBar params={params} />
      </Suspense>
    </div>
  );
}

/** One lookup per request for both menus. */
const navTrip = cache(async (tripId: string) => {
  const principal = await currentPrincipal();
  const trip = principal ? await (await getContainer()).membership.getTrip(principal.id, TripId(tripId)) : null;
  return trip?.ok ? trip.value : null;
});

/** The version of what's on screen, sent along with it; a refresh sends the new one. */
async function TripFreshness({ params }: { params: Promise<{ tripId: string }> }) {
  const { tripId } = await params;
  const principal = await currentPrincipal();
  const version = principal ? await tripVersion(await getContainer(), principal.id, TripId(tripId)) : null;
  return version && <KeepFresh tripId={tripId} version={version} />;
}

/** A Cerrado trip takes no new expenses, so the "+" goes away. The pages enforce it either way. */
async function TripTabBar({ params }: { params: Promise<{ tripId: string }> }) {
  const trip = await navTrip((await params).tripId);
  return <TabBar closed={trip?.status === "closed"} />;
}

async function TripSideNav({ params }: { params: Promise<{ tripId: string }> }) {
  const [trip, { t, plural }] = await Promise.all([params.then((p) => navTrip(p.tripId)), getI18n()]);
  if (!trip) return <div aria-hidden="true" className="hidden w-[248px] flex-none lg:block" />;
  const me = trip.seats.find((s) => s.id === trip.mySeatId);
  return (
    <SideNav
      tripName={trip.name}
      people={plural(t.home.people, trip.seats.filter((s) => !s.awaitingApproval).length)}
      me={me?.displayName ?? t.common.you}
      closed={trip.status === "closed"}
    />
  );
}
