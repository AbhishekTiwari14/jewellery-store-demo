import { ProductPreview } from "../../../../../../components/catalogue/product-preview";

export default async function ProductPreviewPage({ params }: Readonly<{ params: Promise<{ entityId: string }> }>) {
  const { entityId } = await params;
  return <ProductPreview entityId={entityId} />;
}
