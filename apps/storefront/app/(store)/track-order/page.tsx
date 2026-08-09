import type { Metadata } from "next";

import { OrderTrackingContent } from "../../../components/order/order-tracking-content";
import { Container, Section } from "../../../components/ui/primitives";
import { getStorefrontConfig } from "../../../lib/storefront-config";

export const metadata: Metadata = { title: "Track order" };

export default async function TrackOrderPage() {
  const { brand } = await getStorefrontConfig();

  return (
    <Section className="order-page">
      <Container>
        <OrderTrackingContent locale={brand.locale} />
      </Container>
    </Section>
  );
}
