import Link from "next/link";
import { getI18n } from "@/app/i18n/server";
import { ui } from "@/app/ui/styles";
import { CreateTripForm } from "./create-trip-form";

/** Static: no session is needed until the form is sent (spec 6.2, ≤ 30 s). */
export default async function NuevoViaje() {
  const { t } = await getI18n();
  return (
    <main className={ui.page}>
      <Link href="/" className={`${ui.link} mb-10 self-start`}>
        {t.common.back}
      </Link>
      <h1 className="mb-8 px-1 text-3xl font-bold tracking-tight">{t.entry.newTrip.title}</h1>
      <CreateTripForm />
    </main>
  );
}
