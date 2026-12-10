import type { Metadata } from "next";
import { currentPrincipal } from "@/composition/auth";
import { getI18n } from "@/app/i18n/server";
import { ui } from "@/app/ui/styles";
import { OpenButton } from "./open-button";

/** Depends on the token and the session, so it blocks on purpose. */
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.device.link.openTitle, robots: { index: false, follow: false } };
}

/**
 * "Abrir en otro dispositivo", the receiving end. Loading the page spends nothing (link previews
 * load it too); only the button signs in.
 */
export default async function AbrirAqui({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const [{ token }, { next }, principal, { t }] = await Promise.all([params, searchParams, currentPrincipal(), getI18n()]);
  const copy = t.device.link;
  return (
    <main className={`${ui.page} gap-5 pt-24`}>
      <h1 className="text-[40px] leading-[1.05] font-bold tracking-tight">{copy.openTitle}</h1>
      <p className="text-[17px] text-muted">{copy.openBody}</p>
      {principal && <p className="text-[15px] text-ink-2">{copy.replaces}</p>}
      <div className="mt-auto flex flex-col gap-4 pt-10">
        <OpenButton token={token} next={next} replacing={principal !== null} />
        <p className={`${ui.hint} text-center`}>{copy.notYou}</p>
      </div>
    </main>
  );
}
