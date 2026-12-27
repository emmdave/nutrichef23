"use client";

import { useState } from "react";
import { Chip, ChipRow } from "@/components/ui/chip";
import { CodeInput } from "@/components/ui/code-input";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { SegmentedControl, UnderlineTabs } from "@/components/ui/tabs";

// Client-side demos for the components that hold state. Screens will own this state themselves.
export function InteractiveDemos() {
  const [seg, setSeg] = useState<"new" | "preparing" | "ready" | "done">("preparing");
  const [tab, setTab] = useState<"menu" | "about" | "reviews">("menu");
  const [goal, setGoal] = useState("Weight loss");
  const [qty, setQty] = useState(1);
  const [otp, setOtp] = useState("391");
  const [drop, setDrop] = useState("47");

  return (
    <div className="flex flex-col gap-5">
      <SegmentedControl
        label="Order status"
        value={seg}
        onChange={setSeg}
        items={[
          { value: "new", label: "New", count: 1 },
          { value: "preparing", label: "Preparing", count: 2 },
          { value: "ready", label: "Ready", count: 1 },
          { value: "done", label: "Done" },
        ]}
      />
      <UnderlineTabs
        label="Chef storefront"
        value={tab}
        onChange={setTab}
        items={[
          { value: "menu", label: "Menu" },
          { value: "about", label: "About" },
          { value: "reviews", label: "Reviews" },
        ]}
      />
      <ChipRow label="Dietitian focus">
        {["Weight loss", "Diabetes care", "Pregnancy", "Sports"].map((g) => (
          <Chip key={g} selected={goal === g} onClick={() => setGoal(g)}>
            {g}
          </Chip>
        ))}
      </ChipRow>
      <ChipRow label="Menu category">
        {["All · 8", "Rice dishes", "Soups & swallow", "Breakfast"].map((g, i) => (
          <Chip key={g} selected={i === 0} selectedTone="dark">
            {g}
          </Chip>
        ))}
      </ChipRow>
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Jollof rice &amp; grilled chicken</span>
        <QuantityStepper label="Jollof rice & grilled chicken" value={qty} onChange={setQty} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-bold">Enter the 6-digit code we sent</span>
        <CodeInput length={6} label="Sign-in code" value={otp} onChange={setOtp} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-bold">Enter the customer&apos;s 4-digit code</span>
        <CodeInput length={4} label="Delivery code" value={drop} onChange={setDrop} />
      </div>
    </div>
  );
}
