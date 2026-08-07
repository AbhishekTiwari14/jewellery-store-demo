"use client";

import { CatalogueRouteError } from "../../../../components/catalogue/catalogue-route-error";
import { Container } from "../../../../components/ui/primitives";

type ProductErrorProps = Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>;

export default function ProductError({ error, reset }: ProductErrorProps) {
  return (
    <Container>
      <CatalogueRouteError error={error} retry={reset} />
    </Container>
  );
}
