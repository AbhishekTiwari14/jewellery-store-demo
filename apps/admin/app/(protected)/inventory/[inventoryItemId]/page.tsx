import { InventoryDetailPage } from "../../../../components/inventory/inventory-detail-page";

export default async function InventoryItemPage({ params }: Readonly<{ params: Promise<{ inventoryItemId: string }> }>) {
  const { inventoryItemId } = await params;
  return <InventoryDetailPage inventoryItemId={inventoryItemId} />;
}
