import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { currentPrincipal } from "@/composition/auth";
import { backend, getContainer, getDemoTripId } from "@/composition/server";
import { getI18n } from "@/app/i18n/server";
import { LanguageSelect } from "@/app/i18n/language-select";
import { Logo } from "@/app/ui/logo";
import { ui } from "@/app/ui/styles";

/** Decides where to go from the session, so it blocks on purpose. */
export const instant = false;

/** The app opens straight into the last active trip (F3); without a session, a welcome. */
export default async function Home() {
  if (backend() === "memory") {
    await connection();
    redirect(`/t/${await getDemoTripId()}`);
  }
  const principal = await currentPrincipal();
  if (principal) {
    const trips = await (await getContainer()).membership.listMyTrips(principal.id);
    redirect(trips.ok && trips.value.length > 0 ? `/t/${trips.value[0].id}` : "/nuevo-viaje");
  }
  const { t } = await getI18n();
  return (
    <main className={`${ui.page} justify-between`}>
      <div className="flex flex-1 flex-col justify-center gap-4 px-1">
        <Logo />
        <h1 className="text-[40px] leading-[1.05] font-bold tracking-tight">{t.entry.welcome.title}</h1>
        <p className="text-[17px] text-muted">{t.entry.welcome.body}</p>
      </div>
      <div className="flex flex-col items-center gap-5">
        <Link href="/nuevo-viaje" className={ui.primary}>
          {t.entry.welcome.create}
        </Link>
        <Link href="/entrar" className={ui.link}>
          {t.entry.welcome.signIn}
        </Link>
        <LanguageSelect className="mt-2 w-full max-w-[260px]" />
      </div>
    </main>
  );
}
