import type { Locale } from "@/shared-kernel/locale";
import { forbidden, validationError } from "@/shared-kernel/errors";
import type { SeatId, TripId } from "@/shared-kernel/ids";

/**
 * Photos are a tool of the trip (PRODUCT_SPEC: the trip is a toolbox). The app doesn't host
 * pictures: the group already has an album service, so a trip keeps links to shared albums that
 * everyone can open and add to, whichever service they use.
 */
export type AlbumProvider = "google" | "icloud" | "amazon" | "dropbox" | "onedrive" | "flickr" | "lightroom" | "other";

const PROVIDERS: Array<{ id: AlbumProvider; hosts: RegExp }> = [
  { id: "google", hosts: /(^|\.)photos\.app\.goo\.gl$|(^|\.)photos\.google\.com$/ },
  { id: "icloud", hosts: /(^|\.)icloud\.com$/ },
  { id: "amazon", hosts: /(^|\.)amazon\.[a-z.]+$/ },
  { id: "dropbox", hosts: /(^|\.)dropbox\.com$|(^|\.)db\.tt$/ },
  { id: "onedrive", hosts: /(^|\.)1drv\.ms$|(^|\.)onedrive\.live\.com$|(^|\.)sharepoint\.com$/ },
  { id: "flickr", hosts: /(^|\.)flickr\.com$|(^|\.)flic\.kr$/ },
  { id: "lightroom", hosts: /(^|\.)lightroom\.adobe\.com$|(^|\.)adobe\.ly$/ },
];

const SERVICE_NAMES: Record<AlbumProvider, string> = {
  google: "Google Fotos",
  icloud: "iCloud",
  amazon: "Amazon Photos",
  dropbox: "Dropbox",
  onedrive: "OneDrive",
  flickr: "Flickr",
  lightroom: "Lightroom",
  other: "Álbum",
};

/** Each service as people know it, in Spanish and English (only Google's and the generic differ). */
export const PROVIDER_NAMES: Record<Locale, Record<AlbumProvider, string>> = {
  es: SERVICE_NAMES,
  en: { ...SERVICE_NAMES, google: "Google Photos", other: "Album" },
};

/** What an album is called: its label, else its service's name. */
export const albumName = (album: { label: string | null; provider: AlbumProvider }, locale: Locale = "es") =>
  album.label ?? PROVIDER_NAMES[locale][album.provider];

export const MAX_ALBUMS = 10;
const MAX_LABEL = 40;

/** A shared album link as pasted ("photos.app.goo.gl/…", with or without https). Only https links. */
export function parseAlbumUrl(raw: string): { url: string; provider: AlbumProvider } {
  const text = raw.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw validationError("album_url_required");
  }
  if (url.protocol !== "https:" || !url.hostname.includes(".")) throw validationError("album_url_https");
  const host = url.hostname.toLowerCase();
  const provider = PROVIDERS.find((p) => p.hosts.test(host))?.id ?? "other";
  return { url: url.toString(), provider };
}

export interface AlbumProps {
  id: string;
  tripId: TripId;
  url: string;
  provider: AlbumProvider;
  /** "Fotos del barco"; null shows the provider's name. */
  label: string | null;
  addedBy: SeatId;
  createdAt: Date;
}

export class Album {
  private constructor(private readonly props: AlbumProps) {}

  static add(input: { id: string; tripId: TripId; url: string; label?: string | null; addedBy: SeatId; now: Date; existing: readonly Album[] }): Album {
    const { url, provider } = parseAlbumUrl(input.url);
    if (input.existing.length >= MAX_ALBUMS) throw validationError("albums_too_many", { max: MAX_ALBUMS });
    if (input.existing.some((a) => a.url === url)) throw validationError("album_exists");
    const label = input.label?.trim().slice(0, MAX_LABEL) || null;
    return new Album({ id: input.id, tripId: input.tripId, url, provider, label, addedBy: input.addedBy, createdAt: input.now });
  }

  static fromPrimitives(props: AlbumProps): Album {
    return new Album({ ...props });
  }

  /** Whoever added it, or an organizer. */
  assertRemovableBy(actor: { seatId: SeatId; isAdmin: boolean }): void {
    if (!actor.isAdmin && actor.seatId !== this.props.addedBy) throw forbidden("album_remove_forbidden");
  }

  get id() {
    return this.props.id;
  }
  get url() {
    return this.props.url;
  }
  get name() {
    return albumName(this.props);
  }

  toPrimitives(): AlbumProps {
    return { ...this.props };
  }
}
