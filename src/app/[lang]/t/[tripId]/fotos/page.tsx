import Link from "next/link";
import { cacheLife } from "next/cache";
import { ui } from "@/app/ui/styles";
import { getI18n } from "@/app/i18n/server";
import { loadTrip } from "../data";
import { SCREEN_LIFE } from "../screen-life";
import { AddAlbum, AlbumList } from "./album-list";

/** Fotos: shared albums of the trip, on whatever service the group uses. */
export default async function Fotos({ params }: { params: Promise<{ tripId: string }> }) {
  return <FotosScreen tripId={(await params).tripId} />;
}

async function FotosScreen({ tripId: raw }: { tripId: string }) {
  "use cache: private";
  cacheLife(SCREEN_LIFE);
  const [{ c, principal, tripId, trip, nameOf }, { t }] = await Promise.all([loadTrip(raw), getI18n()]);
  const copy = t.photos;
  const albums = await c.photos.listAlbums(principal, tripId);
  const items = albums.ok ? albums.value.map((a) => ({ ...a, addedByName: a.addedBy === trip.mySeatId ? null : nameOf(a.addedBy) })) : [];

  return (
    <main className={`flex flex-col gap-6 px-5 pt-5 pb-36 ${ui.desk}`}>
      <header className="flex min-h-11 items-center gap-3 lg:hidden">
        <Link href={`/t/${tripId}/viaje`} aria-label={copy.backLabel} className="flex size-11 items-center justify-center rounded-full bg-tint">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </Link>
      </header>
      <section className="flex flex-col gap-1 px-1">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight">{copy.title}</h1>
        <p className="text-[15px] text-muted">{copy.intro}</p>
      </section>

      <AlbumList tripId={tripId} albums={items} />
      <div className="contents lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
      <AddAlbum tripId={tripId} first={items.length === 0} />

      <details className="group rounded-[22px] bg-tint px-4.5 py-4" open={items.length === 0}>
        <summary className="cursor-pointer list-none text-[15px] font-semibold">{copy.howTo}</summary>
        <div className="flex flex-col gap-4 pt-3 text-[14px] leading-relaxed text-ink-2">
          <div>
            <p className="font-semibold text-ink">{copy.googleTitle}</p>
            <p>{copy.googleBody}</p>
          </div>
          <div>
            <p className="font-semibold text-ink">{copy.icloudTitle}</p>
            <p>{copy.icloudBody}</p>
          </div>
          <div>
            <p className="font-semibold text-ink">{copy.otherTitle}</p>
            <p>{copy.otherBody}</p>
          </div>
        </div>
      </details>
      </div>
    </main>
  );
}
