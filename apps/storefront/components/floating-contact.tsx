import type { PublicStorefrontMerchandising } from "@jewellery/config";

import { contactLabel, createContactHref } from "../lib/contact-link";

export function FloatingContact({ contact }: Readonly<{
  contact: PublicStorefrontMerchandising["floatingContact"];
}>) {
  if (!contact.enabled) return null;
  return (
    <a
      aria-label={contactLabel(contact)}
      className="floating-contact"
      href={createContactHref(contact)}
      rel={contact.type === "whatsapp" ? "noopener noreferrer" : undefined}
      target={contact.type === "whatsapp" ? "_blank" : undefined}
    >
      <span aria-hidden="true">✦</span>
      <span>{contact.type === "whatsapp" ? "WhatsApp" : "Contact us"}</span>
    </a>
  );
}
