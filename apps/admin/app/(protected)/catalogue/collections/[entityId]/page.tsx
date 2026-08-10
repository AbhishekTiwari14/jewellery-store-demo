import { CollectionEditor } from "../../../../../components/catalogue/collection-editor";

export default async function EditCollectionPage({ params }: Readonly<{ params: Promise<{ entityId: string }> }>) {
  const { entityId } = await params;
  return <CollectionEditor entityId={entityId} />;
}
