export const SCREENS = ["welcome", "ask", "no-goals", "scan", "scan-empty", "plan", "plan-week", "plan-empty", "condition", "limit"] as const;
export type Screen = (typeof SCREENS)[number];
