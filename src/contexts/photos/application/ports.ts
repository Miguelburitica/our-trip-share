import type { PrincipalId, SeatId, TripId } from "@/shared-kernel/ids";
import type { Album } from "../domain/album";

export interface AlbumRepository {
  list(tripId: TripId): Promise<Album[]>;
  add(album: Album): Promise<void>;
  remove(tripId: TripId, id: string): Promise<void>;
}

/** Photos' view of who's in a trip (trip-membership, through the composition root). */
export interface PhotosMembershipReader {
  actor(tripId: TripId, principalId: PrincipalId): Promise<{ seatId: SeatId; isAdmin: boolean; tripName: string } | null>;
}
