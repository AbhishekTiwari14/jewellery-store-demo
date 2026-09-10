"use client";

import {
  MAXIMUM_HERO_SLIDES,
  storefrontMerchandisingSchema,
  type AdminStorefrontConfig,
  type HeroSlideConfiguration,
} from "@jewellery/config";
import { useEffect, useState } from "react";

import {
  getAdminStorefrontConfig,
  getHeroEditorBootstrap,
  saveAdminStorefrontConfig,
  type HeroDestinationOption,
} from "../../lib/admin-api-client";
import { MediaUploadField } from "../media/media-upload-field";

type DestinationType = "collection" | "custom" | "none" | "product";

type SlideDraft = Readonly<{
  alt: string;
  ctaLabel: string;
  description: string;
  desktopImage: string;
  enabled: boolean;
  eyebrow: string;
  heading: string;
  href: string;
  id: string;
  mobileImage: string;
  order: number;
  secondaryCtaLabel: string;
  secondaryHref: string;
}>;

type CarouselDraft = Readonly<{
  autoplay: boolean;
  enabled: boolean;
  intervalMs: number;
  slides: readonly SlideDraft[];
}>;

const emptyDestinations: Readonly<{
  collections: readonly HeroDestinationOption[];
  products: readonly HeroDestinationOption[];
}> = { collections: [], products: [] };

function toDraft(slide: HeroSlideConfiguration): SlideDraft {
  return {
    alt: slide.alt,
    ctaLabel: slide.ctaLabel ?? "",
    description: slide.description ?? "",
    desktopImage: slide.desktopImage,
    enabled: slide.enabled,
    eyebrow: slide.eyebrow ?? "",
    heading: slide.heading ?? "",
    href: slide.href ?? "",
    id: slide.id,
    mobileImage: slide.mobileImage ?? "",
    order: slide.order,
    secondaryCtaLabel: slide.secondaryCtaLabel ?? "",
    secondaryHref: slide.secondaryHref ?? "",
  };
}

function ordered(slides: readonly SlideDraft[]): readonly SlideDraft[] {
  return slides.map((slide, order) => ({ ...slide, order }));
}

function newSlideId(): string {
  return `hero-${crypto.randomUUID()}`;
}

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function destinationType(href: string): DestinationType {
  if (href === "") return "none";
  if (/^\/products\//.test(href)) return "product";
  if (/^\/collections\//.test(href)) return "collection";
  return "custom";
}

function selectedDestinationExists(
  href: string,
  options: readonly HeroDestinationOption[],
): boolean {
  return options.some((option) => option.href === href);
}

function SlideDestinationFields({
  disabled,
  destinations,
  onChange,
  slide,
}: Readonly<{
  disabled: boolean;
  destinations: typeof emptyDestinations;
  onChange: (patch: Partial<SlideDraft>) => void;
  slide: SlideDraft;
}>) {
  const type = destinationType(slide.href);
  const options =
    type === "product" ? destinations.products : destinations.collections;
  const unavailable =
    (type === "product" || type === "collection") &&
    slide.href !== "" &&
    !selectedDestinationExists(slide.href, options);

  return (
    <>
      <label>
        CTA destination type
        <select
          disabled={disabled}
          onChange={(event) => {
            const nextType = event.target.value as DestinationType;
            if (nextType === "none") {
              onChange({ ctaLabel: "", href: "" });
              return;
            }
            if (nextType === "custom") {
              onChange({ href: "/collections" });
              return;
            }
            const first =
              nextType === "product"
                ? destinations.products[0]
                : destinations.collections[0];
            onChange({ href: first?.href ?? "" });
          }}
          value={type}
        >
          <option value="none">None</option>
          <option disabled={destinations.products.length === 0} value="product">Product</option>
          <option disabled={destinations.collections.length === 0} value="collection">Collection</option>
          <option value="custom">Custom internal link</option>
        </select>
      </label>
      {type === "none" ? null : (
        <label>
          CTA label
          <input
            disabled={disabled}
            maxLength={80}
            onChange={(event) => onChange({ ctaLabel: event.target.value })}
            required
            value={slide.ctaLabel}
          />
        </label>
      )}
      {type === "product" || type === "collection" ? (
        <label className="full-field">
          {type === "product" ? "Product" : "Collection"}
          <select
            disabled={disabled}
            onChange={(event) => onChange({ href: event.target.value })}
            required
            value={slide.href}
          >
            {unavailable ? (
              <option value={slide.href}>Unavailable: {slide.href}</option>
            ) : null}
            {options.map((option) => (
              <option key={option.id} value={option.href}>{option.label}</option>
            ))}
          </select>
          {unavailable ? <small className="field-warning">This saved destination is no longer public. Select a replacement before saving.</small> : null}
        </label>
      ) : type === "custom" ? (
        <label className="full-field">
          Internal destination
          <input
            disabled={disabled}
            maxLength={512}
            onChange={(event) => onChange({ href: event.target.value })}
            placeholder="/search?featured=true"
            required
            value={slide.href}
          />
          <small>Use an existing storefront path such as /collections or /search?featured=true.</small>
        </label>
      ) : null}
    </>
  );
}

function SlidePreview({ slide }: Readonly<{ slide: SlideDraft }>) {
  return (
    <div className="hero-admin-preview">
      <div
        aria-label={slide.alt || "Hero image preview"}
        className="hero-admin-preview__image"
        role="img"
        style={slide.desktopImage === "" ? undefined : { backgroundImage: `url("${slide.desktopImage.replaceAll('"', "%22")}")` }}
      />
      <div className="hero-admin-preview__shade" />
      <div className="hero-admin-preview__copy">
        {slide.eyebrow === "" ? null : <p>{slide.eyebrow}</p>}
        {slide.heading === "" ? <h3>Untitled hero slide</h3> : <h3>{slide.heading}</h3>}
        {slide.description === "" ? null : <span>{slide.description}</span>}
        {slide.ctaLabel === "" ? null : <strong>{slide.ctaLabel} →</strong>}
      </div>
    </div>
  );
}

export function HeroCarouselManager() {
  const [record, setRecord] = useState<AdminStorefrontConfig>();
  const [draft, setDraft] = useState<CarouselDraft>();
  const [destinations, setDestinations] = useState(emptyDestinations);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [destinationWarning, setDestinationWarning] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string>();

  useEffect(() => {
    let active = true;

    void getAdminStorefrontConfig()
      .then(async (configuration) => {
        const needsDefaults =
          configuration.configuration.heroCarousel.slides.length === 0;
        let bootstrap: Awaited<ReturnType<typeof getHeroEditorBootstrap>>;
        try {
          bootstrap = await getHeroEditorBootstrap(needsDefaults);
        } catch (caught: unknown) {
          if (needsDefaults) throw caught;
          bootstrap = {
            collectionDestinations: [],
            defaultSlides: [],
            productDestinations: [],
          };
          if (active) {
            setDestinationWarning(
              "Product and collection suggestions are temporarily unavailable. Existing destinations are preserved, and validated custom links remain available.",
            );
          }
        }
        if (!active) return;
        const carousel = configuration.configuration.heroCarousel;
        const slides =
          carousel.slides.length === 0
            ? bootstrap.defaultSlides
            : carousel.slides;
        setRecord(configuration);
        setDestinations({
          collections: bootstrap.collectionDestinations,
          products: bootstrap.productDestinations,
        });
        setDraft({
          autoplay: carousel.autoplay,
          enabled: carousel.enabled,
          intervalMs: carousel.intervalMs,
          slides: ordered(slides.map(toDraft)),
        });
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Hero carousel settings could not be loaded.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const updateCarousel = (patch: Partial<CarouselDraft>) => {
    setDraft((current) =>
      current === undefined ? current : { ...current, ...patch },
    );
    setNotice(undefined);
  };

  const updateSlide = (id: string, patch: Partial<SlideDraft>) => {
    setDraft((current) =>
      current === undefined
        ? current
        : {
            ...current,
            slides: current.slides.map((slide) =>
              slide.id === id ? { ...slide, ...patch } : slide,
            ),
          },
    );
    setNotice(undefined);
  };

  const moveSlide = (index: number, offset: -1 | 1) => {
    setDraft((current) => {
      if (current === undefined) return current;
      const target = index + offset;
      if (target < 0 || target >= current.slides.length) return current;
      const slides = [...current.slides];
      [slides[index], slides[target]] = [slides[target]!, slides[index]!];
      return { ...current, slides: ordered(slides) };
    });
    setNotice(undefined);
  };

  const duplicateSlide = (slide: SlideDraft) => {
    setDraft((current) =>
      current === undefined || current.slides.length >= MAXIMUM_HERO_SLIDES
        ? current
        : {
            ...current,
            slides: ordered([
              ...current.slides,
              {
                ...slide,
                enabled: false,
                heading: slide.heading === "" ? "" : `${slide.heading} copy`,
                id: newSlideId(),
              },
            ]),
          },
    );
    setNotice(undefined);
  };

  const addSlide = () => {
    setDraft((current) =>
      current === undefined || current.slides.length >= MAXIMUM_HERO_SLIDES
        ? current
        : {
            ...current,
            slides: ordered([
              ...current.slides,
              {
                alt: "",
                ctaLabel: "",
                description: "",
                desktopImage: "",
                enabled: false,
                eyebrow: "",
                heading: "",
                href: "",
                id: newSlideId(),
                mobileImage: "",
                order: current.slides.length,
                secondaryCtaLabel: "",
                secondaryHref: "",
              },
            ]),
          },
    );
    setNotice(undefined);
  };

  const save = async () => {
    if (record === undefined || draft === undefined) return;
    setSaving(true);
    setError(undefined);
    setNotice(undefined);
    const candidate = storefrontMerchandisingSchema.safeParse({
      ...record.configuration,
      heroCarousel: {
        autoplay: draft.autoplay,
        enabled: draft.enabled,
        intervalMs: draft.intervalMs,
        slides: ordered(draft.slides).map((slide) => ({
          alt: slide.alt,
          ...(optional(slide.ctaLabel) === undefined
            ? {}
            : { ctaLabel: optional(slide.ctaLabel) }),
          ...(optional(slide.description) === undefined
            ? {}
            : { description: optional(slide.description) }),
          desktopImage: slide.desktopImage,
          enabled: slide.enabled,
          ...(optional(slide.eyebrow) === undefined
            ? {}
            : { eyebrow: optional(slide.eyebrow) }),
          ...(optional(slide.heading) === undefined
            ? {}
            : { heading: optional(slide.heading) }),
          ...(optional(slide.href) === undefined
            ? {}
            : { href: optional(slide.href) }),
          id: slide.id,
          ...(optional(slide.mobileImage) === undefined
            ? {}
            : { mobileImage: optional(slide.mobileImage) }),
          order: slide.order,
          ...(optional(slide.secondaryCtaLabel) === undefined
            ? {}
            : { secondaryCtaLabel: optional(slide.secondaryCtaLabel) }),
          ...(optional(slide.secondaryHref) === undefined
            ? {}
            : { secondaryHref: optional(slide.secondaryHref) }),
        })),
      },
    });

    if (!candidate.success) {
      const issue = candidate.error.issues[0];
      setError(
        issue === undefined
          ? "Hero carousel settings are invalid."
          : `${issue.path.join(" → ")}: ${issue.message}`,
      );
      setSaving(false);
      return;
    }

    try {
      const saved = await saveAdminStorefrontConfig(candidate.data);
      setRecord(saved);
      setDraft({
        ...saved.configuration.heroCarousel,
        slides: saved.configuration.heroCarousel.slides.map(toDraft),
      });
      setNotice("Hero carousel changes published.");
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Hero carousel changes could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (record === undefined || draft === undefined) {
    return (
      <main className="catalogue-page">
        {error === undefined ? (
          <p aria-busy="true">Loading hero carousel settings...</p>
        ) : (
          <section className="catalogue-error" role="alert">
            <h1>Hero carousel unavailable</h1>
            <p>{error}</p>
            <button onClick={() => location.reload()} type="button">Try again</button>
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="catalogue-page hero-admin-page">
      <header className="catalogue-title">
        <div>
          <p className="eyebrow">Storefront merchandising</p>
          <h1>Hero Carousel</h1>
          <p>Control the editorial slides shown at the top of the storefront.</p>
        </div>
        <button className="primary-action" disabled={saving} onClick={() => void save()} type="button">
          {saving ? "Publishing..." : "Publish changes"}
        </button>
      </header>

      {error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}
      {notice === undefined ? null : <p aria-live="polite" className="shell-notice business-notice">{notice}</p>}
      {destinationWarning === undefined ? null : <p className="shell-notice business-notice" role="status">{destinationWarning}</p>}

      <section className="editor-panel hero-general-settings">
        <div>
          <p className="eyebrow">General settings</p>
          <h2>Carousel behaviour</h2>
          <p>Disabling the carousel removes the hero. With one enabled slide, navigation and autoplay stay hidden automatically.</p>
        </div>
        <div className="form-grid">
          <label className="checkbox-label"><input checked={draft.enabled} disabled={saving} onChange={(event) => updateCarousel({ enabled: event.target.checked })} type="checkbox" /> Enable Hero Carousel</label>
          <label className="checkbox-label"><input checked={draft.autoplay} disabled={saving || !draft.enabled} onChange={(event) => updateCarousel({ autoplay: event.target.checked })} type="checkbox" /> Autoplay</label>
          <label>Autoplay interval (seconds)<input disabled={saving || !draft.enabled || !draft.autoplay} max="30" min="5" onChange={(event) => updateCarousel({ intervalMs: Number(event.target.value) * 1_000 })} step="1" type="number" value={draft.intervalMs / 1_000} /></label>
        </div>
      </section>

      <section className="hero-slides-heading">
        <div>
          <p className="eyebrow">Slides manager</p>
          <h2>{draft.slides.length} of {MAXIMUM_HERO_SLIDES} slides</h2>
          <p>Order is saved exactly as shown below.</p>
        </div>
        <button disabled={saving || draft.slides.length >= MAXIMUM_HERO_SLIDES} onClick={addSlide} type="button">Add slide</button>
      </section>

      {draft.slides.length === 0 ? (
        <section className="catalogue-empty">
          <h2>No editable images are available</h2>
          <p>Add a slide and upload a desktop image. Until then, the storefront keeps its existing safe catalogue-driven fallback.</p>
        </section>
      ) : (
        <div className="hero-slide-list">
          {draft.slides.map((slide, index) => (
            <article className={`hero-slide-card${slide.enabled ? " is-enabled" : ""}`} key={slide.id}>
              <header>
                <div><span className="hero-slide-number">{index + 1}</span><div><p>Hero slide</p><h2>{slide.heading || `Slide ${index + 1}`}</h2></div></div>
                <div className="hero-slide-actions">
                  <button disabled={saving || index === 0} onClick={() => moveSlide(index, -1)} type="button">Move up</button>
                  <button disabled={saving || index === draft.slides.length - 1} onClick={() => moveSlide(index, 1)} type="button">Move down</button>
                  <button disabled={saving || draft.slides.length >= MAXIMUM_HERO_SLIDES} onClick={() => duplicateSlide(slide)} type="button">Duplicate</button>
                  <button className="danger-action" disabled={saving} onClick={() => setPendingDeleteId(slide.id)} type="button">Delete</button>
                </div>
              </header>

              <div className="hero-slide-layout">
                <div>
                  <SlidePreview slide={slide} />
                  {slide.mobileImage === "" ? <p className="hero-mobile-note">No mobile-specific image. Desktop image will be used responsively.</p> : <div className="hero-mobile-preview" aria-label="Mobile image preview" role="img" style={{ backgroundImage: `url("${slide.mobileImage.replaceAll('"', "%22")}")` }} />}
                </div>

                <div className="hero-slide-fields">
                  <label className="checkbox-label"><input checked={slide.enabled} disabled={saving} onChange={(event) => updateSlide(slide.id, { enabled: event.target.checked })} type="checkbox" /> Enable this slide</label>
                  <div className="hero-upload-grid">
                    <div>
                      <MediaUploadField allowDelete={false} context="storefront" disabled={saving} label={slide.desktopImage === "" ? "Upload desktop image" : "Replace desktop image"} onUploaded={(url) => updateSlide(slide.id, { desktopImage: url })} />
                      <small>Required. Uploading a replacement does not remove an image still referenced elsewhere.</small>
                    </div>
                    <div>
                      <MediaUploadField context="storefront" disabled={saving} label={slide.mobileImage === "" ? "Upload optional mobile image" : "Replace mobile image"} onUploaded={(url, replacedUrl) => { if (url !== "") updateSlide(slide.id, { mobileImage: url }); else if (replacedUrl === slide.mobileImage) updateSlide(slide.id, { mobileImage: "" }); }} />
                      {slide.mobileImage === "" ? null : <button className="text-action" disabled={saving} onClick={() => updateSlide(slide.id, { mobileImage: "" })} type="button">Remove mobile image reference</button>}
                    </div>
                  </div>
                  <div className="form-grid">
                    <label className="full-field">Alternative text<input maxLength={240} onChange={(event) => updateSlide(slide.id, { alt: event.target.value })} required value={slide.alt} /></label>
                    <label>Eyebrow<input maxLength={80} onChange={(event) => updateSlide(slide.id, { eyebrow: event.target.value })} value={slide.eyebrow} /></label>
                    <label>Heading<input maxLength={180} onChange={(event) => updateSlide(slide.id, { heading: event.target.value })} value={slide.heading} /></label>
                    <label className="full-field">Supporting text<textarea maxLength={500} onChange={(event) => updateSlide(slide.id, { description: event.target.value })} rows={3} value={slide.description} /></label>
                    <SlideDestinationFields disabled={saving} destinations={destinations} onChange={(patch) => updateSlide(slide.id, patch)} slide={slide} />
                  </div>
                  <details className="secondary-cta-fields">
                    <summary>Optional secondary CTA</summary>
                    <div className="form-grid">
                      <label>Secondary CTA label<input maxLength={80} onChange={(event) => updateSlide(slide.id, { secondaryCtaLabel: event.target.value })} value={slide.secondaryCtaLabel} /></label>
                      <label>Secondary internal destination<input maxLength={512} onChange={(event) => updateSlide(slide.id, { secondaryHref: event.target.value })} placeholder="/search" value={slide.secondaryHref} /></label>
                    </div>
                  </details>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="hero-save-footer">
        <span>{record.updatedAt === null ? "Using current storefront defaults" : `Last published ${new Date(record.updatedAt).toLocaleString()}`}</span>
        <button className="primary-action" disabled={saving} onClick={() => void save()} type="button">{saving ? "Publishing..." : "Publish changes"}</button>
      </div>

      {pendingDeleteId === undefined ? null : (
        <div className="confirmation-backdrop">
          <div aria-labelledby="delete-slide-title" aria-modal="true" className="confirmation-dialog" role="dialog">
            <p className="eyebrow">Confirm deletion</p>
            <h2 id="delete-slide-title">Delete this hero slide?</h2>
            <p>The slide is removed from this draft. Publish changes to remove it from the storefront.</p>
            <div>
              <button onClick={() => setPendingDeleteId(undefined)} type="button">Keep slide</button>
              <button className="danger-action" onClick={() => { setDraft((current) => current === undefined ? current : { ...current, slides: ordered(current.slides.filter((slide) => slide.id !== pendingDeleteId)) }); setNotice(undefined); setPendingDeleteId(undefined); }} type="button">Delete slide</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
