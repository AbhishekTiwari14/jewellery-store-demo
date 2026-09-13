import type { Metadata } from "next";

import { CheckoutPageContent } from "../../../components/checkout/checkout-page-content";
import { Container, Section } from "../../../components/ui/primitives";
import { getStorefrontConfig } from "../../../lib/storefront-config";

export const metadata: Metadata = {
  title: "Checkout",
};

export default async function CheckoutPage() {
  const { brand, demoMode, merchandising, paymentMode } = await getStorefrontConfig();

  return (
    <Section className="checkout-page">
      <Container>
        <CheckoutPageContent brandName={brand.name} demoMode={demoMode} discountCodesEnabled={brand.features.discountCodesEnabled} locale={brand.locale} paymentMode={paymentMode} storeMode={merchandising.storeMode} />
      </Container>
    </Section>
  );
}
