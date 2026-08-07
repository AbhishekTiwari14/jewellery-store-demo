import {
  catalogueFacetsSchema,
  publicCollectionSummarySchema,
  publicProductCardSchema,
} from "@jewellery/contracts";

export const collectionFixture = publicCollectionSummarySchema.parse({
  collectionId: "65a000000000000000000001",
  description: "A considered collection.",
  heroImageUrl: "https://images.example.test/collection.jpg",
  isFeatured: true,
  name: "Moonlit Forms",
  productCount: 8,
  slug: "moonlit-forms",
});

export const productCardFixture = publicProductCardSchema.parse({
  availability: "in_stock",
  badges: ["Bestseller"],
  category: "rings",
  media: {
    alt: "Moonstone ring",
    url: "https://images.example.test/product.jpg",
  },
  name: "Moonstone Ring",
  price: {
    maxPricePaise: 3_850_000,
    minCompareAtPricePaise: 4_500_000,
    minPricePaise: 3_850_000,
  },
  productId: "65a000000000000000000002",
  publishedAt: "2026-01-15T06:30:00.000Z",
  shortDescription: "A luminous ring.",
  slug: "moonstone-ring",
});

export const catalogueFacetsFixture = catalogueFacetsSchema.parse({
  categories: ["rings"],
  colours: ["Warm Gold"],
  materials: ["18K Gold Vermeil"],
  priceRange: {
    maxPricePaise: 3_850_000,
    minPricePaise: 3_850_000,
  },
});
