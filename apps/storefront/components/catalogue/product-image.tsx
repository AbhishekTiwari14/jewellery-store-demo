import type { ReactEventHandler } from "react";

type ProductImageProps = Readonly<{
  alt: string;
  className?: string;
  eager?: boolean;
  onError?: ReactEventHandler<HTMLImageElement>;
  url: string;
}>;

export function ProductImage({
  alt,
  className,
  eager = false,
  onError,
  url,
}: ProductImageProps) {
  return (
    // Runtime-configured brands can use different image hosts, so this cannot use a fixed Next Image allowlist.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={alt}
      className={className}
      decoding="async"
      fetchPriority={eager ? "high" : "auto"}
      loading={eager ? "eager" : "lazy"}
      onError={onError}
      src={url}
    />
  );
}
