import type {
  BrandConfig,
  PublicStorefrontMerchandising,
} from "@jewellery/config";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrandMark } from "./brand-mark";
import {
  ConversationIcon,
  FacetIcon,
  ParcelIcon,
} from "./icons";
import { StorefrontHeader } from "./storefront-header";
import { CartProvider } from "./cart/cart-provider";
import { AnalyticsProvider } from "./analytics/analytics-provider";
import { AnnouncementBar } from "./announcement-bar";
import { PromotionalPopup } from "./promotional-popup";
import { FloatingContact } from "./floating-contact";
import { StoreNotice } from "./store-notice";
import { Container } from "./ui/primitives";
import { createContactHref } from "../lib/contact-link";

type StorefrontShellProps = Readonly<{
  brand: BrandConfig;
  children: ReactNode;
  demoMode: boolean;
  merchandising: Pick<
    PublicStorefrontMerchandising,
    "announcementBar" | "floatingContact" | "promoPopup" | "storeMode" | "storeNotice"
  >;
}>;

function DemoBanner() {
  return (
    <div className="demo-banner" role="status">
      <Container>
        <p>
          <strong>Demonstration store</strong>
          <span aria-hidden="true">·</span>
          No real orders or payments are processed.
        </p>
      </Container>
    </div>
  );
}

const trustIcons = [FacetIcon, ParcelIcon, ConversationIcon] as const;
function TrustStrip({ brand }: Readonly<{ brand: BrandConfig }>) {
  return (
    <section aria-label="Store service commitments" className="trust-strip" id="service">
      <Container className="trust-strip__grid">
        {brand.content.trustItems.map((item, index) => {
          const Icon = trustIcons[index % trustIcons.length] ?? FacetIcon;

          return (
            <div className="trust-item" key={item.title}>
              <Icon className="trust-item__icon" />
              <div>
                <h2>{item.title}</h2>
                <p>{item.body}</p>
              </div>
            </div>
          );
        })}
      </Container>
    </section>
  );
}

function Footer({
  brand,
  demoMode,
}: Readonly<{ brand: BrandConfig; demoMode: boolean }>) {
  const whatsappUrl =
    brand.contact.whatsappPhone === undefined
      ? undefined
      : createContactHref({ contact: brand.contact.whatsappPhone, enabled: true, type: "whatsapp" });
  const copyrightName = brand.legalName ?? brand.name;

  return (
    <footer className="site-footer" id="contact">
      <Container>
        <div className="site-footer__top">
          <div className="site-footer__identity">
            <Link className="brand-mark brand-mark--footer" href="/">
              <BrandMark brand={brand} />
            </Link>
            {brand.tagline === undefined ? null : <p>{brand.tagline}</p>}
            <p>{brand.content.footerDescription}</p>
          </div>

          <div className="site-footer__links">
            <div>
              <h2>Explore</h2>
              <Link href="/">Home</Link>
              <Link href="/collections">Collections</Link>
              <Link href="/search">Search</Link>
              <Link href="/track-order">Track order</Link>
              <Link href="/#service">Our service</Link>
            </div>
            <div>
              <h2>Client care</h2>
              <a href={`mailto:${brand.contact.email}`}>{brand.contact.email}</a>
              <a href={`tel:${brand.contact.phone}`}>{brand.contact.phone}</a>
              {whatsappUrl === undefined ? null : (
                <a href={whatsappUrl}>WhatsApp</a>
              )}
              {brand.contact.instagramUrl === undefined ? null : (
                <a href={brand.contact.instagramUrl}>Instagram</a>
              )}
              {brand.contact.facebookUrl === undefined ? null : <a href={brand.contact.facebookUrl}>Facebook</a>}
              {brand.contact.pinterestUrl === undefined ? null : <a href={brand.contact.pinterestUrl}>Pinterest</a>}
              {brand.contact.youtubeUrl === undefined ? null : <a href={brand.contact.youtubeUrl}>YouTube</a>}
            </div>
          </div>
        </div>

        <div className="site-footer__bottom">
          <p>
            © {new Date().getFullYear()} {copyrightName}
          </p>
          {demoMode ? <p>Demonstration environment</p> : null}
        </div>
      </Container>
    </footer>
  );
}

export function StorefrontShell({
  brand,
  children,
  demoMode,
  merchandising,
}: StorefrontShellProps) {
  return (
    <AnalyticsProvider
      analyticsEnabled={brand.features.analyticsEnabled}
      {...(process.env.NEXT_PUBLIC_MIXPANEL_TOKEN === undefined
        ? {}
        : { mixpanelToken: process.env.NEXT_PUBLIC_MIXPANEL_TOKEN })}
    >
      <CartProvider locale={brand.locale} storeMode={merchandising.storeMode}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {demoMode ? <DemoBanner /> : null}
      <AnnouncementBar announcement={merchandising.announcementBar} />
      <StorefrontHeader brand={brand} />
      <StoreNotice mode={merchandising.storeMode} notice={merchandising.storeNotice} />
      <main id="main-content">{children}</main>
      <TrustStrip brand={brand} />
      <Footer brand={brand} demoMode={demoMode} />
      {merchandising.promoPopup.enabled ? (
        <PromotionalPopup popup={merchandising.promoPopup} />
      ) : null}
      <FloatingContact contact={merchandising.floatingContact} />
      </CartProvider>
    </AnalyticsProvider>
  );
}
