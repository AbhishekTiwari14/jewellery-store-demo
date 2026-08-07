"use client";

import { CatalogueRouteError } from "../../../components/catalogue/catalogue-route-error";
import { Container } from "../../../components/ui/primitives";

type CollectionsErrorProps = Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>;

export default function CollectionsError({
  error,
  reset,
}: CollectionsErrorProps) {
  return (
    <Container>
      <CatalogueRouteError error={error} retry={reset} />
    </Container>
  );
}
