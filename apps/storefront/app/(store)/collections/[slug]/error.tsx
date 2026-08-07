"use client";

import { CatalogueRouteError } from "../../../../components/catalogue/catalogue-route-error";
import { Container } from "../../../../components/ui/primitives";

type CollectionErrorProps = Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>;

export default function CollectionError({ error, reset }: CollectionErrorProps) {
  return (
    <Container>
      <CatalogueRouteError error={error} retry={reset} />
    </Container>
  );
}
