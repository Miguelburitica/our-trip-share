"use client";

import { useState, useTransition } from "react";
import { PROVIDER_NAMES, albumName, parseAlbumUrl, type AlbumProvider } from "@/contexts/photos/domain/album";
import { useI18n } from "@/app/i18n/client";
import { ui } from "@/app/ui/styles";
import { addAlbumAction, removeAlbumAction } from "./actions";

export interface AlbumItem {
  id: string;
  url: string;
  provider: AlbumProvider;
  label: string | null;
  /** Null: added by me. */
  addedByName: string | null;
  canRemove: boolean;
}

/** Each service's own color, so the list reads at a glance. */
const BADGE: Record<AlbumProvider, string> = {
  google: "bg-[#e8f0fe] text-[#1a56c4]",
  icloud: "bg-[#e6f2ff] text-[#0a64c2]",
  amazon: "bg-[#fff3e0] text-[#8a4b00]",
  dropbox: "bg-[#e5efff] text-[#0049c6]",
  onedrive: "bg-[#e6f0fb] text-[#0a4f9e]",
  flickr: "bg-[#fde7f1] text-[#a3165a]",
  lightroom: "bg-[#e8f3ff] text-[#004f8f]",
  other: "bg-tint text-ink-2",
};

const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");

export function AlbumList({ tripId, albums }: { tripId: string; albums: AlbumItem[] }) {
  const { t, f, locale } = useI18n();
  const copy = t.photos;
  const services = PROVIDER_NAMES[locale];
  const nameOf = (a: AlbumItem) => albumName(a, locale);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const share = async (a: AlbumItem) => {
    if (navigator.share) {
      await navigator.share({ title: nameOf(a), text: copy.shareText, url: a.url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(a.url).catch(() => {});
    setCopied(a.id);
    setTimeout(() => setCopied(null), 2000);
  };
  const remove = (a: AlbumItem) =>
    start(async () => {
      if (!window.confirm(f(copy.confirmRemove, { name: nameOf(a), service: services[a.provider] }))) return;
      const r = await removeAlbumAction(tripId, a.id);
      setError(r.ok ? null : r.message);
    });

  if (albums.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2.5 lg:grid lg:grid-cols-3 lg:gap-4">
      {error && <p className={`${ui.error} lg:col-span-3`}>{error}</p>}
      {albums.map((a) => (
        <li key={a.id} className="flex flex-col gap-3 rounded-[22px] bg-surface px-4.5 py-4 shadow-card">
          <div className="flex items-center gap-3">
            <span className={`flex size-11 flex-none items-center justify-center rounded-2xl text-[15px] font-bold ${BADGE[a.provider]}`} aria-hidden="true">
              {services[a.provider].charAt(0)}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[15px] font-semibold">{nameOf(a)}</span>
              <span className="truncate text-[13px] text-muted">
                {a.label !== null && `${a.provider === "other" ? host(a.url) : services[a.provider]} · `}
                {a.provider === "other" && a.label === null && `${host(a.url)} · `}
                {a.addedByName === null ? copy.addedByYou : f(copy.addedBy, { name: a.addedByName })}
              </span>
            </span>
          </div>
          <div className="flex gap-2">
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 flex-1 items-center justify-center rounded-full bg-accent text-[15px] font-semibold text-white">
              {copy.open}
            </a>
            <button type="button" onClick={() => share(a)} className="min-h-11 rounded-full bg-tint px-4 text-[14px] font-semibold">
              {copied === a.id ? copy.copied : copy.share}
            </button>
            {a.canRemove && (
              <button type="button" onClick={() => remove(a)} disabled={pending} aria-label={f(copy.removeLabel, { name: nameOf(a) })} className="min-h-11 px-2 text-[14px] font-semibold text-muted">
                {copy.remove}
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Paste a shared album link; the service is recognized as you type. */
export function AddAlbum({ tripId, first }: { tripId: string; first: boolean }) {
  const { t, locale } = useI18n();
  const copy = t.photos;
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  let detected: AlbumProvider | null = null;
  try {
    detected = url.trim() ? parseAlbumUrl(url).provider : null;
  } catch {
    detected = null;
  }
  const save = () =>
    start(async () => {
      const r = await addAlbumAction(tripId, url, label);
      if (r.ok) {
        setUrl("");
        setLabel("");
        setError(null);
      } else setError(r.message);
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (url.trim()) save();
      }}
      className="flex flex-col gap-2.5 rounded-[22px] bg-surface px-4.5 py-4 shadow-card"
    >
      <label htmlFor="album-url" className="text-[15px] font-semibold">
        {first ? copy.addFirst : copy.addAnother}
      </label>
      <input
        id="album-url"
        type="url"
        inputMode="url"
        autoComplete="off"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder={copy.urlPlaceholder}
        className={ui.input}
      />
      {url.trim() && (
        <p className={ui.hint}>{detected ? (detected === "other" ? copy.otherService : `${PROVIDER_NAMES[locale][detected]} ✓`) : copy.badLink}</p>
      )}
      <input
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        maxLength={40}
        placeholder={copy.labelPlaceholder}
        aria-label={copy.labelLabel}
        className={ui.input}
      />
      {error && <p className={ui.error}>{error}</p>}
      <button type="submit" disabled={pending || !detected} className={`${ui.primary} disabled:opacity-50`}>
        {pending ? copy.adding : copy.add}
      </button>
    </form>
  );
}
