import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowIcon } from "../../../../components/icons";
import { ProductGallery } from "../../../../components/product/product-gallery";
import { ProductPurchasePanel } from "../../../../components/product/product-purchase-panel";
import { ProductViewTracker } from "../../../../components/analytics/product-view-tracker";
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
  const [product, { brand, merchandising }] = await Promise.all([
    requireProduct(slug),
    getStorefrontConfig(),
  ]);

  return (
    <Section className="product-detail">
      <ProductViewTracker productId={product.productId} slug={product.slug} />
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
          <ProductGallery media={product.media} productName={product.name} />

          <div className="product-detail__content">
            <Eyebrow>{product.category}</Eyebrow>
            <Heading as="h1">{product.name}</Heading>
            <div className="product-detail__badges">
              {product.badges.map((badge) => (
                <Badge key={badge} tone="accent">
                  {badge}
                </Badge>
              ))}
            </div>
            <Text>{product.description}</Text>

            <ProductPurchasePanel
              currency={brand.currency}
              locale={brand.locale}
              productId={product.productId}
              productName={product.name}
              storeMode={merchandising.storeMode}
              enquiryContact={merchandising.floatingContact.enabled
                ? merchandising.floatingContact
                : {
                    contact: brand.contact.whatsappPhone ?? brand.contact.phone,
                    enabled: true,
                    type: brand.contact.whatsappPhone === undefined ? "phone" : "whatsapp",
                  }}
              variants={product.variants}
            />

            <section
              aria-labelledby="product-details-heading"
              className="product-facts"
            >
              <h2 id="product-details-heading">The details</h2>
              <dl>
                <div>
                  <dt>Designed for</dt>
                  <dd>{product.category}</dd>
                </div>
                <div>
                  <dt>Finishes</dt>
                  <dd>{product.variants.length} considered options</dd>
                </div>
                <div>
                  <dt>Collection</dt>
                  <dd>{product.collections[0]?.name ?? "Signature edit"}</dd>
                </div>
              </dl>
              {product.tags.length === 0 ? null : (
                <p className="product-facts__tags">{product.tags.join(" · ")}</p>
              )}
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
