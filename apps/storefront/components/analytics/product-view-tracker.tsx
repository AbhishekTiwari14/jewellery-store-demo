"use client";

import { ANALYTICS_EVENT_NAMES } from "@jewellery/analytics";
import { useEffect } from "react";

import { useAnalytics } from "./analytics-provider";

export function ProductViewTracker({
  productId,
  slug,
}: Readonly<{ productId: string; slug: string }>) {
  const track = useAnalytics();
  useEffect(() => {
    track(ANALYTICS_EVENT_NAMES.PRODUCT_VIEWED, { productId, slug });
  }, [productId, slug, track]);
  return null;
}
