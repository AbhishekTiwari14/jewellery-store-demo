import { Button } from "./ui/primitives";

type ErrorStateProps = Readonly<{
  errorReference?: string;
  onRetry: () => void;
}>;

export function ErrorState({ errorReference, onRetry }: ErrorStateProps) {
  return (
    <section aria-labelledby="storefront-error-title" className="system-state">
      <p className="eyebrow">A brief pause</p>
      <h1 className="heading" id="storefront-error-title">
        The storefront is temporarily unavailable.
      </h1>
      <p className="body-copy">
        We could not load the store configuration. Please try again in a moment.
      </p>
      {errorReference === undefined ? null : (
        <p className="system-state__reference">Reference: {errorReference}</p>
      )}
      <Button onClick={onRetry}>Try again</Button>
    </section>
  );
}

export function LoadingState() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading storefront"
      className="loading-state"
      role="status"
    >
      <span className="sr-only">Loading storefront…</span>
      <div className="loading-state__copy">
        <span className="skeleton skeleton--eyebrow" />
        <span className="skeleton skeleton--title" />
        <span className="skeleton skeleton--title-short" />
        <span className="skeleton skeleton--body" />
        <span className="skeleton skeleton--button" />
      </div>
      <div className="skeleton loading-state__visual" />
    </section>
  );
}
