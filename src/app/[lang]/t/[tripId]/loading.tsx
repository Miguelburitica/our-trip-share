import { getI18n } from "@/app/i18n/server";
import { ui } from "@/app/ui/styles";

/** Skeleton in the Tonal style while a trip screen streams in. */
export default async function Loading() {
  const { t } = await getI18n();
  return (
    <main aria-busy="true" aria-label={t.common.loading} className={`flex animate-pulse flex-col gap-8 px-5 pt-14 pb-36 ${ui.desk} lg:grid lg:grid-cols-2 lg:items-start`}>
      <div className="flex flex-col gap-2 px-1 lg:col-span-2">
        <div className="h-6 w-40 rounded-full bg-tint" />
        <div className="h-4 w-24 rounded-full bg-tint" />
      </div>
      <div className="h-[196px] rounded-[28px] bg-tint" />
      <div className="h-[72px] rounded-[22px] bg-surface shadow-card" />
      <div className="h-[132px] rounded-[22px] bg-surface shadow-card" />
    </main>
  );
}
