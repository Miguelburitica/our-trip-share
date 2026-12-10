## Why

Trips change after they start: a cousin joins on day two, a friend flies in for the weekend. The Trip aggregate could already add a seat, but no screen offered it, so the only way in was the generic link and an approval, which doesn't work for someone who isn't in the chat yet.

Bounded context: **trip-membership** (Trip aggregate, seats).

## What Changes

- Viaje › Personas gets "+ Agregar persona": any active member types a name and a placeholder seat ("Aún no entra") is created, with its own "Invitar" button.
- New expenses include the new seat by default; recorded expenses don't change.
- Names stay unique per trip (case-insensitive), and a closed trip refuses new people.

## Impact

- Domain `Trip.addSeat` refuses closed trips; `addSeatAction` and the `AddPerson` form in Viaje. No migration: `save_trip` already upserts seats.
