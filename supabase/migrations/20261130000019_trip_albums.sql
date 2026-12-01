-- Photos (the trip as a toolbox): links to shared albums the group already uses (Google Fotos,
-- iCloud, Dropbox…). The app stores links, not pictures. Server only, like the rest.
create table public.trip_albums (
  id         uuid primary key,
  trip_id    uuid not null references public.trips (id) on delete cascade,
  url        text not null check (url like 'https://%' and char_length(url) <= 2048),
  provider   text not null check (provider in ('google','icloud','amazon','dropbox','onedrive','flickr','lightroom','other')),
  label      text check (char_length(label) <= 40),
  added_by   uuid not null references public.seats (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (trip_id, url)
);
create index trip_albums_trip on public.trip_albums (trip_id, created_at);

alter table public.trip_albums enable row level security;
revoke all on public.trip_albums from anon, authenticated;
