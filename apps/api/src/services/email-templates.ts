import type { CheckoutOrderRecord } from "../repositories/order-repository.js";

export type OrderEmailBrand = Readonly<{
  accentColour: string;
  contactEmail: string;
  name: string;
  primaryColour: string;
}>;

export type RenderedEmail = Readonly<{
  html: string;
  subject: string;
  text: string;
}>;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatMoney(amountPaise: number): string {
  return new Intl.NumberFormat("en-IN", {
    currency: "INR",
    style: "currency",
  }).format(amountPaise / 100);
}

function emailFrame(
  brand: OrderEmailBrand,
  heading: string,
  body: string,
  action: Readonly<{ href: string; label: string }>,
): string {
  return `<!doctype html><html><body style="margin:0;background:#f6f2ed;color:${escapeHtml(brand.primaryColour)};font-family:Arial,sans-serif"><div style="max-width:640px;margin:0 auto;padding:40px 20px"><div style="background:#fff;border-top:4px solid ${escapeHtml(brand.accentColour)};padding:40px"><p style="margin:0 0 28px;font-size:13px;letter-spacing:.14em;text-transform:uppercase">${escapeHtml(brand.name)}</p><h1 style="margin:0 0 20px;font-family:Georgia,serif;font-size:34px;font-weight:500">${escapeHtml(heading)}</h1>${body}<p style="margin:32px 0"><a href="${escapeHtml(action.href)}" style="display:inline-block;background:${escapeHtml(brand.primaryColour)};color:#fff;padding:14px 22px;text-decoration:none">${escapeHtml(action.label)}</a></p><p style="margin:28px 0 0;color:#6f6660;font-size:13px">Questions? Contact ${escapeHtml(brand.contactEmail)}.</p><p style="margin:12px 0 0;color:#8b817a;font-size:12px">This is a fictional demonstration-store message. No sensitive payment data is included.</p></div></div></body></html>`;
}

export function renderOrderConfirmationEmail(input: Readonly<{
  brand: OrderEmailBrand;
  confirmationUrl: string;
  order: CheckoutOrderRecord;
}>): RenderedEmail {
  const itemList = input.order.items
    .map(
      (item) =>
        `<li style="margin-bottom:8px">${escapeHtml(item.productName)} — ${escapeHtml(item.variant.title)} × ${item.quantity}</li>`,
    )
    .join("");
  const body = `<p>Hello ${escapeHtml(input.order.customerSnapshot.name)},</p><p>Your demonstration order <strong>${escapeHtml(input.order.orderNumber)}</strong> is confirmed.</p><ul style="padding-left:20px">${itemList}</ul><p><strong>Total: ${escapeHtml(formatMoney(input.order.totalPaise))}</strong></p>`;
  const textItems = input.order.items
    .map((item) => `${item.productName} — ${item.variant.title} x ${item.quantity}`)
    .join("\n");

  return {
    html: emailFrame(input.brand, "Your order is confirmed", body, {
      href: input.confirmationUrl,
      label: "View order confirmation",
    }),
    subject: `${input.brand.name}: order ${input.order.orderNumber} confirmed`,
    text: `Hello ${input.order.customerSnapshot.name},\n\nYour demonstration order ${input.order.orderNumber} is confirmed.\n\n${textItems}\n\nTotal: ${formatMoney(input.order.totalPaise)}\n\nView order: ${input.confirmationUrl}\n\nThis is a fictional demonstration-store message. No sensitive payment data is included.`,
  };
}

export function renderPaymentFailureEmail(input: Readonly<{
  brand: OrderEmailBrand;
  order: CheckoutOrderRecord;
  storefrontUrl: string;
}>): RenderedEmail {
  const body = `<p>Hello ${escapeHtml(input.order.customerSnapshot.name)},</p><p>The demonstration payment for order <strong>${escapeHtml(input.order.orderNumber)}</strong> was not completed.</p><p>No real charge was made. You can return to the store whenever you are ready.</p>`;

  return {
    html: emailFrame(input.brand, "Payment was not completed", body, {
      href: `${input.storefrontUrl}/collections`,
      label: "Return to the store",
    }),
    subject: `${input.brand.name}: payment not completed for ${input.order.orderNumber}`,
    text: `Hello ${input.order.customerSnapshot.name},\n\nThe demonstration payment for order ${input.order.orderNumber} was not completed. No real charge was made.\n\nReturn to the store: ${input.storefrontUrl}/collections\n\nThis is a fictional demonstration-store message. No sensitive payment data is included.`,
  };
}
