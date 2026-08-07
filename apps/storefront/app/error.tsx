"use client";

import { ErrorState } from "../components/system-state";
import { Container } from "../components/ui/primitives";

type StorefrontErrorProps = Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>;

export default function StorefrontError({
  error,
  retry,
}: StorefrontErrorProps) {
  return (
    <Container>
      <ErrorState
        {...(error.digest === undefined
          ? {}
          : { errorReference: error.digest })}
        onRetry={retry}
      />
    </Container>
  );
}
