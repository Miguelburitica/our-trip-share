import { NuevoGastoView } from "./view";

export default async function NuevoGasto({ params }: { params: Promise<{ tripId: string }> }) {
  return <NuevoGastoView tripId={(await params).tripId} />;
}
