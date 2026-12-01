import Link from "next/link";
import { loadTrip } from "../data";
import { AddAlbum, AlbumList } from "./album-list";

/** Fotos: shared albums of the trip, on whatever service the group uses. */
export default async function Fotos({ params }: { params: Promise<{ tripId: string }> }) {
  const { tripId: raw } = await params;
  const { c, principal, tripId, nameOf } = await loadTrip(raw);
  const albums = await c.photos.listAlbums(principal, tripId);
  const items = albums.ok ? albums.value.map((a) => ({ ...a, addedByName: nameOf(a.addedBy) })) : [];

  return (
    <main className="flex flex-col gap-6 px-5 pt-5 pb-36">
      <header className="flex min-h-11 items-center gap-3">
        <Link href={`/t/${tripId}/viaje`} aria-label="Volver a Viaje" className="flex size-11 items-center justify-center rounded-full bg-tint">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </Link>
      </header>
      <section className="flex flex-col gap-1 px-1">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight">Fotos</h1>
        <p className="text-[15px] text-muted">Un álbum compartido donde todos suben las suyas, en el servicio que ya usen.</p>
      </section>

      <AlbumList tripId={tripId} albums={items} />
      <AddAlbum tripId={tripId} first={items.length === 0} />

      <details className="group rounded-[22px] bg-tint px-4.5 py-4" open={items.length === 0}>
        <summary className="cursor-pointer list-none text-[15px] font-semibold">¿Aún no tienen álbum? Así se crea</summary>
        <div className="flex flex-col gap-4 pt-3 text-[14px] leading-relaxed text-ink-2">
          <div>
            <p className="font-semibold text-ink">Google Fotos · lo más fácil si hay iPhone y Android</p>
            <p>
              En la app Google Fotos: Compartir → Crear álbum compartido → ponle nombre. Abre el álbum, toca Compartir y copia el enlace.
              Deja activado &quot;Colaborar&quot; para que todos puedan subir.
            </p>
          </div>
          <div>
            <p className="font-semibold text-ink">iCloud · si todos tienen iPhone</p>
            <p>
              En Fotos: Álbumes → + → Nuevo álbum compartido. En las opciones del álbum activa &quot;Sitio web público&quot; para tener un
              enlace. Desde Android se ve, pero solo suben quienes tienen iPhone.
            </p>
          </div>
          <div>
            <p className="font-semibold text-ink">Otros</p>
            <p>
              Dropbox, OneDrive, Amazon Photos o Flickr también sirven: crea una carpeta o álbum compartido y pega aquí su enlace. Puedes
              tener varios, por ejemplo uno por día o uno para las fotos de la cámara.
            </p>
          </div>
        </div>
      </details>
    </main>
  );
}
