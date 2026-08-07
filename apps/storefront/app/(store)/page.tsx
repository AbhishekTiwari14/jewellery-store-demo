import { ArrowIcon, FacetIcon } from "../../components/icons";
import {
  Badge,
  ButtonLink,
  Card,
  Container,
  Eyebrow,
  Heading,
  Section,
  Text,
} from "../../components/ui/primitives";
import { getStorefrontConfig } from "../../lib/storefront-config";

const experienceNotes = [
  {
    number: "01",
    text: "An editorial setting designed to let every detail breathe.",
    title: "Quiet discovery",
  },
  {
    number: "02",
    text: "Clear material, finish and sizing stories at every decision.",
    title: "Considered choices",
  },
  {
    number: "03",
    text: "A direct path to personal guidance whenever it is useful.",
    title: "Human service",
  },
] as const;

export default async function StorefrontHome() {
  const { brand, demoMode } = await getStorefrontConfig();
  const phoneHref = `tel:${brand.contact.phone}`;

  return (
    <>
      <Section className="hero" id="atelier">
        <Container className="hero__grid">
          <div className="hero__copy">
            {demoMode ? <Badge tone="accent">Store preview</Badge> : null}
            <Eyebrow>An online atelier</Eyebrow>
            <Heading as="h1">{brand.name}</Heading>
            <Text>
              {brand.tagline ??
                "A considered home for jewellery selected with intention."}
            </Text>
            <div className="hero__actions">
              <ButtonLink href="#experience">
                Discover the experience
                <ArrowIcon className="button__icon" />
              </ButtonLink>
              <ButtonLink href={phoneHref} variant="text">
                Speak with client service
              </ButtonLink>
            </div>
          </div>

          <div aria-label={`${brand.name} visual signature`} className="brand-canvas">
            <span className="brand-canvas__halo" />
            <span className="brand-canvas__orbit brand-canvas__orbit--one" />
            <span className="brand-canvas__orbit brand-canvas__orbit--two" />
            <FacetIcon className="brand-canvas__facet" />
            <p>{brand.name}</p>
          </div>
        </Container>
      </Section>

      <Section className="experience" id="experience">
        <Container>
          <div className="section-heading">
            <Eyebrow>The house experience</Eyebrow>
            <Heading>Made to feel personal from the first detail.</Heading>
            <Text>
              This foundation follows the identity, palette and service details
              supplied by the brand, ready for its curated catalogue.
            </Text>
          </div>

          <div className="experience__grid">
            {experienceNotes.map((note) => (
              <Card as="article" key={note.number}>
                <span className="card__number">{note.number}</span>
                <Heading as="h3">{note.title}</Heading>
                <Text>{note.text}</Text>
              </Card>
            ))}
          </div>
        </Container>
      </Section>
    </>
  );
}
