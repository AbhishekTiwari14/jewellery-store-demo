import Link from "next/link";

import { Button } from "../ui/primitives";

type CatalogueEmptyStateProps = Readonly<{
  clearHref: string;
  description?: string;
}>;

export function CatalogueEmptyState({
  clearHref,
  description = "Try a broader search or clear the current filters.",
}: CatalogueEmptyStateProps) {
  return (
    <section className="catalogue-empty" role="status">
      <p className="eyebrow">Nothing matched</p>
      <h2 className="heading">No pieces found.</h2>
      <p className="body-copy">{description}</p>
      <Link className="button button--secondary" href={clearHref}>
        Clear filters
      </Link>
    </section>
  );
}

export function CatalogueLoadingState() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading catalogue"
      className="catalogue-loading"
      role="status"
    >
      <span className="sr-only">Loading catalogue…</span>
      <div className="skeleton catalogue-loading__heading" />
      <div className="catalogue-loading__grid">
        {Array.from({ length: 8 }, (_value, index) => (
          <div className="catalogue-loading__card" key={index}>
            <div className="skeleton catalogue-loading__image" />
            <div className="skeleton catalogue-loading__line" />
            <div className="skeleton catalogue-loading__line catalogue-loading__line--short" />
          </div>
        ))}
      </div>
    </section>
  );
}

type CatalogueErrorStateProps = Readonly<{
  onRetry: () => void;
}>;

export function CatalogueErrorState({ onRetry }: CatalogueErrorStateProps) {
  return (
    <section className="catalogue-empty" role="alert">
      <p className="eyebrow">A brief pause</p>
      <h2 className="heading">The collection could not be loaded.</h2>
      <p className="body-copy">
        Please try again. Your filters and place in the catalogue are preserved.
      </p>
      <Button onClick={onRetry}>Try again</Button>
    </section>
  );
}
