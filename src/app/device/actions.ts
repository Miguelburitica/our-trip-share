"use server";

import QRCode from "qrcode";
import { redirect } from "next/navigation";
import { issueDeviceLink, openDeviceLink } from "@/composition/auth";
import { getRequestI18n } from "@/app/i18n/server";
import { requestOrigin } from "@/app/ui/origin";
import { safeNext } from "@/app/ui/copy";

export type DeviceLinkResult = { ok: true; url: string; qrSvg: string } | { ok: false; message: string; guest?: boolean };

/** "Abrir en otro dispositivo": a one-time link (and its QR) that opens this same account elsewhere. */
export async function issueDeviceLinkAction(next?: string): Promise<DeviceLinkResult> {
  const r = await issueDeviceLink();
  const { t } = await getRequestI18n();
  if (!r.ok) return { ok: false, guest: r.error === "guest", message: r.error === "guest" ? t.device.link.guestFirst : t.device.link.failed };
  const back = safeNext(next);
  const url = `${await requestOrigin()}/d/${r.tokenHash}${back !== "/" ? `?next=${encodeURIComponent(back)}` : ""}`;
  const qrSvg = await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#0E1F3A", light: "#00000000" } });
  return { ok: true, url, qrSvg };
}

/**
 * The other device presses "Abrir aquí". A tap, not the page load, spends the token: chat apps
 * open links to draw previews, and a GET that signed in would burn the link before the person did.
 */
export async function openDeviceLinkAction(token: string, next?: string): Promise<{ ok: false; message: string }> {
  const ok = await openDeviceLink(String(token));
  if (!ok) return { ok: false, message: (await getRequestI18n()).t.device.link.dead };
  const back = safeNext(next);
  redirect(back === "/" ? "/viajes" : back);
}
