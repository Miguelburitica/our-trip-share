import { type Db, toDate, unwrap, unwrapAll } from "@/platform/supabase/db";
import type { SeatId, TripId } from "@/shared-kernel/ids";
import type { AlbumRepository } from "../application/ports";
import { Album, type AlbumProvider } from "../domain/album";

export class SupabaseAlbumRepository implements AlbumRepository {
  constructor(private readonly db: Db) {}

  async list(tripId: TripId) {
    const rows = unwrapAll(await this.db.from("trip_albums").select("*").eq("trip_id", tripId).order("created_at"), "list albums");
    return rows.map((r) =>
      Album.fromPrimitives({
        id: r.id,
        tripId: r.trip_id as TripId,
        url: r.url,
        provider: r.provider as AlbumProvider,
        label: r.label,
        addedBy: r.added_by as SeatId,
        createdAt: toDate(r.created_at),
      }),
    );
  }

  async add(album: Album) {
    const p = album.toPrimitives();
    unwrap(
      await this.db.from("trip_albums").insert({
        id: p.id,
        trip_id: p.tripId,
        url: p.url,
        provider: p.provider,
        label: p.label,
        added_by: p.addedBy,
        created_at: p.createdAt.toISOString(),
      }),
      "add album",
    );
  }

  async remove(tripId: TripId, id: string) {
    unwrap(await this.db.from("trip_albums").delete().eq("trip_id", tripId).eq("id", id), "remove album");
  }
}
