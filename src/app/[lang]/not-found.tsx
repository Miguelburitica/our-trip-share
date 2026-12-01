import Link from "next/link";
import { getI18n } from "@/app/i18n/server";
import { ui } from "@/app/ui/styles";

/** Also what someone sees on a trip they aren't (yet) a member of: no hint that it exists. */
export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <main className={`${ui.page} gap-5 pt-24`}>
      <h1 className="text-3xl font-bold tracking-tight">{t.entry.notFound.title}</h1>
      <p className="text-[17px] text-muted">{t.entry.notFound.body}</p>
      <Link href="/" className={`${ui.primary} mt-auto`}>
        {t.entry.notFound.home}
      </Link>
    </main>
  );
}
