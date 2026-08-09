import type { Metadata } from "next";

import { OrderConfirmationContent } from "../../../components/order/order-confirmation-content";
import { Container, Section } from "../../../components/ui/primitives";
import { getStorefrontConfig } from "../../../lib/storefront-config";

export const metadata: Metadata = { robots: { follow: false, index: false }, title: "Order confirmation" };

type OrderConfirmationPageProps = Readonly<{
  searchParams: Promise<Readonly<{ token?: string | string[] }>>;
}>;

export default async function OrderConfirmationPage({ searchParams }: OrderConfirmationPageProps) {
  const [{ brand }, query] = await Promise.all([getStorefrontConfig(), searchParams]);
  const token = typeof query.token === "string" ? query.token : undefined;

  return (
    <Section className="order-page">
      <Container>
        <OrderConfirmationContent locale={brand.locale} {...(token === undefined ? {} : { token })} />
      </Container>
    </Section>
  );
}
