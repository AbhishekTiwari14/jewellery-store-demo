import type { PublicStorefrontMerchandising } from "@jewellery/config";

type Contact = PublicStorefrontMerchandising["floatingContact"];
type ProductContext = Readonly<{ productName: string; productUrl: string }>;

export function createContactHref(contact: Contact, product?: ProductContext): string {
  if (contact.type === "email") return `mailto:${contact.contact}`;
  if (contact.type === "phone") return `tel:${contact.contact}`;

  const phone = contact.contact.replace(/\D/g, "");
  const template = contact.defaultMessage;
  if (template === undefined) return `https://wa.me/${phone}`;
  if (product === undefined && /{{(?:productName|productUrl)}}/.test(template)) {
    return `https://wa.me/${phone}`;
  }
  const message = template
    .replaceAll("{{productName}}", product?.productName ?? "")
    .replaceAll("{{productUrl}}", product?.productUrl ?? "");
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function contactLabel(contact: Contact): string {
  if (contact.type === "whatsapp") return "Chat on WhatsApp";
  if (contact.type === "phone") return "Call the store";
  return "Email the store";
}
