"use client";

import type { PublicStorefrontMerchandising } from "@jewellery/config";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { ProductImage } from "./catalogue/product-image";

type PopupConfiguration = PublicStorefrontMerchandising["promoPopup"];

const SESSION_STORAGE_PREFIX = "jewellery:promo-popup:v1:session:";
const DAILY_STORAGE_PREFIX = "jewellery:promo-popup:v1:daily:";
const ONE_DAY_MS = 24 * 60 * 60 * 1_000;

function campaignKey(image: string): string {
  let hash = 2_166_136_261;
  for (const character of image) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0).toString(36);
}

function browserStorage(kind: "session" | "local"): Storage | null {
  try {
    return kind === "session" ? window.sessionStorage : window.localStorage;
  } catch (error: unknown) {
    console.warn("Promotional popup browser storage is unavailable.", error);
    return null;
  }
}

function storageItem(storage: Storage | null, key: string): string | null {
  if (storage === null) return null;
  try {
    return storage.getItem(key);
  } catch (error: unknown) {
    console.warn("Promotional popup browser storage is unavailable.", error);
    return null;
  }
}

function writeStorageItem(storage: Storage | null, key: string, value: string): void {
  if (storage === null) return;
  try {
    storage.setItem(key, value);
  } catch (error: unknown) {
    console.warn("Promotional popup preference could not be stored.", error);
  }
}

function eligibleForDisplay(
  frequency: PopupConfiguration["frequency"],
  key: string,
): boolean {
  if (frequency === "always") return true;
  if (frequency === "once_per_session") {
    return storageItem(browserStorage("session"), `${SESSION_STORAGE_PREFIX}${key}`) !== "shown";
  }
  const stored = storageItem(browserStorage("local"), `${DAILY_STORAGE_PREFIX}${key}`);
  if (stored === null) return true;
  const shownAt = Number(stored);
  return !Number.isFinite(shownAt) || Date.now() - shownAt >= ONE_DAY_MS;
}

function recordDisplay(
  frequency: PopupConfiguration["frequency"],
  key: string,
): void {
  if (frequency === "once_per_session") {
    writeStorageItem(browserStorage("session"), `${SESSION_STORAGE_PREFIX}${key}`, "shown");
  } else if (frequency === "once_per_day") {
    writeStorageItem(browserStorage("local"), `${DAILY_STORAGE_PREFIX}${key}`, String(Date.now()));
  }
}

export function PromotionalPopup({ popup }: Readonly<{ popup: PopupConfiguration }>) {
  const [failedImage, setFailedImage] = useState<string>();
  const [openImage, setOpenImage] = useState<string>();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const close = useCallback(() => setOpenImage(undefined), []);
  const { delayMs, enabled, frequency, image } = popup;
  const open = image !== undefined && openImage === image;

  useEffect(() => {
    if (!enabled || image === undefined) return;

    const key = campaignKey(image);
    if (!eligibleForDisplay(frequency, key)) return;
    const timeoutId = window.setTimeout(() => {
      recordDisplay(frequency, key);
      setOpenImage(image);
    }, delayMs);
    return () => window.clearTimeout(timeoutId);
  }, [delayMs, enabled, frequency, image]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
      const first = focusable[0];
      const last = focusable.at(-1);
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [close, open]);

  if (!popup.enabled || popup.image === undefined || !open || failedImage === popup.image) return null;

  const imageContent = (
    <ProductImage
      alt={popup.alt ?? ""}
      className="promotional-popup__image"
      eager
      onError={() => {
        setFailedImage(popup.image);
        close();
      }}
      url={popup.image}
    />
  );

  return (
    <div className="promotional-popup-layer">
      <button aria-label="Dismiss promotion" className="promotional-popup__backdrop" onClick={close} type="button" />
      <aside aria-label={popup.alt ?? "Store promotion"} aria-modal="true" className="promotional-popup" ref={dialogRef} role="dialog">
        <button aria-label="Close promotion" className="promotional-popup__close" onClick={close} ref={closeButtonRef} type="button">×</button>
        {popup.href === undefined ? imageContent : <Link aria-label={popup.alt ?? "View promotion"} href={popup.href} onClick={close}>{imageContent}</Link>}
      </aside>
    </div>
  );
}
