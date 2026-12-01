import Link from "next/link";
import { redirect } from "next/navigation";
import { currentPrincipal } from "@/composition/auth";
import { getContainer } from "@/composition/server";
import { TripId } from "@/shared-kernel/ids";
import { ui } from "@/app/ui/styles";
import { getI18n } from "@/app/i18n/server";
import { rich } from "@/app/i18n/rich";
import { JoinButton } from "./join-button";

/** Depends on the token and the session, so it blocks on purpose. */
export const instant = false;

/** Personal link (spec 6.1): opens even in WhatsApp's in-app browser, no account needed. */
export default async function Unirse({ params }: { params: Promise<{ tripId: string; token: string }> }) {
  const { tripId, token } = await params;
  const principal = await currentPrincipal();
  const c = await getContainer();
  const preview = await c.membership.previewInvite(TripId(tripId), token, principal?.id ?? null);
  const { t, f } = await getI18n();
  const copy = t.join;

  if (!preview.ok) {
    return (
      <Shell>
        <h1 className="text-3xl font-bold tracking-tight">{copy.deadLink}</h1>
        <p className="text-[17px] text-muted">{copy.askNew}</p>
      </Shell>
    );
  }
  const p = preview.value;
  if (p.state === "mine") redirect(`/t/${p.tripId}`);

  return (
    <Shell>
      <div className="flex flex-col gap-1">
        <p className="text-[15px] font-semibold text-accent-text">{p.tripName}</p>
        <h1 className="text-[40px] leading-[1.05] font-bold tracking-tight">{f(copy.hello, { name: p.seatName })}</h1>
      </div>
      {p.state === "open" && (
        <>
          <p className="text-[17px] text-muted">
            {rich(copy.added, { organizer: p.organizer, trip: <span className="font-semibold text-ink">{p.tripName}</span>, n: p.people })}
          </p>
          <div className="mt-auto flex flex-col gap-4 pt-10">
            <JoinButton tripId={p.tripId} token={token} seatName={p.seatName} viewer={p.viewer} />
            <p className={`${ui.hint} text-center`}>{copy.noAccount}</p>
          </div>
        </>
      )}
      {p.state === "recover" && (
        <>
          <p className="text-[17px] text-muted">
            {rich(copy.resent, { organizer: p.organizer, trip: <span className="font-semibold text-ink">{p.tripName}</span> })}
          </p>
          <div className="mt-auto flex flex-col gap-4 pt-10">
            <JoinButton tripId={p.tripId} token={token} seatName={p.seatName} viewer={p.viewer} />
            <p className={`${ui.hint} text-center`}>{copy.unchanged}</p>
          </div>
        </>
      )}
      {p.state === "taken" && (
        <p className="text-[17px] text-muted">
          {f(copy.taken, { organizer: p.organizer })}
        </p>
      )}
      {p.state === "member" && (
        <>
          <p className="text-[17px] text-muted">
            {rich(copy.alreadyAs, { name: <span className="font-semibold text-ink">{p.viewer?.name ?? copy.someoneElse}</span> })}
          </p>
          <div className="mt-auto flex flex-col gap-3 pt-10">
            <Link href={`/t/${p.tripId}`} className={ui.primary}>
              {copy.goToTrip}
            </Link>
            <JoinButton tripId={p.tripId} token={token} seatName={p.seatName} viewer={p.viewer} onlySwitch />
          </div>
        </>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className={`${ui.page} gap-5 pt-24`}>{children}</main>;
}
