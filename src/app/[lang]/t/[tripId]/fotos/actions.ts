"use server";

import { revalidatePath } from "next/cache";
import { getRequestI18n } from "@/app/i18n/server";
import { requirePrincipal } from "@/composition/auth";
import { getContainer } from "@/composition/server";
import { TripId } from "@/shared-kernel/ids";

export type AlbumResult = { ok: true } | { ok: false; message: string };

export async function addAlbumAction(tripId: string, url: string, label: string): Promise<AlbumResult> {
  const { id: principal } = await requirePrincipal();
  const r = await (await getContainer()).photos.addAlbum(principal, TripId(tripId), { url: String(url).slice(0, 2048), label: String(label ?? "") });
  if (!r.ok) return { ok: false, message: (await getRequestI18n()).error(r.error) };
  revalidatePath(`/t/${tripId}`, "layout");
  return { ok: true };
}

export async function removeAlbumAction(tripId: string, albumId: string): Promise<AlbumResult> {
  const { id: principal } = await requirePrincipal();
  const r = await (await getContainer()).photos.removeAlbum(principal, TripId(tripId), String(albumId));
  if (!r.ok) return { ok: false, message: (await getRequestI18n()).error(r.error) };
  revalidatePath(`/t/${tripId}`, "layout");
  return { ok: true };
}
