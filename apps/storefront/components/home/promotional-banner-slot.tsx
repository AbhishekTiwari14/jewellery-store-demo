import type {
  PromotionalBannerConfiguration,
  StorefrontBannerPlacement,
} from "@jewellery/config";
import Link from "next/link";

import { ProductImage } from "../catalogue/product-image";
import { Container } from "../ui/primitives";

type PromotionalBannerSlotProps = Readonly<{
  banners: readonly PromotionalBannerConfiguration[];
  placement: StorefrontBannerPlacement;
}>;

export function PromotionalBannerSlot({
  banners,
  placement,
}: PromotionalBannerSlotProps) {
  const visibleBanners = banners
    .filter(
      (banner) =>
        banner.enabled &&
        banner.placement === placement &&
        banner.desktopImage !== "",
    )
    .sort(
      (left, right) =>
        left.order - right.order || left.id.localeCompare(right.id),
    );

  if (visibleBanners.length === 0) return null;

  return (
    <div className="promotional-banner-slot" data-placement={placement}>
      <Container className="promotional-banner-slot__inner">
        {visibleBanners.map((banner) => {
          const picture = (
            <picture className="promotional-banner__picture">
              {banner.mobileImage === undefined ? null : (
                <source
                  media="(max-width: 41.999rem)"
                  srcSet={banner.mobileImage}
                />
              )}
              <ProductImage
                alt={banner.alt}
                className="promotional-banner__image"
                url={banner.desktopImage}
              />
            </picture>
          );

          return (
            <div className="promotional-banner" key={banner.id}>
              {banner.href === undefined ? (
                picture
              ) : (
                <Link className="promotional-banner__link" href={banner.href}>
                  {picture}
                </Link>
              )}
            </div>
          );
        })}
      </Container>
    </div>
  );
}
