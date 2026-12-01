"use client";

import { useT } from "@/components/labels-provider";
import type { LabelKey } from "@/lib/labels";
import { ChevronDown, Loader2, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { cn } from "@/lib/utils";

export type FilterValues = { availability?: string; min?: string; max?: string; sort?: string; cat?: string; pattern?: string };
type CategoryOption = { slug: string; name: string; depth: 0 | 1 };

const SORT_LABELS: Record<string, LabelKey> = {
  relevance: "list.sortBest",
  new: "list.sortNew",
  "price-asc": "list.sortPriceAsc",
  "price-desc": "list.sortPriceDesc",
  rating: "list.sortRated",
};

/**
 * Filter + sort for product lists. Results stay shareable links (?sort=…), but
 * changing a filter updates the list in place: no full page reload, no jump to
 * the top. On phones the filters fold into a small "Filter & sort" button.
 */
export function ProductFilters({
  action,
  values,
  hidden = {},
  layout = "bar",
  show = { availability: true, price: true, sort: true },
  sorts = ["new", "price-asc", "price-desc", "rating"],
  categories,
  patterns,
}: {
  action: string;
  values: FilterValues;
  /** Extra params to keep (e.g. the search query). */
  hidden?: Record<string, string>;
  layout?: "bar" | "sidebar";
  show?: { availability?: boolean; price?: boolean; sort?: boolean };
  sorts?: string[];
  categories?: CategoryOption[];
  /** Pattern choices (from the products' pattern names); hidden when empty. */
  patterns?: string[];
}) {
  const t = useT();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  /** Build ?a=b from the form (empty values and the page number are left out) and update the list in place. */
  const apply = () => {
    if (!form.current) return;
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(form.current)) if (typeof v === "string" && v.trim() !== "") params.set(k, v.trim());
    startTransition(() => router.push(`${action}${params.size ? `?${params}` : ""}`, { scroll: false }));
  };
  const activeCount = [values.availability, values.min || values.max, values.cat, values.pattern].filter(Boolean).length;
  const active = activeCount > 0;
  const clearHref = `${action}${Object.keys(hidden).length ? `?${new URLSearchParams(hidden)}` : ""}`;
  const field = "min-h-10 w-full rounded-md border border-line bg-paper px-3 text-sm focus:border-ink focus:outline-none";
  const sidebar = layout === "sidebar";

  return (
    <div className={cn(sidebar ? "lg:rounded-lg lg:border lg:border-line lg:bg-paper/60 lg:p-5" : "w-full lg:w-auto")}>
      {/* Phones / tablets: one small button; the filters open under it. */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex min-h-10 items-center gap-2 rounded-pill border border-line bg-paper px-4 text-sm font-medium lg:hidden"
      >
        <SlidersHorizontal className="size-4" aria-hidden />
        Filter &amp; sort
        {active && <span className="rounded-full bg-ink px-1.5 text-[11px] leading-5 text-canvas">{activeCount}</span>}
        <ChevronDown className={cn("size-4 text-muted transition-transform", open && "rotate-180")} aria-hidden />
      </button>

      <form
        // Fresh fields when the URL's filters change (e.g. after "Clear").
        key={JSON.stringify(values)}
        ref={form}
        action={action}
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
        aria-label="Filter products"
        aria-busy={pending}
        className={cn(
          open ? "mt-3 rounded-lg border border-line bg-paper/80 p-4 lg:mt-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0" : "hidden",
          sidebar ? "space-y-4 lg:block lg:space-y-5" : "flex-wrap items-end gap-3 lg:flex",
          open && !sidebar && "flex",
          pending && "opacity-70",
        )}
      >
        {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        {sidebar && (
          <p className="hidden items-center gap-2 text-sm font-semibold lg:flex"><SlidersHorizontal className="size-4" aria-hidden /> Filter</p>
        )}

        {categories && categories.length > 0 && (
          <label className={cn("block space-y-1.5", !sidebar && "min-w-40")}>
            <span className="text-xs font-medium text-muted">{t("list.filterCategory")}</span>
            <select name="cat" defaultValue={values.cat ?? ""} onChange={apply} className={field}>
              <option value="">{t("nav.allCategories")}</option>
              {categories.map((c) => <option key={c.slug} value={c.slug}>{c.depth ? `  ↳ ${c.name}` : c.name}</option>)}
            </select>
          </label>
        )}

        {patterns && patterns.length > 0 && (
          <label className={cn("block space-y-1.5", !sidebar && "min-w-40")}>
            <span className="text-xs font-medium text-muted">{t("list.pattern")}</span>
            <select name="pattern" defaultValue={values.pattern ?? ""} onChange={apply} className={field}>
              <option value="">{t("list.allPatterns")}</option>
              {patterns.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
        )}

        {show.availability && (
          <label className={cn("block space-y-1.5", !sidebar && "min-w-40")}>
            <span className="text-xs font-medium text-muted">{t("list.availability")}</span>
            <select name="availability" defaultValue={values.availability ?? ""} onChange={apply} className={field}>
              <option value="">{t("list.any")}</option>
              <option value="READY_STOCK">{t("list.readyToShip")}</option>
              <option value="MADE_TO_ORDER">{t("list.madeToOrder")}</option>
            </select>
          </label>
        )}

        {show.price && (
          <fieldset className="space-y-1.5">
            <legend className="text-xs font-medium text-muted">{t("list.price")} (₹)</legend>
            <div className="flex items-center gap-2">
              <input name="min" type="number" min={0} inputMode="numeric" placeholder={t("list.min")} defaultValue={values.min} aria-label="Minimum price" className={cn(field, "w-24")} />
              <span className="text-muted">–</span>
              <input name="max" type="number" min={0} inputMode="numeric" placeholder={t("list.max")} defaultValue={values.max} aria-label="Maximum price" className={cn(field, "w-24")} />
            </div>
          </fieldset>
        )}

        {show.sort && (
          <label className={cn("block space-y-1.5", !sidebar && "min-w-44 sm:ml-auto")}>
            <span className="text-xs font-medium text-muted">{t("list.sortBy")}</span>
            <select name="sort" defaultValue={values.sort ?? sorts[0]} onChange={apply} className={field}>
              {sorts.map((s) => <option key={s} value={s}>{SORT_LABELS[s] ? t(SORT_LABELS[s]) : s}</option>)}
            </select>
          </label>
        )}

        <div className={cn("flex items-center gap-3", sidebar && "pt-1")}>
          {show.price && (
            <button type="submit" className="btn-primary inline-flex min-h-10 items-center gap-2 rounded-pill bg-ink px-4 text-sm font-medium text-canvas">
              {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
              {t("list.apply")}
            </button>
          )}
          {active && (
            <Link href={clearHref} scroll={false} className="inline-flex items-center gap-1 text-sm text-muted underline-offset-4 hover:underline">
              <X className="size-3.5" aria-hidden /> Clear
            </Link>
          )}
        </div>
      </form>
    </div>
  );
}
