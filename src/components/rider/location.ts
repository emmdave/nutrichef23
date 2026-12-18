"use client";

import type { Position } from "@/lib/rider/actions";

/**
 * The phone's position, or null when the rider said no, the phone has no fix within `timeoutMs`,
 * or the browser has no location. Never throws: the app works without it, just with less precise
 * offers and no live position for the customer.
 */
export function currentPosition(timeoutMs = 6000): Promise<Position> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
    );
  });
}
