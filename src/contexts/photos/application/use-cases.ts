import type { Clock } from "@/shared-kernel/clock";
import { forbidden, notFound } from "@/shared-kernel/errors";
import type { IdGenerator, PrincipalId, SeatId, TripId } from "@/shared-kernel/ids";
import { attempt, type Result } from "@/shared-kernel/result";
import { Album, type AlbumProvider } from "../domain/album";
import type { AlbumRepository, PhotosMembershipReader } from "./ports";

export interface AlbumDTO {
  id: string;
  url: string;
  provider: AlbumProvider;
  /** Its own name ("Fotos del barco"), or null to show the service's (`albumName`). */
  label: string | null;
  addedBy: SeatId;
  /** The caller may remove it (added it, or organizes). */
  canRemove: boolean;
}

export interface PhotosDeps {
  albums: AlbumRepository;
  membership: PhotosMembershipReader;
  ids: IdGenerator;
  clock: Clock;
  /** Told after an album is added (push to the group); awaited when it returns a promise. */
  onAdded?: (tripId: TripId, by: PrincipalId, album: AlbumDTO) => Promise<unknown> | void;
}

/** Shared album links of a trip: any member adds; whoever added it or an organizer removes. */
export class PhotosUseCases {
  constructor(private readonly deps: PhotosDeps) {}

  private async actor(principalId: PrincipalId, tripId: TripId) {
    const actor = await this.deps.membership.actor(tripId, principalId);
    if (!actor) throw forbidden("not_a_member");
    return actor;
  }

  private dto(album: Album, actor: { seatId: SeatId; isAdmin: boolean }): AlbumDTO {
    const p = album.toPrimitives();
    return { id: p.id, url: p.url, provider: p.provider, label: p.label, addedBy: p.addedBy, canRemove: actor.isAdmin || p.addedBy === actor.seatId };
  }

  listAlbums(principalId: PrincipalId, tripId: TripId): Promise<Result<AlbumDTO[]>> {
    return attempt(async () => {
      const actor = await this.actor(principalId, tripId);
      return (await this.deps.albums.list(tripId)).map((a) => this.dto(a, actor));
    });
  }

  addAlbum(principalId: PrincipalId, tripId: TripId, input: { url: string; label?: string | null }): Promise<Result<AlbumDTO>> {
    return attempt(async () => {
      const actor = await this.actor(principalId, tripId);
      const existing = await this.deps.albums.list(tripId);
      const album = Album.add({ id: this.deps.ids.next(), tripId, url: input.url, label: input.label, addedBy: actor.seatId, now: this.deps.clock.now(), existing });
      await this.deps.albums.add(album);
      const dto = this.dto(album, actor);
      await this.deps.onAdded?.(tripId, principalId, dto);
      return dto;
    });
  }

  removeAlbum(principalId: PrincipalId, tripId: TripId, albumId: string): Promise<Result<void>> {
    return attempt(async () => {
      const actor = await this.actor(principalId, tripId);
      const album = (await this.deps.albums.list(tripId)).find((a) => a.id === albumId);
      if (!album) throw notFound("album_not_found");
      album.assertRemovableBy(actor);
      await this.deps.albums.remove(tripId, albumId);
    });
  }
}
