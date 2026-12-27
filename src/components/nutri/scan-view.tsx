"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Plus, SendHorizontal, Trash2 } from "lucide-react";
import { MAX_NOTE, MAX_QUESTION, PHOTO_MAX_SIDE, percentOfTarget, scanTotals, type ScanItem } from "@/lib/nutri/core";
import type { FoodScan } from "@/lib/nutri/server";
import { askNutri, fixScanItems, logScan, scanFood } from "@/lib/nutri/actions";
import { cn } from "@/lib/cn";
import { Banner } from "@/components/ui/banner";
import { Button, buttonClasses } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress";
import { Disclaimer, MyBubble, NutriBubble, TurnsLine } from "./parts";

type Result = { ok: true } | { ok: false; message: string };
export type ScanActions = {
  scan: (form: FormData) => Promise<{ ok: true; scanId: string } | { ok: true; scanId: null; message: string } | { ok: false; message: string }>;
  log: (id: string, logged: boolean) => Promise<Result>;
  fix: (id: string, items: ScanItem[]) => Promise<Result>;
  ask: (question: string) => Promise<Result>;
};
const serverActions: ScanActions = { scan: scanFood, log: logScan, fix: fixScanItems, ask: askNutri };

/** Shrink a photo to a JPEG no wider or taller than PHOTO_MAX_SIDE (also turns iPhone HEIC into JPEG where the browser can read it). */
async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("unreadable"));
      el.src = url;
    });
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("unreadable"))), "image/jpeg", 0.82));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Calorie scan (canvas: Nutri food photo scan): send a photo, see the estimate, log or fix it. */
export function ScanView({
  scan,
  recent,
  loggedToday,
  target,
  turnsLine,
  canAsk,
  actions = serverActions,
}: {
  scan: FoodScan | null;
  recent: FoodScan[];
  loggedToday: number;
  target: number | null;
  turnsLine: string | null;
  canAsk: boolean;
  actions?: ScanActions;
}) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [follow, setFollow] = useState("");

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function choose(file: File | undefined) {
    if (!file || busy) return;
    setError(null);
    setNotice(null);
    setPreview(URL.createObjectURL(file));
    start(async () => {
      let blob: Blob;
      try {
        blob = await shrinkPhoto(file);
      } catch {
        setError("We couldn't open that photo. Please try a JPG or PNG photo.");
        setPreview(null);
        return;
      }
      const form = new FormData();
      form.set("photo", new File([blob], "food.jpg", { type: "image/jpeg" }));
      form.set("note", note.trim());
      const result = await actions.scan(form);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (result.scanId === null) {
        setNotice(result.message);
        return;
      }
      setNote("");
      router.replace(`/nutri/scan?id=${result.scanId}`, { scroll: false });
    });
  }

  function askFollowUp() {
    const q = follow.trim();
    if (!q || busy) return;
    setError(null);
    start(async () => {
      const result = await actions.ask(q);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setFollow("");
      router.push("/nutri");
    });
  }

  const showPhoto = busy && preview;
  const pct = percentOfTarget(loggedToday, target);

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-3 px-4 pt-4 pb-5">
        {!scan && !busy ? (
          <NutriBubble>Send me a photo of your meal and I&apos;ll estimate the calories, item by item. Photos aren&apos;t kept: I only use them for the estimate.</NutriBubble>
        ) : null}

        {showPhoto ? (
          <div className="flex w-[62%] flex-col gap-1.5 self-end">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen photo (blob: URL) */}
            <img src={preview} alt="Your food photo" className="h-[120px] w-full rounded-[18px_18px_6px_18px] object-cover" />
            <MyBubble>{note.trim() || "How many calories is this?"}</MyBubble>
          </div>
        ) : scan ? (
          <MyBubble>{scan.edited ? "My food photo (I fixed the items)" : "How many calories is this?"}</MyBubble>
        ) : null}

        {busy && preview ? (
          <NutriBubble className="text-muted">
            <span role="status">Looking at your food…</span>
          </NutriBubble>
        ) : scan ? (
          <ScanCard key={scan.id + scan.totalCalories} scan={scan} target={target} actions={actions} onError={setError} />
        ) : null}

        {notice ? <NutriBubble>{notice}</NutriBubble> : null}

        {!busy ? (
          <div className="flex flex-col gap-2 rounded-card-lg border border-border bg-card p-3.5">
            <label htmlFor="scan-note" className="text-[13px] font-bold text-ink">
              {scan ? "Scan another meal" : "Your photo"}
            </label>
            <input
              id="scan-note"
              value={note}
              maxLength={MAX_NOTE}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note, e.g. 'half portion of rice'"
              className="min-h-11 rounded-input border border-border bg-background px-3.5 text-sm text-ink outline-none placeholder:text-muted focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            />
            <Button type="button" variant="primary" size="md" block disabled={!canAsk} icon={<ImagePlus className="size-4" aria-hidden />} onClick={() => picker.current?.click()}>
              Take or choose a photo
            </Button>
          </div>
        ) : null}

        <section aria-labelledby="today-log" className="flex flex-col gap-2 rounded-card-lg border border-border bg-card p-3.5">
          <div className="flex items-baseline justify-between">
            <h2 id="today-log" className="text-[12px] font-bold tracking-[0.04em] text-muted uppercase">
              Logged today
            </h2>
            <span className="text-base font-extrabold">
              {loggedToday.toLocaleString("en-NG")} kcal{target ? <span className="text-xs font-semibold text-muted"> of {target.toLocaleString("en-NG")}</span> : null}
            </span>
          </div>
          {pct !== null ? <ProgressBar value={Math.min(pct, 100)} label="Share of your daily target" tone={pct > 100 ? "danger" : "orange"} /> : null}
          {recent.length ? (
            <ul className="flex flex-col">
              {recent.slice(0, 6).map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/nutri/scan?id=${s.id}`}
                    className={cn("flex items-center justify-between gap-2 border-t border-[#F0EEE9] py-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary", s.id === scan?.id && "font-bold")}
                  >
                    <span className="min-w-0 flex-1 truncate">{s.items.map((i) => i.name).join(", ") || "Meal"}</span>
                    <span className="shrink-0 text-muted">{s.loggedAt ? "Logged" : "Not logged"}</span>
                    <b className="w-16 shrink-0 text-right">≈ {s.totalCalories}</b>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">Meals you log show here.</p>
          )}
        </section>
      </div>

      <div className="sticky bottom-0 flex flex-col gap-2 border-t border-border bg-card px-3.5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
        <input
          ref={picker}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            askFollowUp();
          }}
        >
          <button
            type="button"
            onClick={() => picker.current?.click()}
            disabled={!canAsk || busy}
            aria-label="Send a food photo"
            title="Send a food photo"
            className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-sunken text-ink outline-none hover:bg-border focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <Camera className="size-5" aria-hidden />
          </button>
          <label htmlFor="scan-follow" className="sr-only">
            Ask a follow-up
          </label>
          <input
            id="scan-follow"
            value={follow}
            maxLength={MAX_QUESTION}
            disabled={!canAsk}
            onChange={(e) => setFollow(e.target.value)}
            placeholder="Ask a follow-up"
            className="min-h-11 min-w-0 flex-1 rounded-[14px] border border-border bg-background px-3.5 text-sm text-ink outline-none placeholder:text-muted focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!canAsk || !follow.trim() || busy}
            aria-label="Send"
            title="Send"
            className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-primary text-white outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <SendHorizontal className="size-5" aria-hidden />
          </button>
        </form>
        <TurnsLine text={turnsLine} />
        <Disclaimer />
      </div>
    </div>
  );
}

function ScanCard({ scan, target, actions, onError }: { scan: FoodScan; target: number | null; actions: ScanActions; onError: (m: string | null) => void }) {
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState<ScanItem[]>(scan.items);
  const [saving, start] = useTransition();
  const pct = percentOfTarget(scan.totalCalories, target);

  function run(fn: () => Promise<Result>, after?: () => void) {
    onError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) onError(r.message);
      else after?.();
    });
  }

  if (editing) {
    const total = scanTotals(items).calories;
    return (
      <NutriBubble wide className="flex flex-col gap-2.5">
        <span className="font-bold">Fix the items</span>
        <ul className="flex flex-col gap-2">
          {items.map((it, i) => (
            <li key={i} className="flex items-end gap-2">
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-semibold text-muted">
                Item
                <input
                  value={it.name}
                  maxLength={60}
                  onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  className="min-h-10 rounded-input border border-border bg-background px-3 text-sm font-normal text-ink outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                />
              </label>
              <label className="flex w-20 flex-col gap-1 text-[11px] font-semibold text-muted">
                kcal
                <input
                  inputMode="numeric"
                  value={it.calories ? String(it.calories) : ""}
                  onChange={(e) => {
                    const v = Number(e.target.value.replace(/\D/g, "").slice(0, 4)) || 0;
                    setItems(items.map((x, j) => (j === i ? { ...x, calories: v } : x)));
                  }}
                  className="min-h-10 rounded-input border border-border bg-background px-3 text-sm font-normal text-ink outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                />
              </label>
              <button
                type="button"
                onClick={() => setItems(items.filter((_, j) => j !== i))}
                aria-label={`Remove ${it.name || "item"}`}
                title="Remove"
                className="flex size-10 shrink-0 items-center justify-center rounded-input border border-border text-danger outline-none hover:bg-danger-soft focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setItems([...items, { name: "", portion: "", calories: 0, protein: 0, carbs: 0, fat: 0 }])}
          className="flex items-center gap-1.5 self-start text-[13px] font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Plus className="size-4" aria-hidden /> Add an item
        </button>
        <p className="text-[13px]">
          Total <b>≈ {total.toLocaleString("en-NG")} kcal</b>
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="primary" size="md" className="flex-1" loading={saving} onClick={() => run(() => actions.fix(scan.id, items), () => setEditing(false))}>
            Save and log
          </Button>
          <Button type="button" variant="secondary" size="md" className="flex-1" onClick={() => { setItems(scan.items); setEditing(false); }}>
            Cancel
          </Button>
        </div>
      </NutriBubble>
    );
  }

  return (
    <NutriBubble wide className="flex flex-col gap-2.5 p-3.5">
      {scan.description ? <span>{scan.description}</span> : null}
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-bold tracking-[0.04em] text-muted uppercase">{scan.edited ? "Your numbers" : "Estimate"}</span>
        <span className="text-[22px] font-extrabold">≈ {scan.totalCalories.toLocaleString("en-NG")} kcal</span>
      </div>
      <ul>
        {scan.items.map((it, i) => (
          <li key={i} className="flex items-baseline justify-between gap-2.5 border-t border-[#F0EEE9] py-2 text-[13px]">
            <span>
              {it.name}
              {it.portion ? <small className="block text-[11px] font-medium text-muted">{it.portion}</small> : null}
            </span>
            <b>≈ {it.calories}</b>
          </li>
        ))}
      </ul>
      {pct !== null ? (
        <div className="flex flex-col gap-1.5">
          <ProgressBar value={Math.min(pct, 100)} label="Share of your daily target" tone="orange" />
          <span className="text-xs text-muted">About {pct}% of your daily target</span>
        </div>
      ) : null}
      {scan.confidence === "low" && !scan.edited ? (
        <p className="rounded-input bg-orange-soft px-3 py-2.5 text-[13px] leading-[1.45] text-attention-ink">I&apos;m not sure about the portions in this photo. Check the items and fix them if needed.</p>
      ) : null}
      {scan.tip ? <p className="rounded-input bg-mint px-3 py-2.5 text-[13px] leading-[1.45] text-[#0F4A31]">{scan.tip}</p> : null}
      <div className="flex gap-2">
        {scan.loggedAt ? (
          <Button type="button" variant="secondary" size="md" className="flex-1" loading={saving} onClick={() => run(() => actions.log(scan.id, false))}>
            Remove from log
          </Button>
        ) : (
          <Button type="button" variant="primary" size="md" className="flex-1" loading={saving} onClick={() => run(() => actions.log(scan.id, true))}>
            Log this meal
          </Button>
        )}
        <button type="button" onClick={() => setEditing(true)} className={buttonClasses({ variant: "secondary", size: "md", className: "flex-1" })}>
          Fix the items
        </button>
      </div>
      {scan.loggedAt ? <p className="text-xs font-semibold text-primary">Logged for today</p> : null}
      <span className="text-[11px] text-muted">Estimated from your photo. Portions and cooking oil can change the real number.</span>
    </NutriBubble>
  );
}
