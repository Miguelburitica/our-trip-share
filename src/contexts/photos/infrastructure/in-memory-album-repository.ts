import type { TripId } from "@/shared-kernel/ids";
import type { AlbumRepository } from "../application/ports";
import { Album, type AlbumProps } from "../domain/album";

export class InMemoryAlbumRepository implements AlbumRepository {
  private rows = new Map<string, AlbumProps>();

  async list(tripId: TripId) {
    return [...this.rows.values()].filter((r) => r.tripId === tripId).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((r) => Album.fromPrimitives(r));
  }
  async add(album: Album) {
    this.rows.set(album.id, album.toPrimitives());
  }
  async remove(tripId: TripId, id: string) {
    if (this.rows.get(id)?.tripId === tripId) this.rows.delete(id);
  }
}
