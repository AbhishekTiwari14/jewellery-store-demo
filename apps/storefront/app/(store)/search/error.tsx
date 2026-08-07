"use client";

import { CatalogueRouteError } from "../../../components/catalogue/catalogue-route-error";
import { Container } from "../../../components/ui/primitives";

type SearchErrorProps = Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>;

export default function SearchError({ error, reset }: SearchErrorProps) {
  return (
    <Container>
      <CatalogueRouteError error={error} retry={reset} />
    </Container>
  );
}
