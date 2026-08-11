"use client";

import {
  PRODUCT_CATEGORIES,
  adminProductInputSchema,
  type AdminCollectionOptions,
  type AdminProductView,
} from "@jewellery/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import {
  duplicateAdminProduct,
  getAdminCollectionOptions,
  getAdminProduct,
  saveAdminProduct,
  transitionAdminProduct,
} from "../../lib/admin-api-client";
import { AuditTrail } from "./audit-trail";
import { MediaUploadField } from "../media/media-upload-field";

type ProductDraft = {
  badges: string[];
  category: "bracelets" | "earrings" | "necklaces" | "rings";
  collectionIds: string[];
  description: string;
  isFeatured: boolean;
  media: Array<{ alt: string; url: string }>;
  name: string;
  seo: { description: string | undefined; title: string | undefined };
  shortDescription: string;
  slug: string;
  tags: string[];
  variants: Array<{
    colour: string;
    compareAtPricePaise: number | undefined;
    finish: string;
    isActive: boolean;
    material: string;
    pricePaise: number;
    size: string | undefined;
    sku: string;
    title: string;
    variantId: string | undefined;
    weightGrams: number;
  }>;
};

const emptyVariant: ProductDraft["variants"][number] = {
  colour: "",
  compareAtPricePaise: undefined,
  finish: "Polished",
  isActive: true,
  material: "",
  pricePaise: 0,
  sku: "",
  size: undefined,
  title: "",
  variantId: undefined,
  weightGrams: 0,
};
const emptyProduct: ProductDraft = {
  badges: [],
  category: "rings",
  collectionIds: [],
  description: "",
  isFeatured: false,
  media: [{ alt: "", url: "" }],
  name: "",
  seo: { description: undefined, title: undefined },
  shortDescription: "",
  slug: "",
  tags: [],
  variants: [{ ...emptyVariant }],
};

function toDraft(product: AdminProductView): ProductDraft {
  return {
    badges: product.badges,
    category: product.category,
    collectionIds: product.collectionIds,
    description: product.description,
    isFeatured: product.isFeatured,
    media: product.media,
    name: product.name,
    seo: { description: product.seo.description, title: product.seo.title },
    shortDescription: product.shortDescription,
    slug: product.slug,
    tags: product.tags,
    variants: product.variants.map((variant) => ({
      ...variant,
      compareAtPricePaise: variant.compareAtPricePaise,
      size: variant.size,
      variantId: variant.variantId,
    })),
  };
}

export function ProductEditor({ entityId }: Readonly<{ entityId?: string }>) {
  const router = useRouter();
  const [draft, setDraft] = useState<ProductDraft>(emptyProduct);
  const [product, setProduct] = useState<AdminProductView>();
  const [collections, setCollections] = useState<AdminCollectionOptions>([]);
  const [loading, setLoading] = useState(entityId !== undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    Promise.all([
      getAdminCollectionOptions(),
      entityId === undefined ? Promise.resolve(undefined) : getAdminProduct(entityId),
    ]).then(([options, loaded]) => {
      if (!active) return;
      setCollections(options);
      if (loaded !== undefined) { setProduct(loaded); setDraft(toDraft(loaded)); }
      setLoading(false);
    }).catch((caught: unknown) => { if (active) { setError(caught instanceof Error ? caught.message : "Product could not be loaded."); setLoading(false); } });
    return () => { active = false; };
  }, [entityId]);

  function update<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = adminProductInputSchema.safeParse(draft);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Product validation failed."); return; }
    setSaving(true); setError(undefined);
    try {
      const saved = await saveAdminProduct(parsed.data, entityId);
      setProduct(saved); setDraft(toDraft(saved));
      if (entityId === undefined) router.replace(`/catalogue/products/${saved.productId}`);
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "Product could not be saved."); }
    finally { setSaving(false); }
  }

  async function lifecycle(targetStatus: "archived" | "draft" | "published") {
    if (product === undefined) return;
    setSaving(true); setError(undefined);
    try { const next = await transitionAdminProduct(product.productId, targetStatus); setProduct(next); setDraft(toDraft(next)); }
    catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "Lifecycle change failed."); }
    finally { setSaving(false); }
  }

  async function duplicate() {
    if (product === undefined) return;
    setSaving(true);
    try { const copy = await duplicateAdminProduct(product.productId); router.push(`/catalogue/products/${copy.productId}`); }
    catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "Product could not be duplicated."); setSaving(false); }
  }

  if (loading) return <main aria-busy="true" className="catalogue-page">Loading product…</main>;
  const archived = product?.status === "archived";
  return (
    <main className="catalogue-page">
      <header className="editor-title"><div><p className="eyebrow">Product management</p><h1>{product?.name ?? "New product"}</h1><p>{product === undefined ? "Create as a draft, then publish when complete." : <span className={`status-pill status-${product.status}`}>{product.status}</span>}</p></div><div className="editor-actions">{product === undefined ? null : <><Link href={`/catalogue/products/${product.productId}/preview`}>Storefront preview</Link><button disabled={saving} onClick={duplicate} type="button">Duplicate</button>{product.status === "archived" ? <button onClick={() => lifecycle("draft")} type="button">Restore to draft</button> : <><button onClick={() => lifecycle(product.status === "published" ? "draft" : "published")} type="button">{product.status === "published" ? "Move to draft" : "Publish"}</button><button className="danger-action" onClick={() => lifecycle("archived")} type="button">Archive</button></>}</>}</div></header>
      {error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}
      <MediaUploadField context="product" disabled={archived || saving} label="Upload a product image" onUploaded={(url, replacedUrl) => { if (url !== "") update("media", [...draft.media, { alt: draft.name, url }]); else if (replacedUrl !== undefined) update("media", draft.media.filter((entry) => entry.url !== replacedUrl)); }} />
      <form className="catalogue-editor" onSubmit={submit}>
        <fieldset disabled={archived || saving}><section className="editor-panel"><div className="catalogue-section-heading"><div><p className="eyebrow">Identity</p><h2>Product details</h2></div></div><div className="form-grid"><label>Name<input required value={draft.name} onChange={(event) => update("name", event.target.value)} /></label><label>Slug<input required value={draft.slug} onChange={(event) => update("slug", event.target.value)} /></label><label>Category<select value={draft.category} onChange={(event) => update("category", event.target.value as ProductDraft["category"])}>{PRODUCT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></label><label className="checkbox-label"><input checked={draft.isFeatured} onChange={(event) => update("isFeatured", event.target.checked)} type="checkbox" /> Featured product</label><label className="full-field">Short description<textarea required value={draft.shortDescription} onChange={(event) => update("shortDescription", event.target.value)} /></label><label className="full-field">Full description<textarea required rows={8} value={draft.description} onChange={(event) => update("description", event.target.value)} /></label><label>Tags (comma separated)<input value={draft.tags.join(", ")} onChange={(event) => update("tags", event.target.value.split(",").map((value) => value.trim()).filter(Boolean))} /></label><label>Badges (comma separated)<input value={draft.badges.join(", ")} onChange={(event) => update("badges", event.target.value.split(",").map((value) => value.trim()).filter(Boolean))} /></label></div></section>
        <section className="editor-panel"><div className="catalogue-section-heading"><div><p className="eyebrow">Organisation</p><h2>Collections</h2></div></div><div className="collection-options">{collections.map((collection) => <label key={collection.collectionId}><input checked={draft.collectionIds.includes(collection.collectionId)} onChange={(event) => update("collectionIds", event.target.checked ? [...draft.collectionIds, collection.collectionId] : draft.collectionIds.filter((id) => id !== collection.collectionId))} type="checkbox" />{collection.name}<small>{collection.status}</small></label>)}</div></section>
        <section className="editor-panel"><div className="catalogue-section-heading"><div><p className="eyebrow">Ordered media</p><h2>Image URLs</h2></div><button onClick={() => update("media", [...draft.media, { alt: "", url: "" }])} type="button">Add image</button></div><div className="repeater-list">{draft.media.map((media, index) => <div className="repeater-row" key={`${index}-${media.url}`}><span>{index + 1}</span><label>Image URL<input required type="url" value={media.url} onChange={(event) => update("media", draft.media.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item))} /></label><label>Alternative text<input required value={media.alt} onChange={(event) => update("media", draft.media.map((item, itemIndex) => itemIndex === index ? { ...item, alt: event.target.value } : item))} /></label><div><button disabled={index === 0} onClick={() => { const next = [...draft.media]; [next[index - 1], next[index]] = [next[index]!, next[index - 1]!]; update("media", next); }} type="button">Up</button><button disabled={index === draft.media.length - 1} onClick={() => { const next = [...draft.media]; [next[index], next[index + 1]] = [next[index + 1]!, next[index]!]; update("media", next); }} type="button">Down</button><button onClick={() => update("media", draft.media.filter((_, itemIndex) => itemIndex !== index))} type="button">Remove</button></div></div>)}</div></section>
        <section className="editor-panel"><div className="catalogue-section-heading"><div><p className="eyebrow">Jewellery options</p><h2>Variants</h2><p>Stock quantities are managed separately and cannot be changed here.</p></div><button onClick={() => update("variants", [...draft.variants, { ...emptyVariant }])} type="button">Add variant</button></div><div className="variant-list">{draft.variants.map((variant, index) => <fieldset className="variant-card" key={variant.variantId ?? index}><legend>Variant {index + 1}</legend><div className="form-grid"><label>SKU<input required value={variant.sku} onChange={(event) => update("variants", draft.variants.map((item, itemIndex) => itemIndex === index ? { ...item, sku: event.target.value } : item))} /></label><label>Title<input required value={variant.title} onChange={(event) => update("variants", draft.variants.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))} /></label>{(["material", "colour", "finish", "size"] as const).map((field) => <label key={field}>{field}<input required={field !== "size"} value={variant[field] ?? ""} onChange={(event) => update("variants", draft.variants.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: event.target.value || undefined } : item))} /></label>)}<label>Price (paise)<input min="0" required type="number" value={variant.pricePaise} onChange={(event) => update("variants", draft.variants.map((item, itemIndex) => itemIndex === index ? { ...item, pricePaise: Number(event.target.value) } : item))} /></label><label>Compare-at price (paise)<input min="0" type="number" value={variant.compareAtPricePaise ?? ""} onChange={(event) => update("variants", draft.variants.map((item, itemIndex) => itemIndex === index ? { ...item, compareAtPricePaise: event.target.value === "" ? undefined : Number(event.target.value) } : item))} /></label><label>Weight (grams)<input min="0" required step="0.01" type="number" value={variant.weightGrams} onChange={(event) => update("variants", draft.variants.map((item, itemIndex) => itemIndex === index ? { ...item, weightGrams: Number(event.target.value) } : item))} /></label><label className="checkbox-label"><input checked={variant.isActive} onChange={(event) => update("variants", draft.variants.map((item, itemIndex) => itemIndex === index ? { ...item, isActive: event.target.checked } : item))} type="checkbox" /> Active</label></div>{variant.variantId === undefined ? <button onClick={() => update("variants", draft.variants.filter((_, itemIndex) => itemIndex !== index))} type="button">Remove variant</button> : <p className="inventory-boundary">Deactivate this variant instead of removing it so its inventory history remains intact.</p>}</fieldset>)}</div></section>
        <section className="editor-panel"><div className="catalogue-section-heading"><div><p className="eyebrow">Search presentation</p><h2>SEO</h2></div></div><div className="form-grid"><label>SEO title<input value={draft.seo.title ?? ""} onChange={(event) => update("seo", { ...draft.seo, title: event.target.value || undefined })} /></label><label>SEO description<textarea value={draft.seo.description ?? ""} onChange={(event) => update("seo", { ...draft.seo, description: event.target.value || undefined })} /></label></div></section><button className="primary-action save-action" type="submit">{saving ? "Saving…" : "Save product"}</button></fieldset>
      </form>
      {product === undefined ? null : <AuditTrail entries={product.auditTrail} />}
    </main>
  );
}
