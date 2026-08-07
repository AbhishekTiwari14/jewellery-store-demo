import type { BrandConfig } from "@jewellery/config";
import type { PublicProductCard as PublicProductCardData } from "@jewellery/contracts";

import { ProductCard } from "./product-card";

type ProductGridProps = Readonly<{
  currency: BrandConfig["currency"];
  locale: BrandConfig["locale"];
  products: readonly PublicProductCardData[];
}>;

export function ProductGrid({ currency, locale, products }: ProductGridProps) {
  return (
    <div className="product-grid">
      {products.map((product, index) => (
        <ProductCard
          currency={currency}
          key={product.productId}
          locale={locale}
          priority={index < 2}
          product={product}
        />
      ))}
    </div>
  );
}
