"use client";

import {
  storefrontMerchandisingSchema,
  type AdminStorefrontConfig,
  type StorefrontMerchandising,
} from "@jewellery/config";
import type { PublicCollectionSummary, PublicProductCard } from "@jewellery/contracts";
import { useEffect, useState, type FormEvent } from "react";

import {
  getAdminStorefrontConfig,
  getFeaturedProductsByIds,
  listFeaturedCollections,
  saveAdminStorefrontConfig,
  searchFeaturedProducts,
} from "../../lib/admin-api-client";

type FeaturedDraft = StorefrontMerchandising["featuredMerchandising"];

function move(ids: readonly string[], index: number, direction: -1 | 1): string[] {
  const destination = index + direction;
  if (destination < 0 || destination >= ids.length) return [...ids];
  const next = [...ids];
  [next[index], next[destination]] = [next[destination]!, next[index]!];
  return next;
}

function Thumbnail({ alt, url }: Readonly<{ alt: string; url: string | undefined }>) {
  return url === undefined ? (
    <span className="featured-content__thumbnail featured-content__thumbnail--empty" aria-hidden="true">✦</span>
  ) : (
    <span
      aria-label={alt}
      className="featured-content__thumbnail"
      role="img"
      style={{ backgroundImage: `url("${url.replaceAll('"', "%22")}")` }}
    />
  );
}

export function FeaturedContentManager() {
  const [record, setRecord] = useState<AdminStorefrontConfig>();
  const [draft, setDraft] = useState<FeaturedDraft>();
  const [collections, setCollections] = useState<readonly PublicCollectionSummary[]>([]);
  const [products, setProducts] = useState<readonly PublicProductCard[]>([]);
  const [results, setResults] = useState<readonly PublicProductCard[]>([]);
  const [search, setSearch] = useState("");
  const [collectionSearch, setCollectionSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    let active = true;
    void Promise.all([getAdminStorefrontConfig(), listFeaturedCollections()])
      .then(async ([configuration, collectionList]) => {
        const selected = await getFeaturedProductsByIds(configuration.configuration.featuredMerchandising.productIds);
        if (!active) return;
        setRecord(configuration);
        setDraft(configuration.configuration.featuredMerchandising);
        setCollections(collectionList.items);
        setProducts(selected);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Featured content could not be loaded.");
      });
    return () => { active = false; };
  }, []);

  const update = (change: (current: FeaturedDraft) => FeaturedDraft) => {
    setDraft((current) => current === undefined ? current : change(current));
    setNotice(undefined);
  };

  const searchProducts = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearching(true);
    setError(undefined);
    try {
      const response = await searchFeaturedProducts(search);
      setResults(response.items);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Product search failed.");
    } finally {
      setSearching(false);
    }
  };

  const save = async () => {
    if (record === undefined || draft === undefined) return;
    const parsed = storefrontMerchandisingSchema.safeParse({
      ...record.configuration,
      featuredMerchandising: draft,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Featured content is invalid.");
      return;
    }
    setSaving(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const saved = await saveAdminStorefrontConfig(parsed.data);
      setRecord(saved);
      setDraft(saved.configuration.featuredMerchandising);
      setNotice("Featured content published.");
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Featured content could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  if (record === undefined || draft === undefined) {
    return <main className="catalogue-page">{error === undefined ? (
      <p aria-busy="true">Loading featured content...</p>
    ) : (
      <section className="catalogue-error" role="alert"><h1>Featured content unavailable</h1><p>{error}</p><button onClick={() => location.reload()} type="button">Try again</button></section>
    )}</main>;
  }

  const productById = new Map(products.map((product) => [product.productId, product]));
  const collectionById = new Map(collections.map((collection) => [collection.collectionId, collection]));
  const filteredCollections = collections.filter((collection) =>
    collection.name.toLowerCase().includes(collectionSearch.trim().toLowerCase()),
  );

  return (
    <main className="catalogue-page featured-content-page">
      <header className="catalogue-title">
        <div><p className="eyebrow">Storefront merchandising</p><h1>Featured Content</h1><p>Choose the products and collections shown prominently on the homepage. Changes appear after publishing.</p></div>
      </header>
      {error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}
      {notice === undefined ? null : <p className="shell-notice business-notice" role="status">{notice}</p>}
      <section aria-labelledby="featured-products-heading" className="editor-panel">
        <h2 id="featured-products-heading">Featured Products</h2>
        <p>Leave this empty to keep the current automatic featured products.</p>
        <ol className="featured-content__selection">
          {draft.productIds.map((id, index) => {
            const product = productById.get(id);
            return <li className="featured-content__item" key={id}>
              <span className="featured-content__number">{index + 1}.</span>
              <Thumbnail alt={product?.media.alt ?? "Unavailable product"} url={product?.media.url} />
              <span className="featured-content__item-name">{product?.name ?? "Unavailable or archived product"}<small>{product === undefined ? "Remove this reference before publishing changes." : product.slug}</small></span>
              <div className="featured-content__actions">
                <button aria-label={`Move product ${index + 1} up`} disabled={saving || index === 0} onClick={() => update((current) => ({ ...current, productIds: move(current.productIds, index, -1) }))} type="button">↑</button>
                <button aria-label={`Move product ${index + 1} down`} disabled={saving || index === draft.productIds.length - 1} onClick={() => update((current) => ({ ...current, productIds: move(current.productIds, index, 1) }))} type="button">↓</button>
                <button aria-label={`Remove product ${index + 1}`} disabled={saving} onClick={() => update((current) => ({ ...current, productIds: current.productIds.filter((selectedId) => selectedId !== id) }))} type="button">Remove</button>
              </div>
            </li>;
          })}
        </ol>
        <form className="featured-content__search" onSubmit={(event) => { void searchProducts(event); }}>
          <label htmlFor="featured-product-search">Search published products</label>
          <div><input id="featured-product-search" maxLength={120} onChange={(event) => setSearch(event.target.value)} placeholder="Name or keyword" type="search" value={search} /><button disabled={searching} type="submit">{searching ? "Searching..." : "Search products"}</button></div>
        </form>
        <ul aria-label="Product search results" className="featured-content__options">
          {results.map((product) => <li className="featured-content__item" key={product.productId}>
            <Thumbnail alt={product.media.alt} url={product.media.url} />
            <span className="featured-content__item-name">{product.name}<small>{product.slug}</small></span>
            <button disabled={saving || draft.productIds.includes(product.productId) || draft.productIds.length >= 24} onClick={() => {
              update((current) => ({ ...current, productIds: [...current.productIds, product.productId] }));
              setProducts((current) => current.some((item) => item.productId === product.productId) ? current : [...current, product]);
            }} type="button">{draft.productIds.includes(product.productId) ? "Selected" : "Add"}</button>
          </li>)}
        </ul>
        {results.length === 0 && !searching ? <p>No search results yet. Search to find published products.</p> : null}
      </section>
      <section aria-labelledby="featured-collections-heading" className="editor-panel">
        <h2 id="featured-collections-heading">Featured Collections</h2>
        <p>Leave this empty to keep the current automatic featured collections.</p>
        <ol className="featured-content__selection">
          {draft.collectionIds.map((id, index) => {
            const collection = collectionById.get(id);
            return <li className="featured-content__item" key={id}>
              <span className="featured-content__number">{index + 1}.</span>
              <Thumbnail alt={collection?.name ?? "Unavailable collection"} url={collection?.heroImageUrl} />
              <span className="featured-content__item-name">{collection?.name ?? "Unavailable or unpublished collection"}<small>{collection === undefined ? "Remove this reference before publishing changes." : collection.slug}</small></span>
              <div className="featured-content__actions">
                <button aria-label={`Move collection ${index + 1} up`} disabled={saving || index === 0} onClick={() => update((current) => ({ ...current, collectionIds: move(current.collectionIds, index, -1) }))} type="button">↑</button>
                <button aria-label={`Move collection ${index + 1} down`} disabled={saving || index === draft.collectionIds.length - 1} onClick={() => update((current) => ({ ...current, collectionIds: move(current.collectionIds, index, 1) }))} type="button">↓</button>
                <button aria-label={`Remove collection ${index + 1}`} disabled={saving} onClick={() => update((current) => ({ ...current, collectionIds: current.collectionIds.filter((selectedId) => selectedId !== id) }))} type="button">Remove</button>
              </div>
            </li>;
          })}
        </ol>
        <label htmlFor="featured-collection-search">Filter collections</label>
        <input id="featured-collection-search" onChange={(event) => setCollectionSearch(event.target.value)} type="search" value={collectionSearch} />
        <ul aria-label="Available collections" className="featured-content__options">
          {filteredCollections.map((collection) => <li className="featured-content__item" key={collection.collectionId}>
            <Thumbnail alt={collection.name} url={collection.heroImageUrl} />
            <span className="featured-content__item-name">{collection.name}<small>{collection.slug}</small></span>
            <button disabled={saving || draft.collectionIds.includes(collection.collectionId) || draft.collectionIds.length >= 12} onClick={() => update((current) => ({ ...current, collectionIds: [...current.collectionIds, collection.collectionId] }))} type="button">{draft.collectionIds.includes(collection.collectionId) ? "Selected" : "Add"}</button>
          </li>)}
        </ul>
      </section>
      <div className="featured-content__save"><span>{record.updatedAt === null ? "Using automatic storefront selections" : `Last published ${new Date(record.updatedAt).toLocaleString()}`}</span><button disabled={saving} onClick={() => { void save(); }} type="button">{saving ? "Publishing..." : "Publish changes"}</button></div>
    </main>
  );
}
