export const DEMO_BRAND_KEY = "lunarae-jewellery-demo";
export const DEMO_OWNER_EMAIL = "owner@lunarae.example";
export const DEMO_VIEWER_EMAIL = "viewer@lunarae.example";
export const DEMO_VIEWER_PASSWORD = "LunaraeViewer!2026";

export type DemoCollectionDefinition = Readonly<{
  description: string;
  heroImageUrl: string;
  name: string;
  slug: string;
}>;

export type DemoVariantDefinition = Readonly<{
  colour: string;
  finish: string;
  material: string;
  pricePaise: number;
  size: string;
  skuSuffix: string;
  title: string;
  weightGrams: number;
}>;

export type DemoProductDefinition = Readonly<{
  badges: readonly string[];
  category: "bracelets" | "earrings" | "necklaces" | "rings";
  collectionSlug: string;
  description: string;
  imageUrl: string;
  isFeatured: boolean;
  name: string;
  shortDescription: string;
  skuPrefix: string;
  slug: string;
  tags: readonly string[];
  variants: readonly DemoVariantDefinition[];
}>;

const imageUrls = [
  "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=1200&q=85",
  "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=1200&q=85",
  "https://images.unsplash.com/photo-1573408301185-9146fe634ad0?auto=format&fit=crop&w=1200&q=85",
  "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=1200&q=85",
  "https://images.unsplash.com/photo-1603561596112-db1d2d140b8c?auto=format&fit=crop&w=1200&q=85",
  "https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=1200&q=85",
  "https://images.unsplash.com/photo-1617038220319-276d3cfab638?auto=format&fit=crop&w=1200&q=85",
  "https://images.unsplash.com/photo-1617038260897-41a1f14a8ca0?auto=format&fit=crop&w=1200&q=85",
] as const;

export const demoCollections: readonly DemoCollectionDefinition[] = [
  {
    description:
      "Sculptural arcs and quiet points of light inspired by clear midnight skies.",
    heroImageUrl: imageUrls[0],
    name: "Celestial Lines",
    slug: "celestial-lines",
  },
  {
    description:
      "Fluid silhouettes and luminous surfaces shaped by the rhythm of summer rain.",
    heroImageUrl: imageUrls[1],
    name: "Monsoon Light",
    slug: "monsoon-light",
  },
  {
    description:
      "Art-deco geometry reinterpreted as modern keepsakes with precise proportions.",
    heroImageUrl: imageUrls[2],
    name: "Heirloom Geometry",
    slug: "heirloom-geometry",
  },
  {
    description:
      "Botanical forms in deeper tones, designed for evening rituals and celebrations.",
    heroImageUrl: imageUrls[3],
    name: "Garden Nocturne",
    slug: "garden-nocturne",
  },
] as const;

function sizedVariants(
  material: string,
  finish: string,
  colour: string,
  basePricePaise: number,
  sizes: readonly [string, string],
  weightGrams: number,
): readonly DemoVariantDefinition[] {
  return sizes.map((size, index) => ({
    colour,
    finish,
    material,
    pricePaise: basePricePaise + index * 120_000,
    size,
    skuSuffix: size.replace(/[^a-z0-9]/gi, "").toUpperCase(),
    title: `Size ${size}`,
    weightGrams: weightGrams + index * 0.3,
  }));
}

function finishVariants(
  material: string,
  basePricePaise: number,
  size: string,
  weightGrams: number,
): readonly DemoVariantDefinition[] {
  return [
    {
      colour: "Warm Gold",
      finish: "High Polish",
      material,
      pricePaise: basePricePaise,
      size,
      skuSuffix: "YG",
      title: "Warm Gold",
      weightGrams,
    },
    {
      colour: "Rose Gold",
      finish: "Satin",
      material,
      pricePaise: basePricePaise + 180_000,
      size,
      skuSuffix: "RG",
      title: "Rose Gold",
      weightGrams: weightGrams + 0.2,
    },
  ] as const;
}

export const demoProducts: readonly DemoProductDefinition[] = [
  {
    badges: ["Atelier Pick"],
    category: "rings",
    collectionSlug: "celestial-lines",
    description:
      "A softly tapered arc ring set with a constellation of lab-grown white sapphires.",
    imageUrl: imageUrls[0],
    isFeatured: true,
    name: "Astral Arc Ring",
    shortDescription: "A polished arc traced with celestial light.",
    skuPrefix: "LNR-CL-AAR",
    slug: "astral-arc-ring",
    tags: ["celestial", "sapphire", "occasion"],
    variants: sizedVariants(
      "18K Gold Vermeil",
      "High Polish",
      "Warm Gold",
      3_850_000,
      ["12", "14"],
      5.2,
    ),
  },
  {
    badges: ["New"],
    category: "earrings",
    collectionSlug: "celestial-lines",
    description:
      "Graduated drops balance moonstone cabochons beneath slender hand-finished hooks.",
    imageUrl: imageUrls[1],
    isFeatured: true,
    name: "Luna Drop Earrings",
    shortDescription: "Moonstone drops with weightless movement.",
    skuPrefix: "LNR-CL-LDE",
    slug: "luna-drop-earrings",
    tags: ["moonstone", "drop", "evening"],
    variants: finishVariants("Sterling Silver", 2_980_000, "One Size", 8.1),
  },
  {
    badges: [],
    category: "necklaces",
    collectionSlug: "celestial-lines",
    description:
      "An offset circular pendant suspended on a fine adjustable chain with a mirror finish.",
    imageUrl: imageUrls[2],
    isFeatured: false,
    name: "Orbit Pendant Necklace",
    shortDescription: "An asymmetric orbit on a fine chain.",
    skuPrefix: "LNR-CL-OPN",
    slug: "orbit-pendant-necklace",
    tags: ["pendant", "minimal", "layering"],
    variants: sizedVariants(
      "18K Gold Vermeil",
      "Mirror Polish",
      "Warm Gold",
      4_450_000,
      ["40 cm", "45 cm"],
      10.4,
    ),
  },
  {
    badges: ["Limited"],
    category: "bracelets",
    collectionSlug: "celestial-lines",
    description:
      "A slim open cuff punctuated by hand-set zircon stars and a brushed interior.",
    imageUrl: imageUrls[3],
    isFeatured: false,
    name: "Constellation Cuff",
    shortDescription: "A star-set cuff with a refined profile.",
    skuPrefix: "LNR-CL-CCF",
    slug: "constellation-cuff",
    tags: ["cuff", "zircon", "limited"],
    variants: sizedVariants(
      "Sterling Silver",
      "Satin",
      "Moon White",
      3_650_000,
      ["S/M", "M/L"],
      14.2,
    ),
  },
  {
    badges: ["Stackable"],
    category: "rings",
    collectionSlug: "monsoon-light",
    description:
      "A slender wave-shaped band designed to nest or stand alone with a liquid polish.",
    imageUrl: imageUrls[4],
    isFeatured: false,
    name: "Rainline Stack Ring",
    shortDescription: "A fluid band made for effortless stacking.",
    skuPrefix: "LNR-ML-RSR",
    slug: "rainline-stack-ring",
    tags: ["stackable", "minimal", "wave"],
    variants: sizedVariants(
      "14K Recycled Gold",
      "High Polish",
      "Warm Gold",
      5_250_000,
      ["12", "16"],
      3.8,
    ),
  },
  {
    badges: ["Bestseller"],
    category: "earrings",
    collectionSlug: "monsoon-light",
    description:
      "Low-profile pear-cut crystal studs framed with fine beadwork for everyday luminosity.",
    imageUrl: imageUrls[5],
    isFeatured: true,
    name: "Dewfall Studs",
    shortDescription: "Pear-cut studs with a delicate halo.",
    skuPrefix: "LNR-ML-DFS",
    slug: "dewfall-studs",
    tags: ["studs", "crystal", "everyday"],
    variants: finishVariants("18K Gold Vermeil", 2_750_000, "One Size", 4.6),
  },
  {
    badges: [],
    category: "necklaces",
    collectionSlug: "monsoon-light",
    description:
      "Alternating elongated links catch light from every angle on this adjustable statement chain.",
    imageUrl: imageUrls[6],
    isFeatured: false,
    name: "Cloudbreak Chain",
    shortDescription: "Architectural links with an airy rhythm.",
    skuPrefix: "LNR-ML-CBC",
    slug: "cloudbreak-chain",
    tags: ["chain", "statement", "layering"],
    variants: sizedVariants(
      "Sterling Silver",
      "High Polish",
      "Moon White",
      5_980_000,
      ["42 cm", "50 cm"],
      28.5,
    ),
  },
  {
    badges: ["Atelier Pick"],
    category: "bracelets",
    collectionSlug: "monsoon-light",
    description:
      "A flexible line bracelet with graduated bezel-set white topaz in a rippling cadence.",
    imageUrl: imageUrls[7],
    isFeatured: true,
    name: "Ripple Line Bracelet",
    shortDescription: "A luminous line of graduated white topaz.",
    skuPrefix: "LNR-ML-RLB",
    slug: "ripple-line-bracelet",
    tags: ["topaz", "line bracelet", "occasion"],
    variants: sizedVariants(
      "18K Gold Vermeil",
      "High Polish",
      "Warm Gold",
      6_850_000,
      ["16 cm", "18 cm"],
      12.9,
    ),
  },
  {
    badges: ["Personalise"],
    category: "rings",
    collectionSlug: "heirloom-geometry",
    description:
      "A compact octagonal signet with a brushed face ready for a future engraving service.",
    imageUrl: imageUrls[0],
    isFeatured: false,
    name: "Prism Signet Ring",
    shortDescription: "A modern signet with an octagonal face.",
    skuPrefix: "LNR-HG-PSR",
    slug: "prism-signet-ring",
    tags: ["signet", "geometric", "personalise"],
    variants: sizedVariants(
      "14K Recycled Gold",
      "Brushed",
      "Warm Gold",
      7_400_000,
      ["14", "18"],
      7.1,
    ),
  },
  {
    badges: [],
    category: "earrings",
    collectionSlug: "heirloom-geometry",
    description:
      "Stepped rectangular hoops detailed with black spinel accents and softened corners.",
    imageUrl: imageUrls[1],
    isFeatured: false,
    name: "Deco Halo Hoops",
    shortDescription: "Stepped hoops with black spinel detail.",
    skuPrefix: "LNR-HG-DHH",
    slug: "deco-halo-hoops",
    tags: ["hoops", "spinel", "deco"],
    variants: finishVariants("Sterling Silver", 4_200_000, "One Size", 11.8),
  },
  {
    badges: ["New"],
    category: "necklaces",
    collectionSlug: "heirloom-geometry",
    description:
      "Layered square forms echo carved stepwells around a petite smoky quartz centre.",
    imageUrl: imageUrls[2],
    isFeatured: true,
    name: "Stepwell Pendant",
    shortDescription: "Layered geometry around smoky quartz.",
    skuPrefix: "LNR-HG-SWP",
    slug: "stepwell-pendant",
    tags: ["quartz", "pendant", "geometry"],
    variants: sizedVariants(
      "18K Gold Vermeil",
      "Satin",
      "Warm Gold",
      5_650_000,
      ["42 cm", "48 cm"],
      13.3,
    ),
  },
  {
    badges: ["Bestseller"],
    category: "bracelets",
    collectionSlug: "heirloom-geometry",
    description:
      "Alternating faceted links create a supple bracelet with a concealed box clasp.",
    imageUrl: imageUrls[3],
    isFeatured: true,
    name: "Facet Link Bracelet",
    shortDescription: "Faceted links with a seamless clasp.",
    skuPrefix: "LNR-HG-FLB",
    slug: "facet-link-bracelet",
    tags: ["links", "statement", "heirloom"],
    variants: sizedVariants(
      "14K Recycled Gold",
      "High Polish",
      "Warm Gold",
      8_950_000,
      ["17 cm", "19 cm"],
      22.6,
    ),
  },
  {
    badges: ["Limited"],
    category: "rings",
    collectionSlug: "garden-nocturne",
    description:
      "An opening flower silhouette frames a deep green lab-grown emerald on a tapered band.",
    imageUrl: imageUrls[4],
    isFeatured: true,
    name: "Night Bloom Ring",
    shortDescription: "A nocturnal bloom centred with green light.",
    skuPrefix: "LNR-GN-NBR",
    slug: "night-bloom-ring",
    tags: ["emerald", "floral", "limited"],
    variants: sizedVariants(
      "18K Gold Vermeil",
      "Satin",
      "Warm Gold",
      6_450_000,
      ["12", "16"],
      6.4,
    ),
  },
  {
    badges: ["Atelier Pick"],
    category: "earrings",
    collectionSlug: "garden-nocturne",
    description:
      "A climbing jasmine motif follows the ear with seed pearls and articulated leaf tips.",
    imageUrl: imageUrls[5],
    isFeatured: true,
    name: "Jasmine Climber Earrings",
    shortDescription: "Pearl jasmine forms that trace the ear.",
    skuPrefix: "LNR-GN-JCE",
    slug: "jasmine-climber-earrings",
    tags: ["pearls", "climber", "botanical"],
    variants: finishVariants("18K Gold Vermeil", 4_850_000, "One Size", 7.7),
  },
  {
    badges: [],
    category: "necklaces",
    collectionSlug: "garden-nocturne",
    description:
      "Fine vine links hold alternating green onyx leaves across an adjustable collar length.",
    imageUrl: imageUrls[6],
    isFeatured: false,
    name: "Moonvine Necklace",
    shortDescription: "Green onyx leaves along a fine vine.",
    skuPrefix: "LNR-GN-MVN",
    slug: "moonvine-necklace",
    tags: ["onyx", "vine", "collar"],
    variants: sizedVariants(
      "Sterling Silver",
      "Black Rhodium",
      "Midnight",
      7_250_000,
      ["38 cm", "43 cm"],
      24.1,
    ),
  },
  {
    badges: ["New"],
    category: "bracelets",
    collectionSlug: "garden-nocturne",
    description:
      "Overlapping petal links form an open lattice bracelet finished with a sculpted clasp.",
    imageUrl: imageUrls[7],
    isFeatured: false,
    name: "Petal Lattice Bracelet",
    shortDescription: "An airy lattice of overlapping petals.",
    skuPrefix: "LNR-GN-PLB",
    slug: "petal-lattice-bracelet",
    tags: ["petal", "lattice", "botanical"],
    variants: sizedVariants(
      "18K Gold Vermeil",
      "Satin",
      "Rose Gold",
      5_950_000,
      ["16 cm", "18 cm"],
      17.4,
    ),
  },
] as const;
