"use client";

import {
  MAXIMUM_PROMOTIONAL_BANNERS,
  STOREFRONT_BANNER_PLACEMENTS,
  storefrontMerchandisingSchema,
  type AdminStorefrontConfig,
  type HomepageSectionConfiguration,
  type StorefrontBannerPlacement,
} from "@jewellery/config";
import { useEffect, useState } from "react";

import {
  getAdminStorefrontConfig,
  saveAdminStorefrontConfig,
} from "../../lib/admin-api-client";
import { MediaUploadField } from "../media/media-upload-field";

const sectionLabels = {
  best_sellers: "Best Sellers",
  featured_collections: "Featured Collections",
  featured_products: "Featured Products",
  new_arrivals: "New Arrivals",
} as const;

const placementLabels: Record<StorefrontBannerPlacement, string> = {
  after_best_sellers: "After Best Sellers",
  after_featured_collections: "After Featured Collections",
  after_featured_products: "After Featured Products",
  after_hero: "After Hero",
  after_new_arrivals: "After New Arrivals",
};

type BannerDraft = Readonly<{
  alt: string;
  desktopImage: string;
  enabled: boolean;
  href: string;
  id: string;
  mobileImage: string;
  order: number;
  placement: StorefrontBannerPlacement;
}>;

type HomepageLayoutDraft = Readonly<{
  banners: readonly BannerDraft[];
  sections: readonly HomepageSectionConfiguration[];
}>;

function toDraft(record: AdminStorefrontConfig): HomepageLayoutDraft {
  return {
    banners: record.configuration.promotionalBanners.map((banner) => ({
      alt: banner.alt,
      desktopImage: banner.desktopImage,
      enabled: banner.enabled,
      href: banner.href ?? "",
      id: banner.id,
      mobileImage: banner.mobileImage ?? "",
      order: banner.order,
      placement: banner.placement,
    })),
    sections: [...record.configuration.homepageSections].sort(
      (left, right) =>
        left.order - right.order || left.id.localeCompare(right.id),
    ),
  };
}

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function reindex<T extends Readonly<{ order: number }>>(items: readonly T[]): T[] {
  return items.map((item, order) => ({ ...item, order }));
}

function move<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item === undefined) return next;
  next.splice(to, 0, item);
  return next;
}

function createBannerId(): string {
  return `banner-${globalThis.crypto.randomUUID()}`;
}

export function HomepageLayoutManager() {
  const [record, setRecord] = useState<AdminStorefrontConfig>();
  const [draft, setDraft] = useState<HomepageLayoutDraft>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void getAdminStorefrontConfig()
      .then((configuration) => {
        if (!active) return;
        setRecord(configuration);
        setDraft(toDraft(configuration));
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Homepage layout settings could not be loaded.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const updateDraft = (
    updater: (current: HomepageLayoutDraft) => HomepageLayoutDraft,
  ) => {
    setDraft((current) => (current === undefined ? current : updater(current)));
    setNotice(undefined);
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    updateDraft((current) => ({
      ...current,
      sections: reindex(move(current.sections, index, index + direction)),
    }));
  };

  const toggleSection = (id: HomepageSectionConfiguration["id"]) => {
    updateDraft((current) => ({
      ...current,
      sections: current.sections.map((section) =>
        section.id === id
          ? { ...section, enabled: !section.enabled }
          : section,
      ),
    }));
  };

  const updateBanner = (id: string, patch: Partial<BannerDraft>) => {
    updateDraft((current) => ({
      ...current,
      banners: current.banners.map((banner) =>
        banner.id === id ? { ...banner, ...patch } : banner,
      ),
    }));
  };

  const moveBanner = (id: string, direction: -1 | 1) => {
    updateDraft((current) => {
      const banner = current.banners.find((item) => item.id === id);
      if (banner === undefined) return current;
      const peers = current.banners.filter(
        (item) => item.placement === banner.placement,
      );
      const peerIndex = peers.findIndex((item) => item.id === id);
      const target = peers[peerIndex + direction];
      if (target === undefined) return current;
      const from = current.banners.findIndex((item) => item.id === id);
      const to = current.banners.findIndex((item) => item.id === target.id);
      return { ...current, banners: reindex(move(current.banners, from, to)) };
    });
  };

  const addBanner = () => {
    updateDraft((current) => {
      if (current.banners.length >= MAXIMUM_PROMOTIONAL_BANNERS) return current;
      return {
        ...current,
        banners: [
          ...current.banners,
          {
            alt: "",
            desktopImage: "",
            enabled: false,
            href: "",
            id: createBannerId(),
            mobileImage: "",
            order: current.banners.length,
            placement: "after_hero",
          },
        ],
      };
    });
  };

  const deleteBanner = (id: string) => {
    updateDraft((current) => ({
      ...current,
      banners: reindex(current.banners.filter((banner) => banner.id !== id)),
    }));
  };

  const save = async () => {
    if (record === undefined || draft === undefined) return;
    setSaving(true);
    setError(undefined);
    setNotice(undefined);

    const candidate = storefrontMerchandisingSchema.safeParse({
      ...record.configuration,
      homepageSections: reindex(draft.sections),
      promotionalBanners: reindex(draft.banners).map((banner) => ({
        alt: banner.alt,
        desktopImage: banner.desktopImage,
        enabled: banner.enabled,
        ...(optional(banner.href) === undefined
          ? {}
          : { href: optional(banner.href) }),
        id: banner.id,
        ...(optional(banner.mobileImage) === undefined
          ? {}
          : { mobileImage: optional(banner.mobileImage) }),
        order: banner.order,
        placement: banner.placement,
      })),
    });

    if (!candidate.success) {
      const issue = candidate.error.issues[0];
      setError(
        issue === undefined
          ? "Homepage layout settings are invalid."
          : `${issue.path.join(" → ")}: ${issue.message}`,
      );
      setSaving(false);
      return;
    }

    try {
      const saved = await saveAdminStorefrontConfig(candidate.data);
      setRecord(saved);
      setDraft(toDraft(saved));
      setNotice("Homepage layout changes published.");
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Homepage layout changes could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (record === undefined || draft === undefined) {
    return (
      <main className="catalogue-page">
        {error === undefined ? (
          <p aria-busy="true">Loading homepage layout settings...</p>
        ) : (
          <section className="catalogue-error" role="alert">
            <h1>Homepage layout unavailable</h1>
            <p>{error}</p>
            <button onClick={() => location.reload()} type="button">Try again</button>
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="catalogue-page homepage-layout-page">
      <header className="catalogue-title">
        <div>
          <p className="eyebrow">Storefront merchandising</p>
          <h1>Homepage Layout</h1>
          <p>Control existing sections and place image banners in approved slots.</p>
        </div>
        <button className="primary-action" disabled={saving} onClick={() => void save()} type="button">
          {saving ? "Publishing..." : "Publish changes"}
        </button>
      </header>

      {error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}
      {notice === undefined ? null : <p aria-live="polite" className="shell-notice business-notice">{notice}</p>}

      <section className="editor-panel homepage-sections-editor">
        <div className="hero-slides-heading">
          <div>
            <p className="eyebrow">Existing components</p>
            <h2>Homepage Sections</h2>
            <p>Reorder or hide the sections already built into the storefront.</p>
          </div>
        </div>
        <ol className="homepage-section-list">
          {draft.sections.map((section, index) => (
            <li className={section.enabled ? "is-enabled" : undefined} key={section.id}>
              <span className="hero-slide-number" aria-hidden="true">{index + 1}</span>
              <label className="checkbox-label">
                <input checked={section.enabled} disabled={saving} onChange={() => toggleSection(section.id)} type="checkbox" />
                {sectionLabels[section.id]}
              </label>
              <div className="hero-slide-actions">
                <button aria-label={`Move ${sectionLabels[section.id]} up`} disabled={saving || index === 0} onClick={() => moveSection(index, -1)} type="button">Move up</button>
                <button aria-label={`Move ${sectionLabels[section.id]} down`} disabled={saving || index === draft.sections.length - 1} onClick={() => moveSection(index, 1)} type="button">Move down</button>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="homepage-banners-editor">
        <div className="hero-slides-heading">
          <div>
            <p className="eyebrow">Approved placements</p>
            <h2>Promotional Banners</h2>
            <p>Upload responsive campaign artwork and place it between known homepage sections.</p>
          </div>
          <button disabled={saving || draft.banners.length >= MAXIMUM_PROMOTIONAL_BANNERS} onClick={addBanner} type="button">Add banner</button>
        </div>

        {draft.banners.length === 0 ? (
          <div className="catalogue-empty homepage-banner-empty">
            <h2>No promotional banners</h2>
            <p>The current homepage remains unchanged until a banner is added and published.</p>
          </div>
        ) : (
          <div className="homepage-banner-list">
            {draft.banners.map((banner) => {
              const peers = draft.banners.filter(
                (item) => item.placement === banner.placement,
              );
              const peerIndex = peers.findIndex((item) => item.id === banner.id);
              return (
                <article className={`homepage-banner-card${banner.enabled ? " is-enabled" : ""}`} key={banner.id}>
                  <header>
                    <div>
                      <span className="hero-slide-number" aria-hidden="true">{peerIndex + 1}</span>
                      <div><p>{placementLabels[banner.placement]}</p><h3>{banner.alt.trim() || "Untitled banner"}</h3></div>
                    </div>
                    <div className="hero-slide-actions">
                      <button aria-label={`Move ${banner.alt || "banner"} up`} disabled={saving || peerIndex === 0} onClick={() => moveBanner(banner.id, -1)} type="button">Move up</button>
                      <button aria-label={`Move ${banner.alt || "banner"} down`} disabled={saving || peerIndex === peers.length - 1} onClick={() => moveBanner(banner.id, 1)} type="button">Move down</button>
                      <button className="danger-action" disabled={saving} onClick={() => deleteBanner(banner.id)} type="button">Delete</button>
                    </div>
                  </header>
                  <div className="homepage-banner-layout">
                    <div className="homepage-banner-preview">
                      {banner.desktopImage === "" ? (
                        <p>Upload a desktop image to preview this banner.</p>
                      ) : (
                        // Admin previews must support runtime-configured storage hosts.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img alt={banner.alt || "Promotional banner preview"} src={banner.desktopImage} />
                      )}
                    </div>
                    <div className="homepage-banner-fields">
                      <label className="checkbox-label">
                        <input checked={banner.enabled} disabled={saving} onChange={(event) => updateBanner(banner.id, { enabled: event.target.checked })} type="checkbox" />
                        Enable banner
                      </label>
                      <div className="hero-upload-grid">
                        <MediaUploadField allowDelete={false} context="storefront" disabled={saving} label={banner.desktopImage === "" ? "Upload desktop image" : "Replace desktop image"} onUploaded={(url) => updateBanner(banner.id, { desktopImage: url })} />
                        <div>
                          <MediaUploadField context="storefront" disabled={saving} label={banner.mobileImage === "" ? "Upload optional mobile image" : "Replace mobile image"} onUploaded={(url, replacedUrl) => {
                            if (url !== "") updateBanner(banner.id, { mobileImage: url });
                            else if (replacedUrl === banner.mobileImage) updateBanner(banner.id, { mobileImage: "" });
                          }} />
                          {banner.mobileImage === "" ? null : <button className="text-action" disabled={saving} onClick={() => updateBanner(banner.id, { mobileImage: "" })} type="button">Remove mobile image</button>}
                        </div>
                      </div>
                      <div className="form-grid">
                        <label>Alt text<input disabled={saving} maxLength={240} onChange={(event) => updateBanner(banner.id, { alt: event.target.value })} required value={banner.alt} /></label>
                        <label>Placement<select disabled={saving} onChange={(event) => updateBanner(banner.id, { placement: event.target.value as StorefrontBannerPlacement })} value={banner.placement}>{STOREFRONT_BANNER_PLACEMENTS.map((placement) => <option key={placement} value={placement}>{placementLabels[placement]}</option>)}</select></label>
                        <label className="full-field">Optional internal destination<input disabled={saving} maxLength={512} onChange={(event) => updateBanner(banner.id, { href: event.target.value })} placeholder="/collections" value={banner.href} /></label>
                      </div>
                      {banner.mobileImage === "" ? null : (
                        <div className="homepage-banner-mobile-preview">
                          {/* Admin previews support runtime-configured storage hosts. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img alt="" src={banner.mobileImage} />
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
