import { cacheLife } from "next/cache";
import { getI18n } from "@/app/i18n/server";
import { ui } from "@/app/ui/styles";
import { SCREEN_LIFE } from "../screen-life";
import { ExpenseList } from "./expense-list";

export default async function Gastos({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<{ ver?: string; borrado?: string }>;
}) {
  const [{ tripId }, { ver, borrado }] = await Promise.all([params, searchParams]);
  return <GastosScreen tripId={tripId} ver={ver} borrado={borrado} />;
}

async function GastosScreen({ tripId, ver, borrado }: { tripId: string; ver?: string; borrado?: string }) {
  "use cache: private";
  cacheLife(SCREEN_LIFE);
  const { t } = await getI18n();
  return (
    <main className={`flex flex-col gap-6 px-5 pt-14 pb-36 ${ui.desk} lg:grid lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-start lg:gap-8`}>
      <div className="contents lg:flex lg:flex-col lg:gap-6">
        <ExpenseList tripId={tripId} ver={ver} borrado={borrado} />
      </div>
      <p className="hidden rounded-[22px] bg-tint px-6 py-10 text-center text-[15px] text-muted lg:mt-[84px] lg:block">{t.expenses.list.pick}</p>
    </main>
  );
}
