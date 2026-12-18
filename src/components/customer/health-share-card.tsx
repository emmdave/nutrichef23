"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { setHealthSharing } from "@/lib/messages/actions";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";

/**
 * The patient decides whether this dietitian may see their health goals (Profile · Health goals).
 * Off until they turn it on. NutriChef staff never see them either way.
 */
export function HealthShareCard({ dietitianUserId, dietitianName, sharing }: { dietitianUserId: string; dietitianName: string; sharing: boolean }) {
  const [value, setValue] = useOptimistic(sharing);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <Card padding="lg" className="flex flex-col gap-2">
      <Switch
        label={`Share my health goals with ${dietitianName}`}
        description={value ? "They can see your goals, foods you avoid and body details." : "Off. Only you can see them."}
        checked={value}
        onChange={(e) => {
          const next = e.target.checked;
          setError(null);
          start(async () => {
            setValue(next);
            const r = await setHealthSharing(dietitianUserId, next);
            if (!r.ok) setError(r.message);
          });
        }}
      />
      <p className="text-xs text-muted">
        NutriChef staff never see them.{" "}
        <Link href="/profile/health" className="font-semibold text-primary underline-offset-2 hover:underline">
          Edit your health goals
        </Link>
      </p>
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
