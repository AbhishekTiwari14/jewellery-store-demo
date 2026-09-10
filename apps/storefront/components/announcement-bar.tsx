import type { PublicStorefrontMerchandising } from "@jewellery/config";
import Link from "next/link";
import type { CSSProperties } from "react";

import { Container } from "./ui/primitives";

type Announcement = PublicStorefrontMerchandising["announcementBar"];

function AnnouncementMessage({ announcement }: Readonly<{ announcement: Announcement }>) {
  return announcement.href === undefined ? (
    <span>{announcement.text}</span>
  ) : (
    <Link href={announcement.href}>{announcement.text}</Link>
  );
}

export function AnnouncementBar({ announcement }: Readonly<{ announcement: Announcement }>) {
  if (!announcement.enabled) return null;

  if (!announcement.scrolling) {
    return (
      <aside aria-label="Store announcement" className="announcement-bar announcement-bar--static">
        <Container>
          <p><AnnouncementMessage announcement={announcement} /></p>
        </Container>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Store announcement"
      className="announcement-bar announcement-bar--scrolling"
      style={{ "--announcement-duration": `${announcement.speedSeconds}s` } as CSSProperties}
    >
      <div className="announcement-bar__viewport">
        <div className="announcement-bar__track">
          <p><AnnouncementMessage announcement={announcement} /></p>
          <p aria-hidden="true"><span>{announcement.text}</span></p>
        </div>
      </div>
    </aside>
  );
}
