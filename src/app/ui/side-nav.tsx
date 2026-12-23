"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useI18n } from "@/app/i18n/client";
import { LogoMark } from "./logo";
import { Icon, icons } from "./tab-bar";

const photos = (
  <>
    <rect x="3" y="5" width="18" height="15" rx="3" />
    <circle cx="12" cy="12.5" r="3.5" />
  </>
);

/**
 * The desktop shell's menu (≥1024px), in place of the floating tab bar: the current trip, the
 * sections, "Nuevo gasto" as the one accent button, and who is signed in.
 */
export function SideNav({ tripName, people, me, closed = false }: { tripName: string; people: string; me: string; closed?: boolean }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const { tripId } = useParams<{ tripId: string }>();
  const base = `/t/${tripId}`;
  const items = [
    { href: base, label: t.common.tabs.home, icon: icons.inicio },
    { href: `${base}/gastos`, label: t.common.tabs.expenses, icon: icons.gastos },
    { href: `${base}/cuentas`, label: t.common.tabs.accounts, icon: icons.cuentas },
    { href: `${base}/viaje`, label: t.common.tabs.trip, icon: icons.viaje },
    { href: `${base}/fotos`, label: t.common.tabs.photos, icon: photos },
  ];
  const isActive = (href: string) => (href === base ? pathname === base : pathname.startsWith(href));

  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] flex-none flex-col gap-7 overflow-y-auto px-5 py-7 lg:flex">
      <Link href="/viajes" className="flex items-center gap-2.5 px-1.5">
        <LogoMark size={34} />
        <span className="text-[17px] font-bold">Our Share</span>
      </Link>
      <Link href="/viajes" className="flex flex-col gap-0.5 rounded-[22px] bg-tint px-4 py-3.5">
        <span className="truncate text-[15px] font-semibold">{tripName}</span>
        <span className="text-[13px] text-muted">
          {people} · {t.common.tabs.switchTrip}
        </span>
      </Link>
      <nav aria-label={t.common.tabs.label} className="flex flex-col gap-1">
        {items.map((item) => {
          const on = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              aria-current={on ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-full px-3.5 text-[15px] font-semibold ${on ? "bg-ink text-bg" : "text-muted hover:bg-tint hover:text-ink"}`}
            >
              <Icon>{item.icon}</Icon>
              {item.label}
            </Link>
          );
        })}
      </nav>
      {!closed && (
        <Link href={`${base}/nuevo`} prefetch className="flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-semibold text-white">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="M12 5v14" />
          </svg>
          {t.common.tabs.add}
        </Link>
      )}
      <div className="mt-auto flex items-center gap-2.5 px-1.5">
        <span className="flex size-9 flex-none items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-bg">{me.slice(0, 1)}</span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-semibold">{me}</span>
          <Link href="/viajes" className="text-[13px] text-muted hover:text-ink">
            {t.common.tabs.myTrips}
          </Link>
        </span>
      </div>
    </aside>
  );
}
