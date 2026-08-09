import type { Metadata } from "next";

import { CartPageContent } from "../../../components/cart/cart-page-content";
import { Container, Section } from "../../../components/ui/primitives";
import { getStorefrontConfig } from "../../../lib/storefront-config";

export const metadata: Metadata = {
  title: "Shopping bag",
};

export default async function CartPage() {
  const { brand } = await getStorefrontConfig();

  return (
    <Section className="cart-page">
      <Container>
        <CartPageContent locale={brand.locale} />
      </Container>
    </Section>
  );
}
