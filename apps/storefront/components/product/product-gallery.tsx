"use client";

import type { PublicProductMedia } from "@jewellery/contracts";
import { useState } from "react";

import { ProductImage } from "../catalogue/product-image";

export function ProductGallery({
  media,
  productName,
}: Readonly<{
  media: readonly PublicProductMedia[];
  productName: string;
}>) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selected = media[selectedIndex] ?? media[0];

  if (selected === undefined) return null;

  return (
    <section aria-label={`${productName} image gallery`} className="product-gallery">
      <figure className="product-gallery__main">
        <ProductImage alt={selected.alt} eager url={selected.url} />
        <figcaption className="sr-only">
          Image {selectedIndex + 1} of {media.length}: {selected.alt}
        </figcaption>
      </figure>
      <div aria-label="Choose product image" className="product-gallery__thumbnails">
        {media.map((image, index) => (
          <button
            aria-label={`Show image ${index + 1}: ${image.alt}`}
            aria-pressed={selectedIndex === index}
            key={`${image.url}-${index}`}
            onClick={() => setSelectedIndex(index)}
            type="button"
          >
            <ProductImage alt="" url={image.url} />
          </button>
        ))}
      </div>
    </section>
  );
}
