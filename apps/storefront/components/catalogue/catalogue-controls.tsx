import type {
  CatalogueFacets,
  ProductListQuery,
} from "@jewellery/contracts";
import Link from "next/link";

import { Button } from "../ui/primitives";

type CatalogueControlsProps = Readonly<{
  action: string;
  facets: CatalogueFacets;
  query: ProductListQuery;
  showSearch?: boolean;
}>;

const sortLabels: Readonly<Record<ProductListQuery["sort"], string>> = {
  featured: "Featured",
  relevance: "Most relevant",
  newest: "Newest first",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  "name-asc": "Name: A to Z",
};

function categoryLabel(category: string): string {
  return `${category.charAt(0).toUpperCase()}${category.slice(1)}`;
}

function FilterForm({
  action,
  facets,
  idPrefix,
  query,
  showSearch,
}: CatalogueControlsProps & Readonly<{ idPrefix: string }>) {
  return (
    <form action={action} className="catalogue-filter-form" method="get">
      {query.collection === undefined ? null : (
        <input name="collection" type="hidden" value={query.collection} />
      )}
      {query.pageSize === 12 ? null : (
        <input name="pageSize" type="hidden" value={query.pageSize} />
      )}

      {showSearch === true ? (
        <div className="filter-field filter-field--search">
          <label htmlFor={`${idPrefix}-q`}>Search</label>
          <input
            defaultValue={query.q}
            id={`${idPrefix}-q`}
            maxLength={120}
            name="q"
            placeholder="Ring, moonstone, pendant…"
            type="search"
          />
        </div>
      ) : null}

      <div className="filter-field">
        <label htmlFor={`${idPrefix}-category`}>Category</label>
        <select
          defaultValue={query.category ?? ""}
          id={`${idPrefix}-category`}
          name="category"
        >
          <option value="">All categories</option>
          {facets.categories.map((category) => (
            <option key={category} value={category}>
              {categoryLabel(category)}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-field">
        <label htmlFor={`${idPrefix}-material`}>Material</label>
        <select
          defaultValue={query.material ?? ""}
          id={`${idPrefix}-material`}
          name="material"
        >
          <option value="">All materials</option>
          {facets.materials.map((material) => (
            <option key={material} value={material}>
              {material}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-field">
        <label htmlFor={`${idPrefix}-colour`}>Colour</label>
        <select
          defaultValue={query.colour ?? ""}
          id={`${idPrefix}-colour`}
          name="colour"
        >
          <option value="">All colours</option>
          {facets.colours.map((colour) => (
            <option key={colour} value={colour}>
              {colour}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-field">
        <label htmlFor={`${idPrefix}-stock`}>Availability</label>
        <select
          defaultValue={
            query.inStock === undefined ? "" : String(query.inStock)
          }
          id={`${idPrefix}-stock`}
          name="inStock"
        >
          <option value="">All pieces</option>
          <option value="true">In stock</option>
          <option value="false">Currently unavailable</option>
        </select>
      </div>

      <div className="filter-field">
        <label htmlFor={`${idPrefix}-sort`}>Sort by</label>
        <select defaultValue={query.sort} id={`${idPrefix}-sort`} name="sort">
          {Object.entries(sortLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="catalogue-filter-form__actions">
        <Button type="submit">Apply</Button>
        <Link className="button button--text" href={action}>
          Clear filters
        </Link>
      </div>
    </form>
  );
}

export function CatalogueControls(props: CatalogueControlsProps) {
  return (
    <>
      <aside
        aria-label="Catalogue filters"
        className="catalogue-controls catalogue-controls--desktop"
      >
        <FilterForm {...props} idPrefix="desktop-filter" />
      </aside>
      <details className="catalogue-controls catalogue-controls--mobile">
        <summary>Filters and sorting</summary>
        <FilterForm {...props} idPrefix="mobile-filter" />
      </details>
    </>
  );
}
