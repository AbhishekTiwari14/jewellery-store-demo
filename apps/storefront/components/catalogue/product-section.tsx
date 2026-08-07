import type { BrandConfig } from "@jewellery/config";
import type { PublicProductCard } from "@jewellery/contracts";
import Link from "next/link";

import { ArrowIcon } from "../icons";
import { Container, Eyebrow, Heading, Section, Text } from "../ui/primitives";
import { ProductGrid } from "./product-grid";

type ProductSectionProps = Readonly<{
  brand: Pick<BrandConfig, "currency" | "locale">;
  eyebrow: string;
  href: string;
  products: readonly PublicProductCard[];
  text: string;
  title: string;
}>;

export function ProductSection({
  brand,
  eyebrow,
  href,
  products,
  text,
  title,
}: ProductSectionProps) {
  if (products.length === 0) {
    return null;
  }

  return (
    <Section className="catalogue-section">
      <Container>
        <div className="catalogue-section__heading">
          <div>
            <Eyebrow>{eyebrow}</Eyebrow>
            <Heading>{title}</Heading>
            <Text>{text}</Text>
          </div>
          <Link className="text-link" href={href}>
            View all
            <ArrowIcon className="button__icon" />
          </Link>
        </div>
        <ProductGrid
          currency={brand.currency}
          locale={brand.locale}
          products={products}
        />
      </Container>
    </Section>
  );
}
