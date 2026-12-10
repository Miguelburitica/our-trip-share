import { Suspense } from "react";
import { NuevoGastoView } from "../../nuevo/view";

/**
 * Quick add opened from another trip screen: rendered over that screen, so on the Mac it is a side
 * panel with the screen still behind it. A direct load of /nuevo uses the page itself.
 */
export default function NuevoGastoPanel({ params }: { params: Promise<{ tripId: string }> }) {
  return (
    <Suspense fallback={null}>
      <Panel params={params} />
    </Suspense>
  );
}

async function Panel({ params }: { params: Promise<{ tripId: string }> }) {
  return <NuevoGastoView tripId={(await params).tripId} overlay />;
}
