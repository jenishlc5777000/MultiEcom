"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Records each storefront page view for Admin → Visitors (anonymous, first-party). */
export function PageTracker() {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => {
    if (!pathname) return;
    const params = new URLSearchParams(window.location.search);
    const body = JSON.stringify({
      path: pathname,
      // The outside referrer only matters for the first page of a visit.
      referrer: first.current ? document.referrer : "",
      utmSource: first.current ? params.get("utm_source") ?? "" : "",
      utmCampaign: first.current ? params.get("utm_campaign") ?? "" : "",
    });
    first.current = false;
    fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }, [pathname]);
  return null;
}
