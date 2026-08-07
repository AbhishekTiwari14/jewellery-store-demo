import type { BrandConfig } from "@jewellery/config";
import type { PublicProductCard as PublicProductCardData } from "@jewellery/contracts";
import Link from "next/link";

import { formatMoneyPaise } from "../../lib/money";
import { Badge } from "../ui/primitives";
import { ProductImage } from "./product-image";

type ProductCardProps = Readonly<{
  currency: BrandConfig["currency"];
  locale: BrandConfig["locale"];
  priority?: boolean;
  product: PublicProductCardData;
}>;

export function ProductCard({
  currency,
  locale,
  priority = false,
  product,
}: ProductCardProps) {
  const startingPrice = formatMoneyPaise(
    product.price.minPricePaise,
    currency,
    locale,
  );
  const priceLabel =
    product.price.minPricePaise === product.price.maxPricePaise
      ? startingPrice
      : `From ${startingPrice}`;

  return (
    <article className="product-card">
      <Link
        aria-label={`View ${product.name}`}
        className="product-card__image-link"
        href={`/products/${product.slug}`}
      >
        <ProductImage
          alt={product.media.alt}
          className="product-card__image"
          eager={priority}
          url={product.media.url}
        />
        {product.badges.length === 0 ? null : (
          <span className="product-card__badges">
            {product.badges.slice(0, 2).map((badge) => (
              <Badge key={badge} tone="accent">
                {badge}
              </Badge>
            ))}
          </span>
        )}
      </Link>

      <div className="product-card__body">
        <p className="product-card__category">{product.category}</p>
        <h3>
          <Link href={`/products/${product.slug}`}>{product.name}</Link>
        </h3>
        <p className="product-card__description">{product.shortDescription}</p>
        <div className="product-card__price-row">
          <p>{priceLabel}</p>
          {product.price.minCompareAtPricePaise === undefined ? null : (
            <del>
              {formatMoneyPaise(
                product.price.minCompareAtPricePaise,
                currency,
                locale,
              )}
            </del>
          )}
        </div>
        {product.availability === "out_of_stock" ? (
          <p className="product-card__availability">Currently unavailable</p>
        ) : null}
      </div>
    </article>
  );
}
