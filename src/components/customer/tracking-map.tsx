import { cn } from "@/lib/cn";

// The route is drawn as one curve from the kitchen (bottom left) to the customer (top right).
const P0 = { x: 70, y: 268 };
const P1 = { x: 130, y: 110 };
const P2 = { x: 240, y: 160 };
const P3 = { x: 310, y: 58 };

function pointAt(t: number) {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * P0.x + b * P1.x + c * P2.x + d * P3.x, y: a * P0.y + b * P1.y + c * P2.y + d * P3.y };
}

/**
 * The map at the top of the tracking screen (canvas: "Order tracking"). A drawing, not a real map:
 * kitchen, customer and the rider placed along the route by how far they've come. "Map view" opens
 * the real position in Google Maps when the rider shares one.
 */
export function TrackingMap({ progress, showRider, className }: { progress: number; showRider: boolean; className?: string }) {
  const rider = pointAt(Math.min(1, Math.max(0, progress)));
  return (
    <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMid slice" className={cn("block h-full w-full bg-map", className)} aria-hidden>
      <g className="fill-map-road">
        <rect x="86" y="0" width="10" height="300" />
        <rect x="246" y="0" width="10" height="300" />
        <rect x="0" y="84" width="390" height="10" />
        <rect x="0" y="214" width="390" height="10" />
      </g>
      <path
        d={`M${P0.x},${P0.y} C${P1.x},${P1.y} ${P2.x},${P2.y} ${P3.x},${P3.y}`}
        fill="none"
        className="stroke-primary"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="0.1 10"
      />
      <circle cx={P0.x} cy={P0.y} r="9" className="fill-ink" />
      <circle cx={P3.x} cy={P3.y} r="9" className="fill-orange" />
      {showRider ? (
        <g>
          <circle cx={rider.x} cy={rider.y} r="26" className="fill-primary/20" />
          <circle cx={rider.x} cy={rider.y} r="16" className="fill-primary" />
        </g>
      ) : null}
    </svg>
  );
}
