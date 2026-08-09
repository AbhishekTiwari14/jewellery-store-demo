"use client";

import type { BrandConfig } from "@jewellery/config";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { BrandMark } from "./brand-mark";
import { useCart } from "./cart/cart-provider";
import { CloseIcon, MenuIcon } from "./icons";

const navigationItems = [
  { href: "/", label: "Home" },
  { href: "/collections", label: "Collections" },
  { href: "/search", label: "Search" },
  { href: "/track-order", label: "Track order" },
  { href: "/#service", label: "Our service" },
] as const;

type StorefrontHeaderProps = Readonly<{
  brand: Pick<BrandConfig, "logoUrl" | "name">;
}>;

export function StorefrontHeader({ brand }: StorefrontHeaderProps) {
  const { cart, isLoading: isCartLoading, openCart } = useCart();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstMobileLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstMobileLinkRef.current?.focus();

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [isMenuOpen]);

  const closeMenu = () => setIsMenuOpen(false);

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link className="brand-mark" href="/" onClick={closeMenu}>
          <BrandMark brand={brand} />
        </Link>

        <nav aria-label="Primary navigation" className="desktop-navigation">
          {navigationItems.map((item) => (
            <Link href={item.href} key={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <Link className="header-concierge" href="/#contact">
            Client service
          </Link>
          <button
            aria-label={`Open shopping bag with ${cart?.itemCount ?? 0} items`}
            className="header-cart"
            disabled={isCartLoading && cart === null}
            onClick={openCart}
            type="button"
          >
            <span>Bag</span>
            <span aria-hidden="true" className="header-cart__count">
              {cart?.itemCount ?? 0}
            </span>
          </button>
          <button
            aria-controls="mobile-navigation"
            aria-expanded={isMenuOpen}
            aria-label={isMenuOpen ? "Close navigation" : "Open navigation"}
            className="menu-button"
            onClick={() => setIsMenuOpen((open) => !open)}
            ref={menuButtonRef}
            type="button"
          >
            {isMenuOpen ? (
              <CloseIcon className="menu-button__icon" />
            ) : (
              <MenuIcon className="menu-button__icon" />
            )}
          </button>
        </div>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="mobile-navigation"
        hidden={!isMenuOpen}
        id="mobile-navigation"
      >
        <div className="container mobile-navigation__inner">
          {navigationItems.map((item, index) => (
            <Link
              href={item.href}
              key={item.href}
              onClick={closeMenu}
              ref={index === 0 ? firstMobileLinkRef : null}
            >
              <span>{item.label}</span>
              <span aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
