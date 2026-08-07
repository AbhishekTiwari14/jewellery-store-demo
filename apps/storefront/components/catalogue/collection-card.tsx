import type { PublicCollectionSummary } from "@jewellery/contracts";
import Link from "next/link";

import { ArrowIcon } from "../icons";
import { ProductImage } from "./product-image";

type CollectionCardProps = Readonly<{
  collection: PublicCollectionSummary;
  priority?: boolean;
}>;

export function CollectionCard({
  collection,
  priority = false,
}: CollectionCardProps) {
  return (
    <article className="collection-card">
      <Link href={`/collections/${collection.slug}`}>
        <div className="collection-card__media">
          {collection.heroImageUrl === undefined ? (
            <div aria-hidden="true" className="collection-card__placeholder" />
          ) : (
            <ProductImage
              alt=""
              className="collection-card__image"
              eager={priority}
              url={collection.heroImageUrl}
            />
          )}
        </div>
        <div className="collection-card__body">
          <div>
            <p>{collection.productCount} pieces</p>
            <h3>{collection.name}</h3>
          </div>
          <ArrowIcon className="collection-card__arrow" />
        </div>
        <p className="collection-card__description">{collection.description}</p>
      </Link>
    </article>
  );
}
