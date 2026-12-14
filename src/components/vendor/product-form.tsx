"use client";

import { useActionState } from "react";
import Link from "next/link";
import { LoaderCircle, Trash2 } from "lucide-react";
import { deleteProduct, saveProduct, type ProductFormState } from "@/lib/vendor/actions";
import { BLEND_CATEGORIES, formatAmount } from "@/lib/fruit-and-blend/core";
import type { Ingredient, Product } from "@/lib/vendor/server";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { BottomActionBar } from "@/components/ui/top-bar";

/**
 * Add or edit a blend or bowl, with how much of each ingredient one of it uses. A linked
 * ingredient hides the product when it runs short, and each order takes from it.
 */
export function ProductForm({ product, ingredients }: { product: Product | null; ingredients: Ingredient[] }) {
  const values: Record<string, string> = product
    ? {
        name: product.name,
        description: product.description ?? "",
        price: String(Math.round(product.price)),
        category: product.category ?? "",
        calories: product.calories === null ? "" : String(product.calories),
        prep_minutes: product.prepMinutes === null ? "" : String(product.prepMinutes),
        is_available: product.isAvailable ? "on" : "",
      }
    : { is_available: "on", category: "Smoothies" };
  for (const r of product?.recipe ?? []) values[`use_${r.ingredientId}`] = formatAmount(r.amount);
  const [state, action, saving] = useActionState<ProductFormState, FormData>(saveProduct.bind(null, product?.id ?? null), { message: null, errors: {}, values });
  const v = state.values;
  const e = state.errors;
  const categories = [...new Set([...BLEND_CATEGORIES, ...(v.category ? [v.category] : [])])];

  return (
    <div className="flex flex-col gap-4 px-5 pb-32">
      <form action={action} id="product-form" className="flex flex-col gap-4" noValidate>
        {state.message ? (
          <Banner tone="danger" role="alert">
            {state.message}
          </Banner>
        ) : null}
        <TextField label="Name" name="name" defaultValue={v.name} error={e.name} maxLength={80} placeholder="Tropical green" required />
        <TextAreaField label="Description" hint="What's in it and the cup size." name="description" defaultValue={v.description} maxLength={300} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Price" name="price" defaultValue={v.price} error={e.price} prefix="₦" inputMode="numeric" placeholder="2500" required />
          <SelectField label="Category" name="category" defaultValue={v.category ?? ""}>
            <option value="">No category</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Calories" name="calories" defaultValue={v.calories} error={e.calories} suffix="kcal" inputMode="numeric" placeholder="240" />
          <TextField label="Prep time" name="prep_minutes" defaultValue={v.prep_minutes} error={e.prep_minutes} suffix="min" inputMode="numeric" placeholder="10" />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[13px] font-bold text-ink">What one uses</legend>
          <p className="text-xs text-muted">Leave empty for ingredients it doesn&apos;t use. It hides by itself when one runs short.</p>
          {e.recipe ? (
            <p role="alert" className="text-xs font-semibold text-danger">
              {e.recipe}
            </p>
          ) : null}
          {ingredients.length ? (
            <Card padding="none" className="divide-y divide-border">
              {ingredients.map((i) => (
                <div key={i.id} className="px-3.5 py-2.5">
                  <TextField label={i.name} name={`use_${i.id}`} defaultValue={v[`use_${i.id}`]} suffix={i.unit} inputMode="decimal" placeholder="0" />
                </div>
              ))}
            </Card>
          ) : (
            <p className="text-sm text-muted">
              <Link href="/vendor/products/ingredients/new" className="font-bold text-primary underline-offset-2 hover:underline">
                Add your ingredients
              </Link>{" "}
              first to link them here.
            </p>
          )}
        </fieldset>

        <Card padding="lg">
          <Switch name="is_available" label="Available today" description="Turn off when you aren't making it today." defaultChecked={v.is_available === "on"} />
        </Card>
      </form>

      {product ? (
        <form action={deleteProduct.bind(null, product.id)}>
          <SubmitButton className={buttonClasses({ variant: "danger", block: true })}>
            <Trash2 className="size-4" aria-hidden />
            Delete product
          </SubmitButton>
        </form>
      ) : null}

      <BottomActionBar>
        <button type="submit" form="product-form" disabled={saving} aria-busy={saving} className={buttonClasses({ size: "xl", block: true })}>
          {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {product ? "Save changes" : "Add product"}
        </button>
      </BottomActionBar>
    </div>
  );
}
