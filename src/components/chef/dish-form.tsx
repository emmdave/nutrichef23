"use client";

import { useActionState, useRef, useState } from "react";
import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { deleteDish, saveDish, type DishFormState } from "@/lib/chef/actions";
import { DISH_CATEGORIES } from "@/lib/chef/core";
import type { Dish } from "@/lib/chef/server";
import { PHOTO_TYPES, extensionFor } from "@/lib/applications/core";
import { createClient } from "@/lib/supabase/client";
import { Banner } from "@/components/ui/banner";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { BottomActionBar } from "@/components/ui/top-bar";
import { FoodPhoto } from "@/components/customer/food-photo";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Add or edit a dish. The photo goes straight to public storage in the chef's own folder. */
export function DishForm({ dish, userId }: { dish: Dish | null; userId: string }) {
  const initial: DishFormState = {
    message: null,
    errors: {},
    values: dish
      ? {
          name: dish.name,
          description: dish.description ?? "",
          price: String(Math.round(dish.price)),
          category: dish.category ?? "",
          calories: dish.calories === null ? "" : String(dish.calories),
          prep_minutes: dish.prep_minutes === null ? "" : String(dish.prep_minutes),
          stock_quantity: dish.stock_quantity === null ? "" : String(dish.stock_quantity),
          is_available: dish.is_available ? "on" : "",
          image_url: dish.image_url ?? "",
        }
      : { is_available: "on" },
  };
  const [state, action, saving] = useActionState(saveDish.bind(null, dish?.id ?? null), initial);
  const v = state.values;
  const [photo, setPhoto] = useState(v.image_url ?? "");
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const categories = [...new Set([...DISH_CATEGORIES, ...(v.category ? [v.category] : [])])];

  async function upload(file: File) {
    setPhotoError(null);
    if (!PHOTO_TYPES.includes(file.type)) return setPhotoError("Choose a JPG, PNG or WebP photo.");
    if (file.size > MAX_PHOTO_BYTES) return setPhotoError("That photo is over 5 MB. Try a smaller one.");
    setUploading(true);
    try {
      const path = `${userId}/dishes/${crypto.randomUUID().replace(/-/g, "")}.${extensionFor(file.type)}`;
      const client = createClient();
      const { error } = await client.storage.from("public-media").upload(path, file, { contentType: file.type, upsert: false });
      if (error) return setPhotoError("The upload didn't finish. Check your connection and try again.");
      setPhoto(client.storage.from("public-media").getPublicUrl(path).data.publicUrl);
    } catch {
      setPhotoError("Something went wrong. Please try again.");
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-4 px-5 pb-32">
      <form action={action} id="dish-form" className="flex flex-col gap-4" noValidate>
        {state.message ? (
          <Banner tone="danger" role="alert">
            {state.message}
          </Banner>
        ) : null}

        <Card padding="lg" className="flex items-center gap-3.5">
          <FoodPhoto src={photo || null} alt="" seed={dish?.id ?? "new"} sizes="80px" className="size-20 shrink-0 rounded-[14px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-sm font-bold text-ink">Photo</p>
            <p className="text-xs text-muted">A clear, well-lit photo of the plated dish.</p>
            <div className="flex gap-2">
              <label className={buttonClasses({ variant: "secondary", size: "md", className: "cursor-pointer" })}>
                {uploading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
                {photo ? "Change photo" : "Add photo"}
                <input ref={input} type="file" accept={PHOTO_TYPES.join(",")} className="sr-only" disabled={uploading} onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
              </label>
              {photo ? (
                <Button variant="ghost" size="md" onClick={() => setPhoto("")}>
                  Remove
                </Button>
              ) : null}
            </div>
            {photoError ? (
              <p role="alert" className="text-xs font-semibold text-danger">
                {photoError}
              </p>
            ) : null}
          </div>
        </Card>
        <input type="hidden" name="image_url" value={photo} />

        <TextField label="Dish name" name="name" defaultValue={v.name} error={state.errors.name} maxLength={80} placeholder="Jollof rice & grilled chicken" required />
        <TextAreaField label="Description" hint="What's in it, portion size, how spicy." name="description" defaultValue={v.description} maxLength={300} />
        <TextField label="Price" name="price" defaultValue={v.price} error={state.errors.price} prefix="₦" inputMode="numeric" placeholder="4500" required />
        <SelectField label="Category" name="category" defaultValue={v.category ?? ""}>
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </SelectField>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Calories" name="calories" defaultValue={v.calories} error={state.errors.calories} suffix="kcal" inputMode="numeric" placeholder="620" />
          <TextField label="Prep time" name="prep_minutes" defaultValue={v.prep_minutes} error={state.errors.prep_minutes} suffix="min" inputMode="numeric" placeholder="25" />
        </div>
        <TextField
          label="How many can you make today?"
          hint="Leave empty if there's no limit. It goes down with each order."
          name="stock_quantity"
          defaultValue={v.stock_quantity}
          error={state.errors.stock_quantity}
          inputMode="numeric"
        />
        <Card padding="lg">
          <Switch name="is_available" label="Available today" description="Turn off when it's sold out." defaultChecked={v.is_available === "on"} />
        </Card>
      </form>

      {dish ? (
        <form action={deleteDish.bind(null, dish.id)}>
          <SubmitButton className={buttonClasses({ variant: "danger", block: true })}>
            <Trash2 className="size-4" aria-hidden />
            Delete dish
          </SubmitButton>
        </form>
      ) : null}

      <BottomActionBar>
        <SaveButton disabled={uploading || saving} busy={saving} label={dish ? "Save changes" : "Add dish"} />
      </BottomActionBar>
    </div>
  );
}

function SaveButton({ disabled, busy, label }: { disabled: boolean; busy: boolean; label: string }) {
  return (
    <button type="submit" form="dish-form" disabled={disabled} aria-busy={busy} className={buttonClasses({ size: "xl", block: true })}>
      {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
      {label}
    </button>
  );
}
