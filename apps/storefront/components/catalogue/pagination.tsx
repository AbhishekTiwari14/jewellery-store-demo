import type { ProductListQuery } from "@jewellery/contracts";
import Link from "next/link";

import { catalogueQueryToSearchParams } from "../../lib/catalogue";

type PaginationProps = Readonly<{
  basePath: string;
  omitCollection?: boolean;
  query: ProductListQuery;
  totalPages: number;
}>;

export function buildPageHref(
  basePath: string,
  query: ProductListQuery,
  page: number,
  omitCollection = false,
): string {
  const params = catalogueQueryToSearchParams({ ...query, page });

  if (omitCollection) {
    params.delete("collection");
  }

  const search = params.toString();
  return search.length === 0 ? basePath : `${basePath}?${search}`;
}

export function CataloguePagination({
  basePath,
  omitCollection = false,
  query,
  totalPages,
}: PaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  const firstPage = Math.max(1, query.page - 2);
  const lastPage = Math.min(totalPages, query.page + 2);
  const pages = Array.from(
    { length: lastPage - firstPage + 1 },
    (_value, index) => firstPage + index,
  );

  return (
    <nav aria-label="Catalogue pagination" className="catalogue-pagination">
      {query.page > 1 ? (
        <Link
          href={buildPageHref(
            basePath,
            query,
            query.page - 1,
            omitCollection,
          )}
          rel="prev"
        >
          Previous
        </Link>
      ) : (
        <span aria-disabled="true">Previous</span>
      )}

      <div className="catalogue-pagination__pages">
        {pages.map((page) =>
          page === query.page ? (
            <span aria-current="page" key={page}>
              {page}
            </span>
          ) : (
            <Link
              href={buildPageHref(basePath, query, page, omitCollection)}
              key={page}
            >
              {page}
            </Link>
          ),
        )}
      </div>

      {query.page < totalPages ? (
        <Link
          href={buildPageHref(
            basePath,
            query,
            query.page + 1,
            omitCollection,
          )}
          rel="next"
        >
          Next
        </Link>
      ) : (
        <span aria-disabled="true">Next</span>
      )}
    </nav>
  );
}
