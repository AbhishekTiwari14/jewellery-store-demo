import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductImage } from "../../../../components/catalogue/product-image";
import { ArrowIcon } from "../../../../components/icons";
import {
  Badge,
  ButtonLink,
  Container,
  Eyebrow,
  Heading,
  Section,
  Text,
} from "../../../../components/ui/primitives";
import { getProduct } from "../../../../lib/catalogue";
import { formatMoneyPaise } from "../../../../lib/money";
import { PublicApiError } from "../../../../lib/public-api-client";
import { getStorefrontConfig } from "../../../../lib/storefront-config";

type ProductPageProps = Readonly<{
  params: Promise<{ slug: string }>;
}>;

async function requireProduct(slug: string) {
  try {
    return await getProduct(slug);
  } catch (error: unknown) {
    if (error instanceof PublicApiError && error.statusCode === 404) {
      notFound();
    }

    throw error;
  }
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await requireProduct(slug);

  return {
    description: product.seo.description ?? product.shortDescription,
    title: product.seo.title ?? product.name,
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const [product, { brand }] = await Promise.all([
    requireProduct(slug),
    getStorefrontConfig(),
  ]);
  const startingPrice = formatMoneyPaise(
    product.price.minPricePaise,
    brand.currency,
    brand.locale,
  );
  const priceLabel =
    product.price.minPricePaise === product.price.maxPricePaise
      ? startingPrice
      : `From ${startingPrice}`;

  return (
    <Section className="product-detail">
      <Container>
        <nav aria-label="Breadcrumb" className="breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          {product.collections[0] === undefined ? (
            <Link href="/collections">Collections</Link>
          ) : (
            <Link href={`/collections/${product.collections[0].slug}`}>
              {product.collections[0].name}
            </Link>
          )}
          <span aria-hidden="true">/</span>
          <span aria-current="page">{product.name}</span>
        </nav>

        <div className="product-detail__grid">
          <div className="product-detail__gallery">
            {product.media.map((media, index) => (
              <ProductImage
                alt={media.alt}
                className="product-detail__image"
                eager={index === 0}
                key={`${media.url}-${index}`}
                url={media.url}
              />
            ))}
          </div>

          <div className="product-detail__content">
            <Eyebrow>{product.category}</Eyebrow>
            <Heading as="h1">{product.name}</Heading>
            <p className="product-detail__price">{priceLabel}</p>
            <div className="product-detail__badges">
              {product.badges.map((badge) => (
                <Badge key={badge} tone="accent">
                  {badge}
                </Badge>
              ))}
            </div>
            <Text>{product.description}</Text>

            <section aria-labelledby="variant-heading" className="variant-list">
              <h2 id="variant-heading">Available finishes</h2>
              {product.variants.map((variant) => (
                <article className="variant-card" key={variant.variantId}>
                  <div>
                    <h3>{variant.title}</h3>
                    <p>
                      {[variant.material, variant.colour, variant.finish]
                        .filter(
                          (detail, index, details) =>
                            details.indexOf(detail) === index,
                        )
                        .join(" · ")}
                    </p>
                    {variant.size === undefined ? null : (
                      <p>Size {variant.size}</p>
                    )}
                  </div>
                  <div className="variant-card__price">
                    <strong>
                      {formatMoneyPaise(
                        variant.pricePaise,
                        brand.currency,
                        brand.locale,
                      )}
                    </strong>
                    <span
                      className={
                        variant.availability === "in_stock"
                          ? "availability availability--in-stock"
                          : "availability"
                      }
                    >
                      {variant.availability === "in_stock"
                        ? "In stock"
                        : "Currently unavailable"}
                    </span>
                  </div>
                </article>
              ))}
            </section>

            <div className="product-detail__service">
              <p>Need guidance on size, finish or styling?</p>
              <ButtonLink href={`tel:${brand.contact.phone}`}>
                Speak with client service
                <ArrowIcon className="button__icon" />
              </ButtonLink>
            </div>
          </div>
        </div>
      </Container>
    </Section>
  );
}
