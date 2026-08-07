import { productListQuerySchema } from "@jewellery/contracts";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  catalogueFacetsFixture,
  collectionFixture,
  productCardFixture,
} from "../../test/catalogue-fixture";
import { CatalogueControls } from "./catalogue-controls";
import { CollectionCard } from "./collection-card";
import { CataloguePagination } from "./pagination";
import { ProductCard } from "./product-card";

describe("catalogue components", () => {
  it("renders only the public product-card presentation", () => {
    render(
      <ProductCard
        currency="INR"
        locale="en-IN"
        product={productCardFixture}
      />,
    );

    expect(screen.getByRole("link", { name: "View Moonstone Ring" })).toHaveAttribute(
      "href",
      "/products/moonstone-ring",
    );
    expect(screen.getByText("₹38,500")).toBeInTheDocument();
    expect(screen.queryByText(/inventory/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/sku/i)).not.toBeInTheDocument();
  });

  it("links collection cards to their public detail route", () => {
    render(<CollectionCard collection={collectionFixture} />);

    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/collections/moonlit-forms",
    );
    expect(screen.getByText("8 pieces")).toBeInTheDocument();
  });

  it("renders responsive filter forms with the selected state", () => {
    const query = productListQuerySchema.parse({
      category: "rings",
      inStock: "true",
      q: "moonstone",
      sort: "relevance",
    });

    render(
      <CatalogueControls
        action="/search"
        facets={catalogueFacetsFixture}
        query={query}
        showSearch
      />,
    );

    expect(screen.getAllByLabelText("Search")).toHaveLength(2);
    expect(screen.getAllByLabelText("Category")[0]).toHaveValue("rings");
    expect(screen.getAllByLabelText("Availability")[0]).toHaveValue("true");
    expect(screen.getAllByLabelText("Sort by")[0]).toHaveValue("relevance");
  });

  it("preserves filters in pagination links", () => {
    const query = productListQuerySchema.parse({
      category: "rings",
      page: "2",
      q: "gold",
      sort: "newest",
    });

    render(
      <CataloguePagination
        basePath="/search"
        query={query}
        totalPages={4}
      />,
    );

    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/search?q=gold&category=rings&page=3&sort=newest",
    );
    expect(screen.getByText("2")).toHaveAttribute("aria-current", "page");
  });
});
