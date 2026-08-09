import { publicCartSchema } from "@jewellery/contracts";

export const emptyCartFixture = publicCartSchema.parse({
  currency: "INR",
  hasInvalidItems: false,
  itemCount: 0,
  items: [],
  subtotalPaise: 0,
});

export const cartFixture = publicCartSchema.parse({
  currency: "INR",
  hasInvalidItems: false,
  itemCount: 1,
  items: [
    {
      compareAtPricePaise: 4_500_000,
      image: {
        alt: "Moonstone ring",
        url: "https://images.example.test/product.jpg",
      },
      lineTotalPaise: 3_850_000,
      name: "Moonstone Ring",
      productId: "65a000000000000000000002",
      quantity: 1,
      slug: "moonstone-ring",
      status: "available",
      unitPricePaise: 3_850_000,
      variant: {
        colour: "Warm Gold",
        finish: "Polished",
        material: "18K Gold Vermeil",
        title: "Warm Gold",
      },
      variantId: "65a000000000000000000003",
    },
  ],
  subtotalPaise: 3_850_000,
});
