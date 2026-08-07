import { describe, expect, it } from "vitest";

import { brandFixture } from "../test/brand-fixture";
import { createBrandThemeStyle } from "./theme-style";

describe("createBrandThemeStyle", () => {
  it("maps API theme values to storefront CSS variables", () => {
    const style = createBrandThemeStyle(brandFixture.theme);

    expect(style["--brand-primary"]).toBe("#241B18");
    expect(style["--brand-accent"]).toBe("#B8894A");
    expect(style["--brand-font-heading"]).toContain('"Georgia"');
    expect(style["--brand-on-primary"]).toBe("#FFFFFF");
  });

  it("selects readable foregrounds for light brand colours", () => {
    const style = createBrandThemeStyle({
      ...brandFixture.theme,
      accentColour: "#FFFFFF",
      primaryColour: "#FFFFFF",
      textColour: "#FAF7F2",
    });

    expect(style["--brand-on-accent"]).toBe("#16110F");
    expect(style["--brand-on-primary"]).toBe("#16110F");
    expect(style["--brand-text"]).toBe("#16110F");
  });
});
