"use client";

import type { PublicStorefrontMerchandising } from "@jewellery/config";
import {
  ANALYTICS_EVENT_NAMES,
} from "@jewellery/analytics";
import {
  guestCheckoutBodySchema,
  type DemoPaymentOutcome,
  type GuestCheckoutResult,
  type RazorpayCheckoutAction,
  type RazorpayCheckoutVerificationBody,
} from "@jewellery/contracts";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

import { submitGuestCheckout, verifyRazorpayCheckout } from "../../lib/checkout-api";
import { formatMoneyPaise } from "../../lib/money";
import { useCart } from "../cart/cart-provider";
import { Button, FormField, Heading, Input } from "../ui/primitives";
import { useAnalytics } from "../analytics/analytics-provider";

type CheckoutPageContentProps = Readonly<{
  demoMode: boolean;
  discountCodesEnabled: boolean;
  locale: "en-IN";
  paymentMode?: "demo" | "razorpay_test";
  brandName?: string;
  storeMode?: PublicStorefrontMerchandising["storeMode"];
}>;

type RazorpayInstance = Readonly<{ open(): void; on(name: "payment.failed", callback: () => void): void }>;
type RazorpayConstructor = new (options: Readonly<{ amount: number; currency: "INR"; handler(response: Readonly<{ razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }>): void; key: string; modal: Readonly<{ ondismiss(): void }>; name: string; order_id: string }>) => RazorpayInstance;
declare global { interface Window { Razorpay?: RazorpayConstructor } }

async function collectRazorpayResponse(action: RazorpayCheckoutAction, brandName: string): Promise<RazorpayCheckoutVerificationBody> {
  if (window.Razorpay === undefined) {
    await new Promise<void>((resolve, reject) => { const script = document.createElement("script"); script.src = "https://checkout.razorpay.com/v1/checkout.js"; script.onload = () => resolve(); script.onerror = () => reject(new Error("Razorpay Test Mode checkout could not be loaded.")); document.head.append(script); });
  }
  if (window.Razorpay === undefined) throw new Error("Razorpay Test Mode checkout did not initialize.");
  const Razorpay = window.Razorpay;
  return new Promise((resolve, reject) => {
    const instance = new Razorpay({ amount: action.amountPaise, currency: action.currency, key: action.keyId, name: brandName, order_id: action.orderId, handler: (response) => resolve({ razorpayOrderId: response.razorpay_order_id, razorpayPaymentId: response.razorpay_payment_id, razorpaySignature: response.razorpay_signature }), modal: { ondismiss: () => reject(new Error("Razorpay Test Mode checkout was cancelled.")) } });
    instance.on("payment.failed", () => reject(new Error("Razorpay Test Mode payment failed.")));
    instance.open();
  });
}

function readRequired(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function createIdempotencyKey(): string {
  return `checkout_${crypto.randomUUID().replaceAll("-", "_")}`;
}

function resultHeading(result: GuestCheckoutResult): string {
  if (result.paymentStatus === "paid") return "Order confirmed";
  if (result.paymentStatus === "pending") return "Payment is pending";
  return "Payment was not completed";
}

function resultMessage(result: GuestCheckoutResult): string {
  if (result.paymentStatus === "paid") {
    return "Your demo order is confirmed and its inventory sale is recorded.";
  }

  if (result.paymentStatus === "pending") {
    return "The demo payment remains pending. Reserved pieces will be released after expiry if it is not completed.";
  }

  return "No charge was made and the reserved pieces are available again.";
}

export function CheckoutPageContent({
  demoMode,
  discountCodesEnabled,
  locale,
  paymentMode = "demo",
  brandName = "Jewellery store",
  storeMode = "normal",
}: CheckoutPageContentProps) {
  const { cart, error: cartError, isLoading, refreshCart } = useCart();
  const track = useAnalytics();
  const idempotencyKey = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<GuestCheckoutResult | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    idempotencyKey.current ??= createIdempotencyKey();
    const line2 = readRequired(formData, "line2").trim();
    const discountCode = readRequired(formData, "discountCode").trim();
    const parsed = guestCheckoutBodySchema.safeParse({
      address: {
        city: readRequired(formData, "city"),
        countryCode: "IN",
        line1: readRequired(formData, "line1"),
        postalCode: readRequired(formData, "postalCode"),
        recipientName: readRequired(formData, "recipientName"),
        state: readRequired(formData, "state"),
        ...(line2.length === 0 ? {} : { line2 }),
      },
      contact: {
        email: readRequired(formData, "email"),
        name: readRequired(formData, "name"),
        phone: readRequired(formData, "phone"),
      },
      ...(paymentMode === "demo" ? { demoPaymentOutcome: readRequired(formData, "demoPaymentOutcome") as DemoPaymentOutcome } : {}),
      ...(discountCode === "" ? {} : { discountCode }),
      idempotencyKey: idempotencyKey.current,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Review your checkout details.");
      return;
    }

    track(ANALYTICS_EVENT_NAMES.CONTACT_SUBMITTED, {});
    track(ANALYTICS_EVENT_NAMES.ADDRESS_SUBMITTED, {});
    track(ANALYTICS_EVENT_NAMES.CHECKOUT_STARTED, {
      itemCount: Math.max(1, cart?.itemCount ?? 1),
    });
    track(ANALYTICS_EVENT_NAMES.PAYMENT_STARTED, { provider: paymentMode === "razorpay_test" ? "razorpay" : "demo" });

    setIsSubmitting(true);

    try {
      let checkoutResult = await submitGuestCheckout(parsed.data);
      if (checkoutResult.paymentAction !== undefined) {
        checkoutResult = await verifyRazorpayCheckout(await collectRazorpayResponse(checkoutResult.paymentAction, brandName));
      }
      if (discountCode !== "") {
        track(ANALYTICS_EVENT_NAMES.COUPON_APPLIED, {
          accepted: checkoutResult.discountPaise > 0,
        });
      }
      setResult(checkoutResult);

      if (checkoutResult.paymentStatus === "paid") {
        await refreshCart();
      }
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Checkout could not be completed. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function startAnotherAttempt() {
    idempotencyKey.current = null;
    setError(null);
    setResult(null);
  }

  if (storeMode !== "normal") {
    return <div className="checkout-state"><Heading as="h1">Online ordering is unavailable.</Heading><p>{storeMode === "catalogue" ? "Browse the catalogue and enquire about a piece instead." : "Orders are temporarily paused. Please return when ordering resumes."}</p><Link href="/collections">Explore collections</Link></div>;
  }

  if (paymentMode === "demo" && !demoMode) {
    return (
      <div className="checkout-state">
        <Heading as="h1">Checkout is not configured.</Heading>
        <p>A payment provider must be configured before orders can be placed.</p>
        <Link href="/cart">Return to your shopping bag</Link>
      </div>
    );
  }

  if (result !== null) {
    return (
      <div className="checkout-result" data-payment-status={result.paymentStatus}>
        <p className="eyebrow">Demo payment result</p>
        <Heading as="h1">{resultHeading(result)}</Heading>
        <p>{resultMessage(result)}</p>
        <dl>
          <div>
            <dt>Order</dt>
            <dd>{result.orderNumber}</dd>
          </div>
          <div>
            <dt>Payment</dt>
            <dd>{result.paymentStatus.replaceAll("_", " ")}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{formatMoneyPaise(result.totalPaise, result.currency, locale)}</dd>
          </div>
          {result.discountPaise === 0 ? null : <div><dt>Discount</dt><dd>−{formatMoneyPaise(result.discountPaise, result.currency, locale)}</dd></div>}
        </dl>
        {result.paymentStatus === "paid" ? (
          <Link
            className="button button--primary"
            href={
              result.confirmationToken === undefined
                ? "/collections"
                : `/order-confirmation?token=${encodeURIComponent(result.confirmationToken)}`
            }
          >
            {result.confirmationToken === undefined
              ? "Continue exploring"
              : "View order confirmation"}
          </Link>
        ) : (
          <Button onClick={startAnotherAttempt}>Try another demo payment</Button>
        )}
      </div>
    );
  }

  if (cart === null && isLoading) {
    return <p className="cart-message">Preparing secure demo checkout…</p>;
  }

  if (cart === null || cart.items.length === 0) {
    return (
      <div className="checkout-state">
        <Heading as="h1">Your shopping bag is empty.</Heading>
        <p>{cartError ?? "Choose a piece before beginning checkout."}</p>
        <Link href="/collections">Explore collections</Link>
      </div>
    );
  }

  if (cart.hasInvalidItems) {
    return (
      <div className="checkout-state">
        <Heading as="h1">Review your shopping bag.</Heading>
        <p>Every item must be available before checkout can begin.</p>
        <Link href="/cart">Return to your shopping bag</Link>
      </div>
    );
  }

  return (
    <>
      <div className="checkout-heading">
        <p className="eyebrow">Guest checkout</p>
        <Heading as="h1">Delivery, with every detail considered.</Heading>
      </div>
      <div className="demo-payment-notice" role="note">
        <strong>No real payment will be charged.</strong>
        <span>This form creates a fictional demonstration order only.</span>
      </div>
      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={handleSubmit}>
          <fieldset disabled={isSubmitting}>
            <legend>Contact</legend>
            <div className="checkout-form__grid">
              <FormField inputId="checkout-name" label="Full name">
                <Input autoComplete="name" id="checkout-name" name="name" required />
              </FormField>
              <FormField inputId="checkout-email" label="Email">
                <Input autoComplete="email" id="checkout-email" name="email" required type="email" />
              </FormField>
              <FormField inputId="checkout-phone" label="Phone">
                <Input autoComplete="tel" id="checkout-phone" name="phone" pattern="\+?[1-9][0-9]{7,14}" required type="tel" />
              </FormField>
            </div>
          </fieldset>

          <fieldset disabled={isSubmitting}>
            <legend>Delivery address</legend>
            <div className="checkout-form__grid">
              <FormField inputId="checkout-recipient" label="Recipient name">
                <Input autoComplete="shipping name" id="checkout-recipient" name="recipientName" required />
              </FormField>
              <FormField inputId="checkout-line1" label="Address line 1">
                <Input autoComplete="shipping address-line1" id="checkout-line1" name="line1" required />
              </FormField>
              <FormField inputId="checkout-line2" label="Address line 2 (optional)">
                <Input autoComplete="shipping address-line2" id="checkout-line2" name="line2" />
              </FormField>
              <FormField inputId="checkout-city" label="City">
                <Input autoComplete="shipping address-level2" id="checkout-city" name="city" required />
              </FormField>
              <FormField inputId="checkout-state" label="State">
                <Input autoComplete="shipping address-level1" id="checkout-state" name="state" required />
              </FormField>
              <FormField inputId="checkout-postal" label="PIN code">
                <Input autoComplete="shipping postal-code" id="checkout-postal" inputMode="numeric" name="postalCode" pattern="[1-9][0-9]{5}" required />
              </FormField>
            </div>
          </fieldset>

          <fieldset disabled={isSubmitting}>
            <legend>{paymentMode === "demo" ? "Demo payment" : "Razorpay Test Mode"}</legend>
            {discountCodesEnabled ? <FormField hint="Eligibility and value are calculated by the store API." inputId="checkout-discount" label="Discount code (optional)"><Input autoComplete="off" id="checkout-discount" name="discountCode" /></FormField> : null}
            {paymentMode === "demo" ? <FormField
              hint="Choose the result the fictional provider should return."
              inputId="checkout-outcome"
              label="Simulated outcome"
            >
              <select className="input" defaultValue="success" id="checkout-outcome" name="demoPaymentOutcome">
                <option value="success">Success</option>
                <option value="failure">Failure</option>
                <option value="pending">Pending</option>
                <option value="cancel">Cancellation</option>
              </select>
            </FormField> : <p>Razorpay opens in Test Mode after the API reserves stock and creates a server-priced order.</p>}
          </fieldset>

          <p className="checkout-form__privacy">
            Use fictional contact and address information in this demonstration store.
          </p>
          {error === null ? null : (
            <p className="form-message form-message--error" role="alert">
              {error}
            </p>
          )}
          <Button className="checkout-form__submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Processing payment…" : paymentMode === "demo" ? "Place demo order" : "Pay in Razorpay Test Mode"}
          </Button>
        </form>

        <aside aria-label="Delivery summary" className="checkout-summary">
          <h2>Delivery summary</h2>
          <ul>
            {cart.items.map((item) => (
              <li key={item.variantId}>
                <div>
                  <strong>{item.name}</strong>
                  <span>{item.variant.title} · Quantity {item.quantity}</span>
                </div>
                <span>
                  {formatMoneyPaise(item.lineTotalPaise ?? 0, cart.currency, locale)}
                </span>
              </li>
            ))}
          </ul>
          <dl>
            <div>
              <dt>Subtotal</dt>
              <dd>{formatMoneyPaise(cart.subtotalPaise, cart.currency, locale)}</dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd>Complimentary</dd>
            </div>
            <div>
              <dt>Estimated total</dt>
              <dd>{formatMoneyPaise(cart.subtotalPaise, cart.currency, locale)}</dd>
            </div>
          </dl>
          <p>Final prices and availability are checked again by the store API.</p>
        </aside>
      </div>
    </>
  );
}
