"use client";

import {
  publicOrderTrackingBodySchema,
  type PublicOrderExperience,
} from "@jewellery/contracts";
import { useState, type FormEvent } from "react";

import { trackPublicOrder } from "../../lib/order-experience-api";
import { Button, FormField, Heading, Input } from "../ui/primitives";
import { OrderExperienceView } from "./order-experience-view";

type VerificationMethod = "email" | "phone";

export function OrderTrackingContent({ locale }: Readonly<{ locale: "en-IN" }>) {
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [method, setMethod] = useState<VerificationMethod>("email");
  const [order, setOrder] = useState<PublicOrderExperience | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    const verification = formData.get("verification");
    const orderNumber = formData.get("orderNumber");
    const parsed = publicOrderTrackingBodySchema.safeParse({
      orderNumber: typeof orderNumber === "string" ? orderNumber : "",
      [method]: typeof verification === "string" ? verification : "",
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Review your order details.");
      return;
    }

    setIsSubmitting(true);
    try {
      setOrder(await trackPublicOrder(parsed.data));
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Order details could not be verified.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (order !== null) {
    return (
      <>
        <OrderExperienceView locale={locale} order={order} />
        <Button className="track-another-order" onClick={() => setOrder(null)} variant="secondary">
          Track another order
        </Button>
      </>
    );
  }

  return (
    <div className="tracking-layout">
      <div className="tracking-intro">
        <p className="eyebrow">Order tracking</p>
        <Heading as="h1">Follow every considered step.</Heading>
        <p>Verify the details used at checkout to see payment and fulfilment progress.</p>
      </div>
      <form className="tracking-form" onSubmit={handleSubmit}>
        <div className="demo-payment-notice" role="note">
          <strong>Demonstration store</strong>
          <span>Use only obviously fictional order and contact information here.</span>
        </div>
        <FormField inputId="tracking-order-number" label="Order number">
          <Input autoCapitalize="characters" id="tracking-order-number" name="orderNumber" placeholder="ORD-2026-ABCDEF1234" required />
        </FormField>
        <fieldset className="tracking-method">
          <legend>Verify with</legend>
          <label><input checked={method === "email"} name="method" onChange={() => setMethod("email")} type="radio" /> Email</label>
          <label><input checked={method === "phone"} name="method" onChange={() => setMethod("phone")} type="radio" /> Phone</label>
        </fieldset>
        <FormField inputId="tracking-verification" label={method === "email" ? "Checkout email" : "Checkout phone"}>
          <Input autoComplete={method} id="tracking-verification" key={method} name="verification" required type={method === "email" ? "email" : "tel"} />
        </FormField>
        {error === null ? null : <p className="form-message form-message--error" role="alert">{error}</p>}
        <Button disabled={isSubmitting} type="submit">
          {isSubmitting ? "Verifying…" : "Track order"}
        </Button>
      </form>
    </div>
  );
}
