import Link from "next/link";
import { requirePrincipal } from "@/composition/auth";
import { backend, getContainer } from "@/composition/server";
import { getI18n } from "@/app/i18n/server";
import { ui } from "@/app/ui/styles";
import { DeviceLinkCard } from "@/app/device/device-link-card";

/** Reads the session, so it blocks on purpose. */
export const instant = false;

export default async function Viajes() {
  const principal = await requirePrincipal("/viajes");
  const [trips, { t, plural }] = await Promise.all([(await getContainer()).membership.listMyTrips(principal.id), getI18n()]);
  const list = trips.ok ? trips.value : [];
  return (
    <main className={`${ui.page} gap-7`}>
      <h1 className="px-1 text-3xl font-bold tracking-tight">{t.entry.trips.title}</h1>
      {list.length > 0 && (
        <ul className="rounded-3xl bg-surface px-4.5 py-1 shadow-card">
          {list.map((trip) => (
            <li key={trip.id}>
              <Link href={`/t/${trip.id}`} className="flex min-h-[62px] items-center gap-3">
                <span className="flex flex-1 flex-col">
                  <span className="text-[16px] font-semibold">{trip.name}</span>
                  <span className="text-[13px] text-muted">
                    {plural(t.entry.trips.people, trip.seats.filter((s) => !s.awaitingApproval).length)} · {t.common.status[trip.status]}
                  </span>
                </span>
                <span aria-hidden className="text-[20px] text-muted">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/nuevo-viaje" className={ui.primary}>
        {t.entry.trips.new}
      </Link>
      {backend() === "supabase" && principal.kind === "user" && (
        <div className="pt-6">
          <DeviceLinkCard next="/viajes" />
        </div>
      )}
    </main>
  );
}
