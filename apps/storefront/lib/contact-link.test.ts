import { describe, expect, it } from "vitest";

import { createContactHref } from "./contact-link";

describe("createContactHref", () => {
  it("encodes product variables safely in WhatsApp messages", () => {
    const href = createContactHref({ contact: "+919876543210", enabled: true, type: "whatsapp", defaultMessage: "Hi, {{productName}}\n{{productUrl}}" }, { productName: "Gold & Pearl", productUrl: "https://shop.example.test/products/gold-pearl?ref=a&b=c" });
    expect(href).toBe("https://wa.me/919876543210?text=Hi%2C%20Gold%20%26%20Pearl%0Ahttps%3A%2F%2Fshop.example.test%2Fproducts%2Fgold-pearl%3Fref%3Da%26b%3Dc");
  });

  it("does not expose unresolved product variables in a generic floating link", () => {
    expect(createContactHref({ contact: "+919876543210", enabled: true, type: "whatsapp", defaultMessage: "Ask about {{productName}}" })).toBe("https://wa.me/919876543210");
  });
});
