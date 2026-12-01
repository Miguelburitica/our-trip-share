## Why

After a trip everyone asks for "las fotos de todos". Groups already use an album service (Google Fotos when there are iPhones and Androids, iCloud when everyone has an iPhone), so the trip shouldn't host pictures; it should keep the album links where everyone finds them and say how to make one.

Bounded context: **photos** (the trip as a toolbox; it reads trip-membership through `PhotosMembershipReader`).

## What Changes

- `trip_albums` (server only): links to shared albums, with the service recognized from the URL (Google Fotos, iCloud, Amazon Photos, Dropbox, OneDrive, Flickr, Lightroom, or any other https link) and an optional name.
- Fotos screen (from Viaje → Herramientas): open, share or copy each album; add one by pasting its link; a short guide to create one per service.
- Any member adds; whoever added it or an organizer removes. Adding one tells the rest of the group (push).

## Impact

- New context `src/contexts/photos`, migration `trip_albums`, `/t/[tripId]/fotos`.
