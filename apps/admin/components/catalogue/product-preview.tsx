"use client";

import { formatInr, type AdminProductView } from "@jewellery/contracts";
import { useEffect, useState } from "react";

import { getAdminProduct } from "../../lib/admin-api-client";

export function ProductPreview({ entityId }: Readonly<{ entityId: string }>) {
  const [product, setProduct] = useState<AdminProductView>();
  const [error, setError] = useState<string>();
  useEffect(() => { let active = true; getAdminProduct(entityId).then((value) => { if (active) setProduct(value); }).catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "Preview could not be loaded."); }); return () => { active = false; }; }, [entityId]);
  if (error !== undefined) return <main className="catalogue-page" role="alert">{error}</main>;
  if (product === undefined) return <main aria-busy="true" className="catalogue-page">Preparing storefront preview…</main>;
  const active = product.variants.filter((variant) => variant.isActive);
  return (
    <main className="preview-page">
      <div className="preview-banner">Secure storefront preview · {product.status}</div>
      <div className="preview-layout">
        <div className="preview-gallery">
          {product.media.length === 0 ? <div>No media yet</div> : product.media.map((media) => (
            // Catalogue managers can preview arbitrary HTTPS media URLs before storefront publication.
            // eslint-disable-next-line @next/next/no-img-element
            <img alt={media.alt} key={media.url} src={media.url} />
          ))}
        </div>
        <section>
          <p className="eyebrow">{product.category}</p>
          <h1>{product.name}</h1>
          <p className="preview-price">{active[0] === undefined ? "No active variants" : `From ${formatInr(active[0].pricePaise)}`}</p>
          <p>{product.shortDescription}</p>
          <div className="preview-variants">{active.map((variant) => <span key={variant.variantId}>{variant.title}</span>)}</div>
          <div className="preview-description">{product.description}</div>
        </section>
      </div>
    </main>
  );
}
