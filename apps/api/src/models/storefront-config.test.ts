import {
  MAXIMUM_HERO_SLIDES,
  createDefaultStorefrontMerchandising,
} from "@jewellery/config";
import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { StorefrontConfigModel } from "./storefront-config.js";

describe("StorefrontConfigModel hero validation", () => {
  it("rejects more than the supported number of hero slides", async () => {
    const configuration = createDefaultStorefrontMerchandising({
      announcement: { enabled: true, text: "Insured delivery." },
      contact: { email: "care@example.test", phone: "+919000000001" },
    });
    const slides = Array.from(
      { length: MAXIMUM_HERO_SLIDES + 1 },
      (_, index) => ({
        alt: `Campaign ${index}`,
        desktopImage: `https://images.example.test/${index}.jpg`,
        enabled: true,
        id: `campaign-${index}`,
        order: index,
      }),
    );
    const document = new StorefrontConfigModel({
      ...configuration,
      brandId: new Types.ObjectId(),
      heroCarousel: { ...configuration.heroCarousel, slides },
    });

    await expect(document.validate()).rejects.toThrow(
      `Hero carousel supports at most ${MAXIMUM_HERO_SLIDES} slides.`,
    );
  });
});
