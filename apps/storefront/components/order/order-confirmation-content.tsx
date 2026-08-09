"use client";

import type { PublicOrderExperience } from "@jewellery/contracts";
import Link from "next/link";
import { useEffect, useState } from "react";

import { getOrderConfirmation } from "../../lib/order-experience-api";
import { Heading } from "../ui/primitives";
import { OrderExperienceView } from "./order-experience-view";

type OrderConfirmationContentProps = Readonly<{
  locale: "en-IN";
  token?: string;
}>;

export function OrderConfirmationContent({
  locale,
  token,
}: OrderConfirmationContentProps) {
  const [order, setOrder] = useState<PublicOrderExperience | null>(null);
  const [error, setError] = useState<string | null>(() =>
    token === undefined
      ? "This confirmation link is incomplete or has expired."
      : null,
  );

  useEffect(() => {
    if (token === undefined) {
      return;
    }

    let active = true;
    getOrderConfirmation(token)
      .then((result) => {
        if (active) setOrder(result);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Order details could not be verified.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  if (error !== null) {
    return (
      <div className="order-access-state">
        <p className="eyebrow">Secure confirmation</p>
        <Heading as="h1">We could not open this order.</Heading>
        <p role="alert">{error}</p>
        <Link href="/track-order">Verify your order another way</Link>
      </div>
    );
  }

  if (order === null) {
    return (
      <div aria-live="polite" className="order-access-state">
        <p className="eyebrow">Secure confirmation</p>
        <Heading as="h1">Preparing your order details…</Heading>
      </div>
    );
  }

  return <OrderExperienceView locale={locale} order={order} title="Order confirmed" />;
}
