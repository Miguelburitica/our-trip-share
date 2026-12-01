import { currentPrincipal } from "@/composition/auth";
import { getContainer } from "@/composition/server";
import { TripId } from "@/shared-kernel/ids";
import { ui } from "@/app/ui/styles";
import { getI18n } from "@/app/i18n/server";
import { rich } from "@/app/i18n/rich";
import Link from "next/link";
import { SeatPicker } from "./seat-picker";
import { SwitchPerson } from "./switch-person";

/** Depends on the token and the session, so it blocks on purpose. */
export const instant = false;

/** Generic link / QR (PRODUCT_SPEC §6.1): pick your name, then wait for the organizer's OK. */
export default async function UnirseGrupo({ params }: { params: Promise<{ tripId: string; token: string }> }) {
  const { tripId, token } = await params;
  const principal = await currentPrincipal();
  const c = await getContainer();
  const preview = await c.membership.previewJoinLink(TripId(tripId), token, principal?.id ?? null);
  const { t, f } = await getI18n();
  const copy = t.join;

  if (!preview.ok) {
    return (
      <main className={`${ui.page} gap-5 pt-24`}>
        <h1 className="text-3xl font-bold tracking-tight">{copy.deadLink}</h1>
        <p className="text-[17px] text-muted">{copy.askNewGroup}</p>
      </main>
    );
  }
  const p = preview.value;
  if (p.state === "member") {
    // Opening the QR again on your own phone: one tap to the trip, or hand the phone to someone else.
    return (
      <main className={`${ui.page} gap-5 pt-24`}>
        <p className="text-[15px] font-semibold text-accent-text">{p.tripName}</p>
        <h1 className="text-[40px] leading-[1.05] font-bold tracking-tight">{copy.alreadyIn}</h1>
        <p className="text-[17px] text-muted">
          {rich(copy.entersAs, { name: <span className="font-semibold text-ink">{p.viewer?.name ?? copy.you}</span> })}
        </p>
        <div className="mt-auto flex flex-col gap-3 pt-10">
          <Link href={`/t/${p.tripId}`} className={ui.primary}>
            {copy.goToTrip}
          </Link>
          {p.viewer && <SwitchPerson tripId={p.tripId} token={token} name={p.viewer.name} primary />}
        </div>
      </main>
    );
  }

  return (
    <main className={`${ui.page} gap-6 pt-24`}>
      <div className="flex flex-col gap-1">
        <p className="text-[15px] font-semibold text-accent-text">{p.tripName}</p>
        <h1 className="text-[40px] leading-[1.05] font-bold tracking-tight">{p.state === "pending" ? f(copy.pendingTitle, { name: p.pendingSeatName ?? "" }) : copy.whoAreYou}</h1>
      </div>
      {p.state === "pending" ? (
        <>
          <p className="text-[17px] text-muted">
            {f(copy.weTold, { organizer: p.organizer })}
          </p>
          <a href={`/u/${p.tripId}/${token}`} className={ui.secondary}>
            {copy.approved}
          </a>
          <details className="group mt-4">
            <summary className="cursor-pointer list-none text-center text-[15px] font-semibold text-accent-text">
              {copy.wrongName}
            </summary>
            <div className="pt-5">
              <SeatPicker tripId={p.tripId} token={token} seats={p.seats.filter((s) => s.firstName !== p.pendingSeatName?.split(" ")[0])} />
            </div>
          </details>
        </>
      ) : (
        <>
          <p className="text-[17px] text-muted">
            {rich(copy.organizes, { organizer: p.organizer, trip: <span className="font-semibold text-ink">{p.tripName}</span> })}
          </p>
          <SeatPicker tripId={p.tripId} token={token} seats={p.seats} />
          {p.viewer && (
            <div className="flex flex-col gap-1 pt-2">
              <p className={`${ui.hint} text-center`}>
                {f(copy.hasSessionGroup, { name: p.viewer.name, trip: p.viewer.tripName })}
              </p>
              <SwitchPerson tripId={p.tripId} token={token} name={p.viewer.name} />
            </div>
          )}
        </>
      )}
    </main>
  );
}
