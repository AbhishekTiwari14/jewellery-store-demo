"use client";

import { ErrorState } from "../components/system-state";
import "./globals.css";

type GlobalErrorProps = Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
}>;

export default function GlobalError({ error, retry }: GlobalErrorProps) {
  return (
    <html lang="en">
      <body className="global-error-body">
        <title>Storefront unavailable</title>
        <ErrorState
          {...(error.digest === undefined
            ? {}
            : { errorReference: error.digest })}
          onRetry={retry}
        />
      </body>
    </html>
  );
}
