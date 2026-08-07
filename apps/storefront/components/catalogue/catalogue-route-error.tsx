"use client";

import { useEffect } from "react";

import { CatalogueErrorState } from "./catalogue-states";

type CatalogueRouteErrorProps = Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>;

export function CatalogueRouteError({
  error,
  retry,
}: CatalogueRouteErrorProps) {
  useEffect(() => {
    console.error("Catalogue route rendering failed.", error);
  }, [error]);

  return <CatalogueErrorState onRetry={retry} />;
}
