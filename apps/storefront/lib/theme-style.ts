import type { BrandTheme } from "@jewellery/config";
import type { CSSProperties } from "react";

type BrandThemeVariables = Readonly<{
  "--brand-accent": string;
  "--brand-background": string;
  "--brand-font-body": string;
  "--brand-font-heading": string;
  "--brand-on-accent": string;
  "--brand-on-primary": string;
  "--brand-primary": string;
  "--brand-secondary": string;
  "--brand-text": string;
}>;

export type BrandThemeStyle = CSSProperties & BrandThemeVariables;

function quotedFontFamily(fontFamily: string): string {
  return JSON.stringify(fontFamily);
}

function relativeLuminance(hexColour: string): number {
  const channels = [1, 3, 5].map((offset) =>
    Number.parseInt(hexColour.slice(offset, offset + 2), 16) / 255,
  );
  const linearChannels = channels.map((channel) =>
    channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4,
  );
  const [red = 0, green = 0, blue = 0] = linearChannels;

  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

function contrastRatio(firstColour: string, secondColour: string): number {
  const firstLuminance = relativeLuminance(firstColour);
  const secondLuminance = relativeLuminance(secondColour);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);

  return (lighter + 0.05) / (darker + 0.05);
}

function contrastText(backgroundColour: string): "#16110F" | "#FFFFFF" {
  return contrastRatio(backgroundColour, "#FFFFFF") >=
    contrastRatio(backgroundColour, "#16110F")
    ? "#FFFFFF"
    : "#16110F";
}

function readableBodyText(textColour: string, backgroundColour: string): string {
  return contrastRatio(textColour, backgroundColour) >= 4.5
    ? textColour
    : contrastText(backgroundColour);
}

export function createBrandThemeStyle(theme: BrandTheme): BrandThemeStyle {
  return {
    "--brand-accent": theme.accentColour,
    "--brand-background": theme.backgroundColour,
    "--brand-font-body": `${quotedFontFamily(theme.bodyFontFamily)}, Inter, ui-sans-serif, system-ui, sans-serif`,
    "--brand-font-heading": `${quotedFontFamily(theme.headingFontFamily)}, "Iowan Old Style", Baskerville, Georgia, serif`,
    "--brand-on-accent": contrastText(theme.accentColour),
    "--brand-on-primary": contrastText(theme.primaryColour),
    "--brand-primary": theme.primaryColour,
    "--brand-secondary": theme.secondaryColour,
    "--brand-text": readableBodyText(
      theme.textColour,
      theme.backgroundColour,
    ),
  };
}
