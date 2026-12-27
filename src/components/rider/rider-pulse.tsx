"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { pulse, type Position } from "@/lib/rider/actions";

/**
 * While the rider is online (or on a trip): every `seconds`, tell the server the rider is still here
 * with the latest position, then re-read the page so a new offer or a change to the trip shows up.
 * Pauses while the app is in the background; runs straight away when the rider comes back.
 */
export function RiderPulse({ seconds = 8, shareLocation = true }: { seconds?: number; shareLocation?: boolean }) {
  const router = useRouter();
  const position = useRef<Position>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!shareLocation || typeof navigator === "undefined" || !navigator.geolocation) return;
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        position.current = { lat: p.coords.latitude, lng: p.coords.longitude };
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [shareLocation]);

  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== "visible" || busy.current) return;
      busy.current = true;
      try {
        await pulse(position.current);
      } catch {
        // Offline for a moment: try again next tick.
      } finally {
        busy.current = false;
      }
      router.refresh();
    };
    tick();
    const timer = window.setInterval(tick, seconds * 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router, seconds]);

  return null;
}
