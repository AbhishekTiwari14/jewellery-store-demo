"use client";

import {
  storefrontMerchandisingSchema,
  type AdminStorefrontConfig,
} from "@jewellery/config";
import { useEffect, useState } from "react";

import {
  getAdminStorefrontConfig,
  saveAdminStorefrontConfig,
} from "../../lib/admin-api-client";

const announcementSpeeds = {
  fast: 15,
  normal: 30,
  slow: 45,
} as const;
type AnnouncementSpeed = keyof typeof announcementSpeeds;

type AnnouncementDraft = Readonly<{
  enabled: boolean;
  href: string;
  scrolling: boolean;
  speed: AnnouncementSpeed;
  text: string;
}>;

function closestSpeed(seconds: number): AnnouncementSpeed {
  if (seconds <= 22) return "fast";
  if (seconds <= 37) return "normal";
  return "slow";
}

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function AnnouncementBarManager() {
  const [record, setRecord] = useState<AdminStorefrontConfig>();
  const [draft, setDraft] = useState<AnnouncementDraft>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void getAdminStorefrontConfig()
      .then((configuration) => {
        if (!active) return;
        const announcement = configuration.configuration.announcementBar;
        setRecord(configuration);
        setDraft({
          enabled: announcement.enabled,
          href: announcement.href ?? "",
          scrolling: announcement.scrolling,
          speed: closestSpeed(announcement.speedSeconds),
          text: announcement.text,
        });
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Announcement bar settings could not be loaded.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const updateDraft = (patch: Partial<AnnouncementDraft>) => {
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
      announcementBar: {
        enabled: draft.enabled,
        ...(optional(draft.href) === undefined
          ? {}
          : { href: optional(draft.href) }),
        scrolling: draft.scrolling,
        speedSeconds: announcementSpeeds[draft.speed],
        text: draft.text,
      },
    });

    if (!candidate.success) {
      const issue = candidate.error.issues[0];
      setError(
        issue === undefined
          ? "Announcement bar settings are invalid."
          : `${issue.path.join(" → ")}: ${issue.message}`,
      );
      setSaving(false);
      return;
    }

    try {
      const saved = await saveAdminStorefrontConfig(candidate.data);
      const announcement = saved.configuration.announcementBar;
      setRecord(saved);
      setDraft({
        enabled: announcement.enabled,
        href: announcement.href ?? "",
        scrolling: announcement.scrolling,
        speed: closestSpeed(announcement.speedSeconds),
        text: announcement.text,
      });
      setNotice("Announcement bar changes published.");
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Announcement bar changes could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (record === undefined || draft === undefined) {
    return (
      <main className="catalogue-page">
        {error === undefined ? (
          <p aria-busy="true">Loading announcement bar settings...</p>
        ) : (
          <section className="catalogue-error" role="alert">
            <h1>Announcement bar unavailable</h1>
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
          <h1>Announcement Bar</h1>
          <p>Publish one concise message above the storefront header.</p>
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
          <h2>Announcement</h2>
          <p>Use a short message. Links must point to a valid internal storefront destination.</p>
        </div>
        <div className="form-grid">
          <label className="checkbox-label full-field">
            <input checked={draft.enabled} disabled={saving} onChange={(event) => updateDraft({ enabled: event.target.checked })} type="checkbox" />
            Enable announcement bar
          </label>
          <label className="full-field">
            Text
            <textarea disabled={saving} maxLength={180} onChange={(event) => updateDraft({ text: event.target.value })} required rows={3} value={draft.text} />
          </label>
          <label className="full-field">
            Optional internal destination
            <input disabled={saving} maxLength={512} onChange={(event) => updateDraft({ href: event.target.value })} placeholder="/collections" value={draft.href} />
          </label>
          <label>
            Presentation
            <select disabled={saving} onChange={(event) => updateDraft({ scrolling: event.target.value === "scrolling" })} value={draft.scrolling ? "scrolling" : "static"}>
              <option value="static">Static</option>
              <option value="scrolling">Scrolling</option>
            </select>
          </label>
          <label>
            Scrolling speed
            <select disabled={saving || !draft.scrolling} onChange={(event) => updateDraft({ speed: event.target.value as AnnouncementSpeed })} value={draft.speed}>
              <option value="slow">Slow</option>
              <option value="normal">Normal</option>
              <option value="fast">Fast</option>
            </select>
          </label>
        </div>
      </section>

      <section aria-label="Announcement preview" className="storefront-promotion-preview">
        <p className="eyebrow">Preview</p>
        {draft.enabled ? (
          <div className={`announcement-admin-preview${draft.scrolling ? " is-scrolling" : ""}`}>
            <span>{draft.text.trim() || "Your announcement will appear here."}</span>
          </div>
        ) : (
          <p className="storefront-promotion-preview__empty">The announcement bar is disabled and will not occupy storefront space.</p>
        )}
      </section>
    </main>
  );
}
