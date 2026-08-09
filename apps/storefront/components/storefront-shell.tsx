import type { BrandConfig } from "@jewellery/config";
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
import { Container } from "./ui/primitives";

type StorefrontShellProps = Readonly<{
  brand: BrandConfig;
  children: ReactNode;
  demoMode: boolean;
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

function AnnouncementBar({ tagline }: Readonly<{ tagline?: string }>) {
  return (
    <div className="announcement-bar">
      <Container>
        <p>{tagline ?? "Jewellery, considered in every detail."}</p>
      </Container>
    </div>
  );
}

const trustItems = [
  {
    description: "Details presented with clarity and care.",
    icon: FacetIcon,
    title: "Considered craft",
  },
  {
    description: "A reassuring journey from order to arrival.",
    icon: ParcelIcon,
    title: "Attentive delivery",
  },
  {
    description: "Direct support when a little guidance helps.",
    icon: ConversationIcon,
    title: "Personal service",
  },
] as const;

function TrustStrip() {
  return (
    <section aria-label="Store service commitments" className="trust-strip" id="service">
      <Container className="trust-strip__grid">
        {trustItems.map((item) => {
          const Icon = item.icon;

          return (
            <div className="trust-item" key={item.title}>
              <Icon className="trust-item__icon" />
              <div>
                <h2>{item.title}</h2>
                <p>{item.description}</p>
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
      : `https://wa.me/${brand.contact.whatsappPhone.replace(/\D/g, "")}`;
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
}: StorefrontShellProps) {
  return (
    <CartProvider locale={brand.locale}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {demoMode ? <DemoBanner /> : null}
      <AnnouncementBar
        {...(brand.tagline === undefined ? {} : { tagline: brand.tagline })}
      />
      <StorefrontHeader brand={brand} />
      <main id="main-content">{children}</main>
      <TrustStrip />
      <Footer brand={brand} demoMode={demoMode} />
    </CartProvider>
  );
}
