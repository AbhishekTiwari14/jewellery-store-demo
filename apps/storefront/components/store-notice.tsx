import type { PublicStorefrontMerchandising } from "@jewellery/config";

type Props = Readonly<{
  mode: PublicStorefrontMerchandising["storeMode"];
  notice: PublicStorefrontMerchandising["storeNotice"];
}>;

export function StoreNotice({ mode, notice }: Props) {
  if (mode === "normal" && !notice.enabled) return null;
  const modeMessage = mode === "catalogue"
    ? "Catalogue mode: browse and enquire; online ordering is unavailable."
    : "Orders are temporarily paused. You can still browse our collection.";
  return (
    <div className="store-notice" role="status">
      <div className="container">
        {mode === "normal" ? null : <strong>{modeMessage}</strong>}
        {notice.enabled ? <span>{notice.message}</span> : null}
      </div>
    </div>
  );
}
