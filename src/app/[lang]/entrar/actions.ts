"use server";

import { redirect } from "next/navigation";
import { sendEmailCode, verifyEmailCode } from "@/composition/auth";
import { getRequestI18n } from "@/app/i18n/server";
import { safeNext } from "@/app/ui/copy";

export type CodeResult = { ok: true } | { ok: false; message: string };

export async function sendCodeAction(email: string, next: string): Promise<CodeResult> {
  const result = await sendEmailCode(String(email).trim().toLowerCase());
  if (result.ok && result.done) redirect(safeNext(next));
  if (result.ok) return { ok: true };
  return { ok: false, message: (await getRequestI18n()).t.entry.signIn.errors[result.error] };
}

export async function verifyCodeAction(email: string, code: string, next: string): Promise<CodeResult> {
  const result = await verifyEmailCode(String(email).trim().toLowerCase(), String(code));
  if (!result.ok) return { ok: false, message: (await getRequestI18n()).t.entry.signIn.errors[result.error] };
  redirect(safeNext(next));
}
