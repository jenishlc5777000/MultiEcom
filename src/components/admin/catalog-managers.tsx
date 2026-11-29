"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChevronDown, CornerDownRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import {
  deleteCategoryAction,
  deleteGlazeAction,
  deletePatternAction,
  deleteSizeAction,
  saveCategoryAction,
  saveGlazeAction,
  savePatternAction,
  saveSizeAction,
} from "@/actions/admin/catalog.actions";
import { setCategoryActiveAction } from "@/actions/admin/site.actions";
import { Button } from "@/components/ui/button";
import { cn, slugify } from "@/lib/utils";
import type { ActionResult } from "@/types/dto";
import { Field, Select, TextArea, TextInput, Toggle } from "./form";
import { ImageUploader, type UploadedImage } from "./image-uploader";
import { CategoryFieldsEditor } from "./category-fields-editor";
import type { CategoryField } from "@/lib/category-fields";
import { Pill } from "./ui";

/* Shared plumbing: run an action, show its error, refresh the server data. */
function useMutation() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<ActionResult<unknown>>, onOk?: () => void) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) return setError(res.error);
      onOk?.();
      router.refresh();
    });
  return { pending, error, run, setError };
}

const rowCls = "flex flex-wrap items-center gap-4 border-b border-line/70 px-5 py-3 last:border-b-0";
const iconBtn = "inline-flex size-touch items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-30";

/* ───────────── Categories → subcategories → sub-subcategories ───────────── */

type OptionRef = { id: string; name: string };

export type CategoryRow = {
  id: string; name: string; slug: string; description: string; sortOrder: number; isActive: boolean;
  image: UploadedImage | null; productCount: number;
  parentId: string | null; parentName: string; depth: 0 | 1 | 2; childCount: number;
  productsInChildrenOnly: boolean;
  options: { glazeLabel: string; sizeLabel: string; glazeStyle: "" | "photo" | "color" | "chips"; allowedGlazes: string[]; allowedSizes: string[] };
  /** Custom product fields (managed by the category fields editor); always sent back on save. */
  fields?: CategoryField[];
  hideFields?: string[];
};

/* ───────────── Collapsible boxes (remembered per browser) ───────────── */

/** Open/closed state of a box on the Categories page, remembered in this browser. */
function useBoxOpen(id: string) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(`admin-box:${id}`) === "closed") setOpen(false);
    } catch {}
  }, [id]);
  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(`admin-box:${id}`, o ? "closed" : "open");
      } catch {}
      return !o;
    });
  return [open, toggle, () => setOpen(true)] as const;
}

function CollapseButton({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={`${open ? "Collapse" : "Expand"} ${label}`}
      title={open ? "Collapse" : "Expand"}
      className="-ml-2 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink"
    >
      <ChevronDown className={cn("size-4 transition-transform", !open && "-rotate-90")} aria-hidden />
    </button>
  );
}

const LEVEL_LABEL = ["Category", "Subcategory", "Sub-subcategory"] as const;

/** Which editor is open: an existing row, or a new category (optionally under a parent). */
type Editing = { id: string } | { newUnder: string | null } | null;

export function CategoryManager({ categories, glazes = [], sizes = [] }: { categories: CategoryRow[]; glazes?: OptionRef[]; sizes?: OptionRef[] }) {
  const [editing, setEditing] = useState<Editing>(categories.length ? null : { newUnder: null });
  const { pending, error, run } = useMutation();
  // Two levels: Category → Subcategory. Patterns (Tapered, Round…) are a list of
  // their own below, like colours and sizes. Subcategories stay possible parents
  // only so older sub-subcategories can still be edited.
  const parents = categories.filter((c) => c.depth < 2);
  const close = () => setEditing(null);
  // Tree starts collapsed: only main categories show; the arrow opens a category's subcategories.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const toggleExpanded = (id: string) =>
    setExpanded((e) => {
      const n = new Set(e);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const byId = new Map(categories.map((c) => [c.id, c]));
  // Visible when every ancestor is expanded.
  const visible = (c: CategoryRow) => {
    for (let p = c.parentId, n = 0; p && n < 3; p = byId.get(p)?.parentId ?? null, n++) if (!expanded.has(p)) return false;
    return true;
  };
  const allOpen = categories.filter((c) => c.childCount > 0).every((c) => expanded.has(c.id));
  const isNewUnder = (parent: string | null) => editing !== null && "newUnder" in editing && editing.newUnder === parent;
  const editorFor = (props: { initial?: CategoryRow; defaultParent?: string | null; nextOrder: number }) => (
    <CategoryEditor {...props} parents={parents} glazes={glazes} sizes={sizes} onDone={close} />
  );

  const row = (c: CategoryRow) =>
    editing && "id" in editing && editing.id === c.id ? (
      <li key={c.id}>{editorFor({ initial: c, nextOrder: c.sortOrder })}</li>
    ) : (
      <li key={c.id} className={cn(rowCls, c.depth === 1 && "bg-surface/30 pl-10 md:pl-14", c.depth === 2 && "bg-surface/50 pl-16 md:pl-24")}>
        {c.depth > 0 && <CornerDownRight className="-ml-6 size-4 shrink-0 text-muted" aria-hidden />}
        {c.childCount > 0 ? (
          <button
            type="button"
            onClick={() => toggleExpanded(c.id)}
            aria-expanded={expanded.has(c.id)}
            aria-label={`${expanded.has(c.id) ? "Hide" : "Show"} subcategories of ${c.name}`}
            title={expanded.has(c.id) ? "Hide subcategories" : "Show subcategories"}
            className="-mx-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink"
          >
            <ChevronDown className={cn("size-4 transition-transform", !expanded.has(c.id) && "-rotate-90")} aria-hidden />
          </button>
        ) : (
          c.depth === 0 && <span className="-mx-1 size-8 shrink-0" aria-hidden />
        )}
        <span className={cn("relative shrink-0 overflow-hidden rounded-md bg-surface", c.depth === 0 ? "size-12" : c.depth === 1 ? "size-10" : "size-8")}>
          {c.image && <Image src={c.image.url} alt="" fill sizes="48px" className="object-cover" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {c.name}
            {c.depth > 0 && <Pill tone="muted" className="ml-2">{LEVEL_LABEL[c.depth]}</Pill>}
            {c.depth === 2 && <Pill tone="info" className="ml-2">Old setup: use Patterns</Pill>}
            {!c.isActive && <Pill tone="muted" className="ml-2">Hidden</Pill>}
          </p>
          <p className="text-xs text-muted">
            /category/{c.slug} · {c.productCount} product{c.productCount === 1 ? "" : "s"}
            {c.depth === 0 && ` · ${c.childCount} subcategor${c.childCount === 1 ? "y" : "ies"}`} · order {c.sortOrder}
          </p>
        </div>
        {/* Quick on/off: hidden categories (and everything under them) disappear from the store */}
        <button
          type="button"
          role="switch"
          aria-checked={c.isActive}
          aria-label={`${c.isActive ? "Hide" : "Show"} ${c.name} in the store`}
          title={c.isActive ? "Visible in store: click to hide" : "Hidden: click to show"}
          disabled={pending}
          onClick={() => run(() => setCategoryActiveAction(c.id, !c.isActive))}
          className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50", c.isActive ? "bg-ready" : "bg-line")}
        >
          <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform duration-300", c.isActive ? "translate-x-[22px]" : "translate-x-0.5")} />
        </button>
        {c.depth === 0 && (
          <Button size="sm" variant="quiet" onClick={() => { setExpanded((e) => new Set(e).add(c.id)); setEditing({ newUnder: c.id }); }} disabled={isNewUnder(c.id)}>
            <Plus /> Subcategory
          </Button>
        )}
        <button className={iconBtn} aria-label={`Edit ${c.name}`} onClick={() => setEditing({ id: c.id })}><Pencil className="size-4" /></button>
        <button
          className={cn(iconBtn, "hover:text-danger")}
          aria-label={`Delete ${c.name}`}
          disabled={pending}
          onClick={() => confirm(`Delete ${LEVEL_LABEL[c.depth].toLowerCase()} “${c.name}”?`) && run(() => deleteCategoryAction(c.id))}
        >
          <Trash2 className="size-4" />
        </button>
      </li>
    );

  const tops = categories.filter((c) => c.depth === 0);
  const [boxOpen, toggleBox, openBox] = useBoxOpen("categories");
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
        <CollapseButton open={boxOpen} onClick={toggleBox} label="categories" />
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-[15px] font-semibold">Categories &amp; subcategories</h2>
          <p className="text-xs text-muted">Two levels, e.g. Ceramics → Mugs. Styles like Tapered or Round go in <a href="#patterns" className="underline">Patterns</a> below, like colours and sizes.</p>
        </div>
        {categories.some((c) => c.childCount > 0) && boxOpen && (
          <Button size="sm" variant="quiet" onClick={() => setExpanded(allOpen ? new Set() : new Set(categories.filter((c) => c.childCount > 0).map((c) => c.id)))}>
            {allOpen ? "Collapse all" : "Expand all"}
          </Button>
        )}
        <Button size="sm" onClick={() => { openBox(); setEditing({ newUnder: null }); }} disabled={isNewUnder(null)}><Plus /> Add category</Button>
      </div>
      {boxOpen && (
        <>
      {isNewUnder(null) && editorFor({ nextOrder: tops.length + 1 })}
      <ul>
        {categories.filter(visible).map((c) => [
          row(c),
          isNewUnder(c.id) ? (
            <li key={`new-${c.id}`}>{editorFor({ defaultParent: c.id, nextOrder: categories.filter((k) => k.parentId === c.id).length + 1 })}</li>
          ) : null,
        ])}
      </ul>
      {categories.length === 0 && !isNewUnder(null) && <p className="px-5 py-8 text-center text-sm text-muted">No categories yet.</p>}
      {error && <p role="alert" className="px-5 pb-4 text-sm text-danger">{error}</p>}
        </>
      )}
    </div>
  );
}

function CategoryEditor({
  initial, parents, glazes, sizes, defaultParent = null, onDone, nextOrder,
}: { initial?: CategoryRow; parents: CategoryRow[]; glazes: OptionRef[]; sizes: OptionRef[]; defaultParent?: string | null; onDone: () => void; nextOrder: number }) {
  const { pending, error, run } = useMutation();
  const [f, setF] = useState({
    name: initial?.name ?? "",
    slug: initial?.slug ?? "",
    description: initial?.description ?? "",
    sortOrder: initial?.sortOrder ?? nextOrder,
    isActive: initial?.isActive ?? true,
    parent: initial ? initial.parentId ?? "" : defaultParent ?? "",
    images: initial?.image ? [initial.image] : ([] as UploadedImage[]),
    productsInChildrenOnly: initial?.productsInChildrenOnly ?? false,
    options: initial?.options ?? { glazeLabel: "", sizeLabel: "", glazeStyle: "" as const, allowedGlazes: [] as string[], allowedSizes: [] as string[] },
    // Custom fields are edited in their own editor; keep them on save.
    fields: initial?.fields ?? [],
    hideFields: initial?.hideFields ?? [],
  });
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const key = initial?.id ?? `new-${defaultParent ?? "top"}`;
  const parentRow = parents.find((p) => p.id === f.parent);
  const level = !f.parent ? 0 : parentRow?.depth === 1 ? 2 : 1;
  // Image folder: categories/<parent>/<subcategory>/… following the chosen parent.
  const categoryPath = [parentRow?.depth === 1 ? parentRow.parentName : "", parentRow?.name ?? "", f.slug || slugify(f.name) || "new-category"].filter(Boolean);
  // A category with children can only move where the tree stays within three levels.
  const parentOptions = parents.filter((p) => (p.depth === 0 || p.id === initial?.parentId) && p.id !== initial?.id && p.parentId !== initial?.id && (!initial?.childCount || p.depth === 0) && !(initial?.depth === 0 && initial.childCount > 0));
  const canHaveParent = !(initial?.depth === 0 && (initial?.childCount ?? 0) > 0);
  const o = f.options;
  const setO = (patch: Partial<typeof o>) => setF((s) => ({ ...s, options: { ...s.options, ...patch } }));
  const toggleIn = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <form
      className={cn("space-y-4 border-b border-line bg-surface/40 px-5 py-5 animate-in fade-in-0", level === 1 && "md:pl-14", level === 2 && "md:pl-24")}
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveCategoryAction(initial?.id ?? null, { ...f, parent: f.parent || null, image: f.images[0] ?? null }), onDone);
      }}
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_120px]">
        <Field label={`${LEVEL_LABEL[level]} name`} htmlFor={`cn-${key}`}>
          <TextInput
            id={`cn-${key}`}
            required
            value={f.name}
            onChange={(e) => setF((s) => ({ ...s, name: e.target.value, slug: slugTouched ? s.slug : slugify(e.target.value) }))}
          />
        </Field>
        <Field label="URL slug" htmlFor={`cs-${key}`} hint={level === 2 ? "Must be unique, e.g. mugs-tapered" : undefined}>
          <TextInput id={`cs-${key}`} required value={f.slug} onChange={(e) => { setSlugTouched(true); setF((s) => ({ ...s, slug: slugify(e.target.value) })); }} />
        </Field>
        <Field label="Parent" htmlFor={`cp-${key}`} hint={canHaveParent ? "None = top-level category" : "Has subcategories, so it stays top-level"}>
          <Select id={`cp-${key}`} value={f.parent} disabled={!canHaveParent} onChange={(e) => setF((s) => ({ ...s, parent: e.target.value }))}>
            <option value="">None (top-level)</option>
            {parentOptions.map((p) => <option key={p.id} value={p.id}>{p.depth === 1 ? `  ↳ ${p.parentName} › ${p.name}` : p.name}</option>)}
          </Select>
        </Field>
        <Field label="Sort order" htmlFor={`co-${key}`} hint="Lower shows first">
          <TextInput id={`co-${key}`} type="number" min={1} value={f.sortOrder} onChange={(e) => setF((s) => ({ ...s, sortOrder: Number(e.target.value) }))} />
        </Field>
      </div>
      <Field label="Description" htmlFor={`cd-${key}`} hint="Shown at the top of the category page.">
        <TextArea id={`cd-${key}`} rows={2} className="min-h-16" value={f.description} onChange={(e) => setF((s) => ({ ...s, description: e.target.value }))} />
      </Field>
      <div className="grid gap-6 md:grid-cols-[1fr_260px]">
        <div>
          <p className="mb-2 text-sm font-medium">Tile image</p>
          <ImageUploader folder="categories" path={categoryPath} max={1} label="Category image" value={f.images} onChange={(images) => setF((s) => ({ ...s, images }))} />
          <p className="mt-1 text-xs text-muted">Shown on category tiles and menus, and as the “All {f.name || "…"}” tile on this category&apos;s page.</p>
        </div>
        <div className="space-y-3">
          <Toggle label="Visible in store" description="Hidden categories (and everything under them) don't appear in menus." checked={f.isActive} onChange={(isActive) => setF((s) => ({ ...s, isActive }))} />

        </div>
      </div>

      {/* Product options for this category (sub-levels inherit what they leave empty) */}
      <details className="rounded-md border border-line bg-paper/60 p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          Product options in this category
          {(o.glazeLabel || o.sizeLabel || o.glazeStyle || o.allowedGlazes.length > 0 || o.allowedSizes.length > 0) && <span className="ml-2 font-normal text-muted">(customised)</span>}
        </summary>
        <p className="mt-1 text-xs text-muted">Labels and choices on product pages, e.g. &quot;Colour&quot; for mugs, &quot;Paint colour&quot; for kits. Empty = same as the parent category.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Colour option name" htmlFor={`gl-${key}`} hint='Default "Colour"'><TextInput id={`gl-${key}`} maxLength={30} placeholder="Colour" value={o.glazeLabel} onChange={(e) => setO({ glazeLabel: e.target.value })} /></Field>
          <Field label="Size option name" htmlFor={`sl-${key}`} hint='Default "Size"'><TextInput id={`sl-${key}`} maxLength={30} placeholder="Size" value={o.sizeLabel} onChange={(e) => setO({ sizeLabel: e.target.value })} /></Field>
          <Field label="Show colours as" htmlFor={`gs-${key}`}>
            <Select id={`gs-${key}`} value={o.glazeStyle} onChange={(e) => setO({ glazeStyle: e.target.value as typeof o.glazeStyle })}>
              <option value="">Same as parent</option>
              <option value="photo">Product photos (Nibbea style)</option>
              <option value="color">Colour dots + name</option>
              <option value="chips">Text buttons</option>
            </Select>
          </Field>
        </div>
        {glazes.length > 0 && (
          <fieldset className="mt-4">
            <legend className="mb-2 text-sm font-medium">Colours offered <span className="font-normal text-muted">(none ticked = all)</span></legend>
            <div className="flex flex-wrap gap-2">
              {glazes.map((g) => (
                <label key={g.id} className="inline-flex items-center gap-2 rounded-pill border border-line px-3 py-1.5 text-sm">
                  <input type="checkbox" checked={o.allowedGlazes.includes(g.id)} onChange={() => setO({ allowedGlazes: toggleIn(o.allowedGlazes, g.id) })} /> {g.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {sizes.length > 0 && (
          <fieldset className="mt-4">
            <legend className="mb-2 text-sm font-medium">Sizes offered <span className="font-normal text-muted">(none ticked = all)</span></legend>
            <div className="flex flex-wrap gap-2">
              {sizes.map((z) => (
                <label key={z.id} className="inline-flex items-center gap-2 rounded-pill border border-line px-3 py-1.5 text-sm">
                  <input type="checkbox" checked={o.allowedSizes.includes(z.id)} onChange={() => setO({ allowedSizes: toggleIn(o.allowedSizes, z.id) })} /> {z.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </details>

      {/* Extra product-form fields for this category (sub-levels inherit them) */}
      <details className="rounded-md border border-line bg-paper/60 p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          Product form fields in this category
          {(f.fields.length > 0 || f.hideFields.length > 0) && (
            <span className="ml-2 font-normal text-muted">
              ({[f.fields.length && `${f.fields.length} field${f.fields.length === 1 ? "" : "s"}`, f.hideFields.length && `${f.hideFields.length} hidden`].filter(Boolean).join(", ")})
            </span>
          )}
        </summary>
        <div className="mt-4">
          <CategoryFieldsEditor
            fields={f.fields}
            hideFields={f.hideFields}
            onChange={({ fields, hideFields }) => setF((s) => ({ ...s, fields, hideFields }))}
            inheritedNote={level > 0 ? "Fields from the parent categories are added automatically; add only what's different here." : undefined}
          />
        </div>
      </details>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : initial ? "Save" : `Create ${LEVEL_LABEL[level].toLowerCase()}`}
        </Button>
        <Button type="button" size="sm" variant="quiet" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

/* ───────────── Glazes ───────────── */

export type GlazeRow = { id: string; name: string; slug: string; hex: string; finish: string; sortOrder: number };

export function GlazeManager({ glazes }: { glazes: GlazeRow[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const { pending, error, run } = useMutation();
  const [boxOpen, toggleBox, openBox] = useBoxOpen("colours");
  return (
    <div>
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <CollapseButton open={boxOpen} onClick={toggleBox} label="colours" />
        <h2 className="flex-1 font-sans text-[15px] font-semibold">Colours</h2>
        <Button size="sm" variant="secondary" onClick={() => { openBox(); setEditing("new"); }} disabled={editing === "new"}><Plus /> Add colour</Button>
      </div>
      {boxOpen && (
        <>
      {editing === "new" && <GlazeEditor onDone={() => setEditing(null)} nextOrder={glazes.length + 1} />}
      <ul>
        {glazes.map((g) =>
          editing === g.id ? (
            <li key={g.id}><GlazeEditor initial={g} onDone={() => setEditing(null)} nextOrder={g.sortOrder} /></li>
          ) : (
            <li key={g.id} className={rowCls}>
              <span className="size-8 shrink-0 rounded-full border border-ink/15" style={{ backgroundColor: g.hex }} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{g.name}</p>
                <p className="text-xs text-muted"><span className="capitalize">{g.finish}</span> · {g.hex} · order {g.sortOrder}</p>
              </div>
              <button className={iconBtn} aria-label={`Edit ${g.name}`} onClick={() => setEditing(g.id)}><Pencil className="size-4" /></button>
              <button className={cn(iconBtn, "hover:text-danger")} aria-label={`Delete ${g.name}`} disabled={pending} onClick={() => confirm(`Delete colour “${g.name}”?`) && run(() => deleteGlazeAction(g.id))}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ),
        )}
      </ul>
      {glazes.length === 0 && editing !== "new" && <p className="px-5 py-8 text-center text-sm text-muted">No colours yet.</p>}
      {error && <p role="alert" className="px-5 pb-4 text-sm text-danger">{error}</p>}
        </>
      )}
    </div>
  );
}

function GlazeEditor({ initial, onDone, nextOrder }: { initial?: GlazeRow; onDone: () => void; nextOrder: number }) {
  const { pending, error, run } = useMutation();
  const [f, setF] = useState({ name: initial?.name ?? "", slug: initial?.slug ?? "", hex: initial?.hex ?? "#9DBFA9", finish: initial?.finish ?? "glossy", sortOrder: initial?.sortOrder ?? nextOrder });
  const id = initial?.id ?? "new";
  return (
    <form className="space-y-4 border-b border-line bg-surface/40 px-5 py-5" onSubmit={(e) => { e.preventDefault(); run(() => saveGlazeAction(initial?.id ?? null, f), onDone); }}>
      <div className="grid gap-4 sm:grid-cols-[1fr_140px_140px_100px]">
        <Field label="Colour name" htmlFor={`gn-${id}`}>
          <TextInput id={`gn-${id}`} required value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value, slug: initial ? s.slug : slugify(e.target.value) }))} />
        </Field>
        <Field label="Colour code" htmlFor={`gh-${id}`}>
          <div className="flex gap-2">
            <input aria-label="Pick colour" type="color" value={f.hex} onChange={(e) => setF((s) => ({ ...s, hex: e.target.value }))} className="h-touch w-12 cursor-pointer rounded-md border border-line bg-paper p-1" />
            <TextInput id={`gh-${id}`} value={f.hex} onChange={(e) => setF((s) => ({ ...s, hex: e.target.value }))} className="font-mono" />
          </div>
        </Field>
        <Field label="Finish" htmlFor={`gf-${id}`}>
          <Select id={`gf-${id}`} value={f.finish} onChange={(e) => setF((s) => ({ ...s, finish: e.target.value }))}>
            {["glossy", "matte", "satin", "raw"].map((x) => <option key={x} value={x} className="capitalize">{x}</option>)}
          </Select>
        </Field>
        <Field label="Order" htmlFor={`gso-${id}`} hint="1 = first">
          <TextInput id={`gso-${id}`} type="number" min={1} value={f.sortOrder} onChange={(e) => setF((x) => ({ ...x, sortOrder: Number(e.target.value) }))} />
        </Field>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : "Save colour"}</Button>
        <Button type="button" size="sm" variant="quiet" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

/* ───────────── Sizes ───────────── */

export type SizeRow = { id: string; label: string; slug: string; sortOrder: number };

export function SizeManager({ sizes }: { sizes: SizeRow[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const { pending, error, run } = useMutation();
  const [boxOpen, toggleBox, openBox] = useBoxOpen("sizes");
  return (
    <div>
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <CollapseButton open={boxOpen} onClick={toggleBox} label="sizes" />
        <h2 className="flex-1 font-sans text-[15px] font-semibold">Sizes</h2>
        <Button size="sm" variant="secondary" onClick={() => { openBox(); setEditing("new"); }} disabled={editing === "new"}><Plus /> Add size</Button>
      </div>
      {boxOpen && (
        <>
      {editing === "new" && <SizeEditor onDone={() => setEditing(null)} nextOrder={sizes.length + 1} />}
      <ul>
        {sizes.map((s) =>
          editing === s.id ? (
            <li key={s.id}><SizeEditor initial={s} onDone={() => setEditing(null)} nextOrder={s.sortOrder} /></li>
          ) : (
            <li key={s.id} className={rowCls}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.label}</p>
                <p className="text-xs text-muted">order {s.sortOrder}</p>
              </div>
              <button className={iconBtn} aria-label={`Edit ${s.label}`} onClick={() => setEditing(s.id)}><Pencil className="size-4" /></button>
              <button className={cn(iconBtn, "hover:text-danger")} aria-label={`Delete ${s.label}`} disabled={pending} onClick={() => confirm(`Delete size “${s.label}”?`) && run(() => deleteSizeAction(s.id))}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ),
        )}
      </ul>
      {sizes.length === 0 && editing !== "new" && <p className="px-5 py-8 text-center text-sm text-muted">No sizes yet.</p>}
      {error && <p role="alert" className="px-5 pb-4 text-sm text-danger">{error}</p>}
        </>
      )}
    </div>
  );
}

function SizeEditor({ initial, onDone, nextOrder }: { initial?: SizeRow; onDone: () => void; nextOrder: number }) {
  const { pending, error, run } = useMutation();
  const [f, setF] = useState({ label: initial?.label ?? "", slug: initial?.slug ?? "", sortOrder: initial?.sortOrder ?? nextOrder });
  const id = initial?.id ?? "new";
  return (
    <form className="space-y-4 border-b border-line bg-surface/40 px-5 py-5" onSubmit={(e) => { e.preventDefault(); run(() => saveSizeAction(initial?.id ?? null, f), onDone); }}>
      <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
        <Field label="Label" htmlFor={`sl-${id}`} hint="e.g. Small, 250 ml">
          <TextInput id={`sl-${id}`} required value={f.label} onChange={(e) => setF((s) => ({ ...s, label: e.target.value, slug: initial ? s.slug : slugify(e.target.value) }))} />
        </Field>
        <Field label="Sort order" htmlFor={`so-${id}`} hint="Position in the list; the others move up or down">
          <TextInput id={`so-${id}`} type="number" min={1} value={f.sortOrder} onChange={(e) => setF((s) => ({ ...s, sortOrder: Number(e.target.value) }))} />
        </Field>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : "Save size"}</Button>
        <Button type="button" size="sm" variant="quiet" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

/* ───────────── Patterns (Tapered, Round, Classic…) ───────────── */

export type PatternRow = { id: string; name: string; slug: string; sortOrder: number };

/** Like sizes: a simple list. Products pick one; category pages show it as the Pattern filter. */
export function PatternManager({ patterns }: { patterns: PatternRow[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const { pending, error, run } = useMutation();
  const [boxOpen, toggleBox, openBox] = useBoxOpen("patterns");
  return (
    <div>
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <CollapseButton open={boxOpen} onClick={toggleBox} label="patterns" />
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-[15px] font-semibold">Patterns</h2>
          <p className="text-xs text-muted">Styles like Tapered, Round, Classic. Shown as the Pattern filter on category pages.</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => { openBox(); setEditing("new"); }} disabled={editing === "new"}><Plus /> Add pattern</Button>
      </div>
      {boxOpen && (
        <>
      {editing === "new" && <PatternEditor onDone={() => setEditing(null)} nextOrder={patterns.length + 1} />}
      <ul>
        {patterns.map((p) =>
          editing === p.id ? (
            <li key={p.id}><PatternEditor initial={p} onDone={() => setEditing(null)} nextOrder={p.sortOrder} /></li>
          ) : (
            <li key={p.id} className={rowCls}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{p.name}</p>
                <p className="text-xs text-muted">order {p.sortOrder}</p>
              </div>
              <button className={iconBtn} aria-label={`Edit ${p.name}`} onClick={() => setEditing(p.id)}><Pencil className="size-4" /></button>
              <button className={cn(iconBtn, "hover:text-danger")} aria-label={`Delete ${p.name}`} disabled={pending} onClick={() => confirm(`Delete pattern “${p.name}”?`) && run(() => deletePatternAction(p.id))}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ),
        )}
      </ul>
      {patterns.length === 0 && editing !== "new" && <p className="px-5 py-8 text-center text-sm text-muted">No patterns yet.</p>}
      {error && <p role="alert" className="px-5 pb-4 text-sm text-danger">{error}</p>}
        </>
      )}
    </div>
  );
}

function PatternEditor({ initial, onDone, nextOrder }: { initial?: PatternRow; onDone: () => void; nextOrder: number }) {
  const { pending, error, run } = useMutation();
  const [f, setF] = useState({ name: initial?.name ?? "", slug: initial?.slug ?? "", sortOrder: initial?.sortOrder ?? nextOrder });
  const id = initial?.id ?? "new";
  return (
    <form className="space-y-4 border-b border-line bg-surface/40 px-5 py-5" onSubmit={(e) => { e.preventDefault(); run(() => savePatternAction(initial?.id ?? null, f), onDone); }}>
      <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
        <Field label="Pattern name" htmlFor={`pn-${id}`} hint={initial ? "Renaming also updates the products that use it" : "e.g. Tapered, Round, Classic"}>
          <TextInput id={`pn-${id}`} required value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value, slug: initial ? s.slug : slugify(e.target.value) }))} />
        </Field>
        <Field label="Sort order" htmlFor={`po-${id}`} hint="Position in the list">
          <TextInput id={`po-${id}`} type="number" min={1} value={f.sortOrder} onChange={(e) => setF((s) => ({ ...s, sortOrder: Number(e.target.value) }))} />
        </Field>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : "Save pattern"}</Button>
        <Button type="button" size="sm" variant="quiet" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
