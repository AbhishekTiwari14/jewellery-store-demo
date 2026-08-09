import { publicOrderExperienceSchema } from "@jewellery/contracts";

export const orderFixture = publicOrderExperienceSchema.parse({
  createdAt: "2026-08-10T08:00:00.000Z",
  currency: "INR",
  discountPaise: 0,
  fulfilmentStatus: "unfulfilled",
  items: [
    {
      imageUrl: "https://images.example.test/moonstone-ring.jpg",
      lineTotalPaise: 3_850_000,
      productName: "Moonstone Ring",
      quantity: 1,
      unitPricePaise: 3_850_000,
      variant: {
        colour: "Warm Gold",
        finish: "Polished",
        material: "18K Gold Vermeil",
        title: "Warm Gold",
      },
    },
  ],
  orderNumber: "ORD-2026-ABCDEF1234",
  orderStatus: "confirmed",
  paymentStatus: "paid",
  placedAt: "2026-08-10T08:01:00.000Z",
  shippingPaise: 0,
  subtotalPaise: 3_850_000,
  taxPaise: 0,
  timeline: {
    fulfilment: [
      {
        label: "Order confirmed",
        occurredAt: "2026-08-10T08:01:00.000Z",
        state: "completed",
      },
      { label: "Preparing your order", state: "current" },
      { label: "Packed with care", state: "upcoming" },
    ],
    payment: [
      {
        label: "Order received",
        occurredAt: "2026-08-10T08:00:00.000Z",
        state: "completed",
      },
      {
        label: "Payment confirmed",
        occurredAt: "2026-08-10T08:01:00.000Z",
        state: "completed",
      },
    ],
  },
  totalPaise: 3_850_000,
});
