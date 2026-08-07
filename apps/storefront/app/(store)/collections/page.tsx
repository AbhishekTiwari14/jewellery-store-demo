import type { Metadata } from "next";

import { CollectionCard } from "../../../components/catalogue/collection-card";
import {
  Container,
  Eyebrow,
  Heading,
  Section,
  Text,
} from "../../../components/ui/primitives";
import { getCollections } from "../../../lib/catalogue";

export const metadata: Metadata = {
  description: "Explore every published jewellery collection.",
  title: "Collections",
};

export default async function CollectionsPage() {
  const collections = await getCollections();

  return (
    <Section className="catalogue-page">
      <Container>
        <header className="catalogue-page__header">
          <Eyebrow>The house collections</Eyebrow>
          <Heading as="h1">Stories in form and light.</Heading>
          <Text>
            Explore each collection as a distinct point of view, from quiet
            everyday pieces to expressive evening silhouettes.
          </Text>
        </header>

        <div className="collection-grid collection-grid--listing">
          {collections.items.map((collection, index) => (
            <CollectionCard
              collection={collection}
              key={collection.collectionId}
              priority={index < 2}
            />
          ))}
        </div>
      </Container>
    </Section>
  );
}
