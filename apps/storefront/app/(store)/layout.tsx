import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";

import { StorefrontShell } from "../../components/storefront-shell";
import { getStorefrontConfig } from "../../lib/storefront-config";
import { createBrandThemeStyle } from "../../lib/theme-style";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const { brand, demoMode } = await getStorefrontConfig();
    const description = brand.seo?.description ?? brand.tagline ?? `Discover the considered jewellery of ${brand.name}.`;
    const title = brand.seo?.title ?? brand.name;

    return {
      description,
      ...(brand.faviconUrl === undefined
        ? {}
        : { icons: { icon: brand.faviconUrl } }),
      openGraph: {
        description,
        ...(brand.seo?.ogImageUrl === undefined ? {} : { images: [brand.seo.ogImageUrl] }),
        locale: brand.locale.replace("-", "_"),
        siteName: brand.name,
        title,
        type: "website",
      },
      robots: demoMode
        ? { follow: false, index: false }
        : { follow: true, index: true },
      title: {
        default: title,
        template: `%s | ${brand.name}`,
      },
    };
  } catch (error: unknown) {
    unstable_rethrow(error);
    console.error("Unable to generate storefront metadata.", error);

    return {
      description: "The storefront is temporarily unavailable.",
      robots: { follow: false, index: false },
      title: "Storefront unavailable",
    };
  }
}

type StoreLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default async function StoreLayout({ children }: StoreLayoutProps) {
  const { brand, demoMode, merchandising } = await getStorefrontConfig();

  return (
    <div className="brand-theme-root" style={createBrandThemeStyle(brand.theme)}>
      <StorefrontShell
        brand={brand}
        demoMode={demoMode}
        merchandising={merchandising}
      >
        {children}
      </StorefrontShell>
    </div>
  );
}
