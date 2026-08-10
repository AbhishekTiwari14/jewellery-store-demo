import { ProductEditor } from "../../../../../components/catalogue/product-editor";

export default async function EditProductPage({ params }: Readonly<{ params: Promise<{ entityId: string }> }>) {
  const { entityId } = await params;
  return <ProductEditor entityId={entityId} />;
}
