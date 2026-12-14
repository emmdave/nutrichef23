"use client";

import { useState, type FormEvent } from "react";
import { Plus, Stethoscope, X } from "lucide-react";
import { GOALS, MAX_AVOIDED, cleanAvoided, needsDietitian, type GoalId } from "@/lib/onboarding/core";
import { Banner } from "@/components/ui/banner";
import { Chip } from "@/components/ui/chip";

/**
 * Goal chips ("What's your goal? Pick any"). Picked goals are sent as hidden `goals` inputs.
 * Picking a health-condition goal shows the dietitian note: the app and Nutri don't advise on
 * conditions, a licensed dietitian does.
 */
export function GoalPicker({ options, initial }: { options: readonly GoalId[]; initial: readonly GoalId[] }) {
  const [picked, setPicked] = useState<GoalId[]>([...initial]);
  const toggle = (id: GoalId) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-[17px] font-extrabold text-ink">
        What&apos;s your goal? <span className="text-[13px] font-semibold text-muted">Pick any</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {GOALS.filter((g) => options.includes(g.id)).map((g) => (
          <Chip key={g.id} size="lg" selected={picked.includes(g.id)} onClick={() => toggle(g.id)}>
            {g.label}
          </Chip>
        ))}
      </div>
      {picked.map((id) => (
        <input key={id} type="hidden" name="goals" value={id} />
      ))}
      {needsDietitian(picked) ? <DietitianNote /> : null}
    </fieldset>
  );
}

export function DietitianNote() {
  return (
    <Banner tone="info" icon={<Stethoscope />} href="/dietitians" title="A dietitian can help with this.">
      For blood sugar or heart health, a licensed dietitian should guide your meals. NutriChef and Nutri don&apos;t give
      medical advice. Book a dietitian here.
    </Banner>
  );
}

/** "Anything you don't eat?" chips, with an optional box to add your own (Profile only). */
export function AvoidPicker({
  options,
  initial,
  allowCustom = false,
  legend = "Anything you don't eat?",
}: {
  options: readonly string[];
  initial: readonly string[];
  allowCustom?: boolean;
  legend?: string;
}) {
  const [picked, setPicked] = useState<string[]>([...initial]);
  const [custom, setCustom] = useState("");
  const shown = [...options, ...picked.filter((p) => !options.includes(p))];
  const toggle = (food: string) => setPicked((p) => (p.includes(food) ? p.filter((x) => x !== food) : [...p, food]));

  function add(event?: FormEvent) {
    event?.preventDefault();
    const next = cleanAvoided([...picked, custom]);
    setPicked(next);
    setCustom("");
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-[17px] font-extrabold text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {shown.map((food) => (
          <Chip
            key={food}
            size="lg"
            selected={picked.includes(food)}
            onClick={() => toggle(food)}
            icon={!options.includes(food) ? <X className="size-3.5" aria-hidden /> : undefined}
          >
            {food}
          </Chip>
        ))}
      </div>
      {allowCustom && picked.length < MAX_AVOIDED ? (
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="avoid-custom">
            Add another food
          </label>
          <input
            id="avoid-custom"
            value={custom}
            maxLength={30}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") add(e);
            }}
            placeholder="Add another, e.g. Okra"
            className="min-h-11 min-w-0 flex-1 rounded-input border border-border bg-card px-3.5 text-[15px] text-ink outline-none placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="button"
            onClick={() => add()}
            disabled={!custom.trim()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-input border border-border bg-card px-3.5 text-sm font-semibold text-primary outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden />
            Add
          </button>
        </div>
      ) : null}
      {picked.map((food) => (
        <input key={food} type="hidden" name="avoid" value={food} />
      ))}
    </fieldset>
  );
}
