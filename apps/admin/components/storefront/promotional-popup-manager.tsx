"use client";

import {
  storefrontMerchandisingSchema,
  type AdminStorefrontConfig,
  type StorefrontMerchandising,
} from "@jewellery/config";
import { useEffect, useState } from "react";

import {
  getAdminStorefrontConfig,
  saveAdminStorefrontConfig,
} from "../../lib/admin-api-client";
import { MediaUploadField } from "../media/media-upload-field";

type PopupFrequency = StorefrontMerchandising["promoPopup"]["frequency"];
type PopupDraft = Readonly<{
  alt: string;
  delayMs: 0 | 2_000 | 5_000;
  enabled: boolean;
  frequency: PopupFrequency;
  href: string;
  image: string;
}>;

function supportedDelay(delayMs: number): PopupDraft["delayMs"] {
  if (delayMs <= 1_000) return 0;
  if (delayMs <= 3_500) return 2_000;
  return 5_000;
}

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function toDraft(popup: StorefrontMerchandising["promoPopup"]): PopupDraft {
  return {
    alt: popup.alt ?? "",
    delayMs: supportedDelay(popup.delayMs),
    enabled: popup.enabled,
    frequency: popup.frequency,
    href: popup.href ?? "",
    image: popup.image ?? "",
  };
}

export function PromotionalPopupManager() {
  const [record, setRecord] = useState<AdminStorefrontConfig>();
  const [draft, setDraft] = useState<PopupDraft>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void getAdminStorefrontConfig()
      .then((configuration) => {
        if (!active) return;
        setRecord(configuration);
        setDraft(toDraft(configuration.configuration.promoPopup));
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Promotional popup settings could not be loaded.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const updateDraft = (patch: Partial<PopupDraft>) => {
    setDraft((current) =>
      current === undefined ? current : { ...current, ...patch },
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
      promoPopup: {
        ...(optional(draft.alt) === undefined ? {} : { alt: optional(draft.alt) }),
        delayMs: draft.delayMs,
        enabled: draft.enabled,
        frequency: draft.frequency,
        ...(optional(draft.href) === undefined ? {} : { href: optional(draft.href) }),
        ...(optional(draft.image) === undefined ? {} : { image: optional(draft.image) }),
      },
    });

    if (!candidate.success) {
      const issue = candidate.error.issues[0];
      setError(
        issue === undefined
          ? "Promotional popup settings are invalid."
          : `${issue.path.join(" → ")}: ${issue.message}`,
      );
      setSaving(false);
      return;
    }

    try {
      const saved = await saveAdminStorefrontConfig(candidate.data);
      setRecord(saved);
      setDraft(toDraft(saved.configuration.promoPopup));
      setNotice("Promotional popup changes published.");
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Promotional popup changes could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (record === undefined || draft === undefined) {
    return (
      <main className="catalogue-page">
        {error === undefined ? (
          <p aria-busy="true">Loading promotional popup settings...</p>
        ) : (
          <section className="catalogue-error" role="alert">
            <h1>Promotional popup unavailable</h1>
            <p>{error}</p>
            <button onClick={() => location.reload()} type="button">Try again</button>
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="catalogue-page storefront-promotion-page">
      <header className="catalogue-title">
        <div>
          <p className="eyebrow">Storefront merchandising</p>
          <h1>Promotional Popup</h1>
          <p>Schedule one focused image promotion without delaying the storefront.</p>
        </div>
        <button className="primary-action" disabled={saving} onClick={() => void save()} type="button">
          {saving ? "Publishing..." : "Publish changes"}
        </button>
      </header>

      {error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}
      {notice === undefined ? null : <p aria-live="polite" className="shell-notice business-notice">{notice}</p>}

      <section className="editor-panel storefront-promotion-editor">
        <div>
          <p className="eyebrow">Settings</p>
          <h2>Popup behaviour</h2>
          <p>An enabled popup requires an uploaded image. Destinations must be internal storefront paths.</p>
        </div>
        <div className="form-grid">
          <label className="checkbox-label full-field">
            <input checked={draft.enabled} disabled={saving} onChange={(event) => updateDraft({ enabled: event.target.checked })} type="checkbox" />
            Enable promotional popup
          </label>
          <label>
            Delay
            <select disabled={saving} onChange={(event) => updateDraft({ delayMs: Number(event.target.value) as PopupDraft["delayMs"] })} value={draft.delayMs}>
              <option value={0}>Immediate</option>
              <option value={2_000}>2 seconds</option>
              <option value={5_000}>5 seconds</option>
            </select>
          </label>
          <label>
            Frequency
            <select disabled={saving} onChange={(event) => updateDraft({ frequency: event.target.value as PopupFrequency })} value={draft.frequency}>
              <option value="always">Every visit</option>
              <option value="once_per_session">Once per browser session</option>
              <option value="once_per_day">Once per day</option>
            </select>
          </label>
          <label className="full-field">
            Optional alternative text
            <input disabled={saving} maxLength={240} onChange={(event) => updateDraft({ alt: event.target.value })} value={draft.alt} />
          </label>
          <label className="full-field">
            Optional internal destination
            <input disabled={saving} maxLength={512} onChange={(event) => updateDraft({ href: event.target.value })} placeholder="/collections" value={draft.href} />
          </label>
        </div>
        <div className="storefront-popup-upload">
          <MediaUploadField context="storefront" disabled={saving} label={draft.image === "" ? "Upload promotional image" : "Replace promotional image"} onUploaded={(url, replacedUrl) => {
            if (url !== "") updateDraft({ image: url });
            else if (replacedUrl === draft.image) updateDraft({ image: "" });
          }} />
          {draft.image === "" ? null : (
            <button className="text-action" disabled={saving} onClick={() => updateDraft({ image: "", enabled: false })} type="button">
              Remove image reference and disable popup
            </button>
          )}
        </div>
      </section>

      <section aria-label="Promotional popup preview" className="storefront-promotion-preview">
        <p className="eyebrow">Preview</p>
        {draft.image === "" ? (
          <p className="storefront-promotion-preview__empty">Upload an image to preview the popup.</p>
        ) : (
          <div className="popup-admin-preview">
            <div aria-label={draft.alt || "Promotional image preview"} role="img" style={{ backgroundImage: `url("${draft.image.replaceAll('"', "%22")}")` }} />
            <span aria-hidden="true">×</span>
          </div>
        )}
      </section>
    </main>
  );
}
