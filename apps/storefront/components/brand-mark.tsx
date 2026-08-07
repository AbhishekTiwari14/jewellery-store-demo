import type { BrandConfig } from "@jewellery/config";

type BrandMarkProps = Readonly<{
  brand: Pick<BrandConfig, "logoUrl" | "name">;
}>;

export function BrandMark({ brand }: BrandMarkProps) {
  if (brand.logoUrl !== undefined) {
    return (
      // The logo host is configured at runtime, so a browser image avoids a broad Next.js remote-image allowlist.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt={brand.name}
        className="brand-mark__image"
        decoding="async"
        height="48"
        src={brand.logoUrl}
        width="180"
      />
    );
  }

  return <span className="brand-mark__wordmark">{brand.name}</span>;
}
