"use server";

import { cookies } from "next/headers";
import { currentPrincipal } from "@/composition/auth";
import { getContainer } from "@/composition/server";
import { isLocale, LOCALE_COOKIE } from "@/shared-kernel/locale";

/**
 * The language selector: remembers the choice on this device for a year, and has this person's
 * push notifications follow it.
 */
export async function setLocaleAction(locale: string): Promise<void> {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  try {
    const principal = await currentPrincipal();
    if (principal) await (await getContainer()).notifications.setLocale(principal.id, locale);
  } catch (error) {
    console.error("push locale update failed", error);
  }
}
