"use client";

import { useEffect } from "react";

/**
 * Opens the "Más…" `<details>` when the URL points inside it (Cuentas › "Cambiar" links to
 * `viaje#pagos`), then scrolls there: a closed `<details>` hides its anchors.
 */
export function OpenOnHash({ detailsId }: { detailsId: string }) {
  useEffect(() => {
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
  }, [detailsId]);
  return null;
}
