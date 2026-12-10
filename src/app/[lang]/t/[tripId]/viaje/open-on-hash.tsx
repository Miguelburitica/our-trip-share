"use client";

import { useEffect } from "react";

/**
 * Opens the "Más…" `<details>` when the URL points inside it (Cuentas › "Cambiar" links to
 * `viaje#pagos`), then scrolls there: a closed `<details>` hides its anchors. `openWhenWide` also
 * opens it on the Mac.
 */
export function OpenOnHash({ detailsId, openWhenWide = false }: { detailsId: string; openWhenWide?: boolean }) {
  useEffect(() => {
    // On the Mac (≥1024px) there is room, so it starts open.
    const details = document.getElementById(detailsId);
    if (openWhenWide && details instanceof HTMLDetailsElement && window.matchMedia("(min-width: 1024px)").matches) details.open = true;
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      const details = document.getElementById(detailsId);
      if (!target || !(details instanceof HTMLDetailsElement) || !details.contains(target)) return;
      details.open = true;
      target.scrollIntoView({ block: "start" });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [detailsId, openWhenWide]);
  return null;
}
