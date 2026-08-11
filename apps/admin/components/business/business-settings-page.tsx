"use client";

import {
  BRAND_FONT_FAMILIES,
  brandConfigurationDocumentSchema,
  contrastRatio,
  privateBrandSettingsInputSchema,
  type PrivateBrandSettings,
} from "@jewellery/config";
import { type FormEvent, useEffect, useState } from "react";

import {
  downloadBrandConfiguration,
  getAdminSettings,
  importBrandConfiguration,
  saveAdminSettings,
} from "../../lib/admin-api-client";
import { MediaUploadField } from "../media/media-upload-field";

function download(blob: Blob, filename: string) { const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url); }

export function BusinessSettingsPage() {
  const [settings, setSettings] = useState<PrivateBrandSettings>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [preview, setPreview] = useState<PrivateBrandSettings>();

  useEffect(() => {
    getAdminSettings().then((value) => { setSettings(value); setPreview(value); }).catch((caught: unknown) => {
      setError(
        caught instanceof Error
          ? caught.message
          : "Business settings could not be loaded.",
      );
    });
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const optionalText = (name: string): string | undefined => {
      const value = String(values.get(name) ?? "").trim();
      return value === "" ? undefined : value;
    };
    const parsed = privateBrandSettingsInputSchema.safeParse({
      contact: {
        email: values.get("email"),
        facebookUrl: optionalText("facebookUrl"),
        instagramUrl: optionalText("instagramUrl"),
        phone: values.get("phone"),
        pinterestUrl: optionalText("pinterestUrl"),
        whatsappPhone: optionalText("whatsappPhone"),
        youtubeUrl: optionalText("youtubeUrl"),
      },
      faviconUrl: optionalText("faviconUrl"),
      features: {
        analyticsEnabled: values.get("analyticsEnabled") === "on",
        discountCodesEnabled: values.get("discountCodesEnabled") === "on",
        orderTrackingEnabled: values.get("orderTrackingEnabled") === "on",
        searchEnabled: values.get("searchEnabled") === "on",
      },
      legalName: values.get("legalName"),
      logoUrl: optionalText("logoUrl"),
      name: values.get("name"),
      reportRecipients: String(values.get("reportRecipients") ?? "")
        .split("\n")
        .map((recipient) => recipient.trim())
        .filter(Boolean),
      seo: { description: values.get("seoDescription"), ogImageUrl: optionalText("ogImageUrl"), title: values.get("seoTitle") },
      tagline: values.get("tagline"),
      theme: {
        accentColour: values.get("accentColour"),
        backgroundColour: values.get("backgroundColour"),
        bodyFontFamily: values.get("bodyFontFamily"),
        headingFontFamily: values.get("headingFontFamily"),
        primaryColour: values.get("primaryColour"),
        secondaryColour: values.get("secondaryColour"),
        textColour: values.get("textColour"),
      },
      timezone: values.get("timezone"),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Business settings are invalid.");
      return;
    }

    try {
      const saved = await saveAdminSettings(parsed.data); setSettings(saved); setPreview(saved);
      setError(undefined);
      setNotice("Protected business settings saved.");
    } catch (caught: unknown) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Business settings could not be saved.",
      );
    }
  }

  if (settings === undefined) {
    return (
      <main className="catalogue-page">
        {error === undefined ? (
          <p aria-busy="true">Loading protected business settings...</p>
        ) : (
          <p role="alert">{error}</p>
        )}
      </main>
    );
  }

  const visible = preview ?? settings;
  const textContrast = contrastRatio(visible.theme.textColour, visible.theme.backgroundColour);
  const updatePreview = (input: Partial<PrivateBrandSettings>) => setPreview((current) => ({ ...(current ?? settings), ...input }));
  const updateTheme = (field: keyof PrivateBrandSettings["theme"], value: string) => setPreview((current) => ({ ...(current ?? settings), theme: { ...(current ?? settings).theme, [field]: value } }));

  return (
    <main className="catalogue-page business-page">
      <header className="catalogue-title">
        <div>
          <p className="eyebrow">Owner access</p>
          <h1>Business settings</h1>
          <p>Private brand, contact, reporting and storefront feature controls.</p>
        </div>
      </header>
      {error === undefined ? null : (
        <p className="catalogue-form-error" role="alert">{error}</p>
      )}
      {notice === undefined ? null : (
        <p className="shell-notice business-notice">{notice}</p>
      )}
      <form className="business-content-form" key={`${settings.name}:${settings.logoUrl ?? "wordmark"}:${settings.theme.primaryColour}`} onSubmit={submit}>
        <section className="brand-live-preview" style={{ background: visible.theme.backgroundColour, color: visible.theme.textColour, fontFamily: visible.theme.bodyFontFamily }}><div><p style={{ color: visible.theme.accentColour }}>Live storefront preview</p><h2 style={{ fontFamily: visible.theme.headingFontFamily }}>{visible.name}</h2><p>{visible.tagline}</p><button style={{ background: visible.theme.primaryColour, color: "white" }} type="button">Primary action</button></div>{visible.logoUrl === undefined ? null : <span aria-label={`${visible.name} logo preview`} className="brand-live-preview-logo" role="img" style={{ backgroundImage: `url(${visible.logoUrl})` }} />}</section>
        <p className={`contrast-result ${textContrast >= 4.5 ? "contrast-pass" : "contrast-fail"}`} role="status">Text/background contrast: {textContrast.toFixed(2)}:1 · {textContrast >= 4.5 ? "WCAG AA pass" : "WCAG AA requires 4.5:1"}</p>
        <section className="editor-panel">
          <h2>Business identity</h2>
          <div className="form-grid">
            <label>Display name<input defaultValue={settings.name} name="name" onChange={(event) => updatePreview({ name: event.target.value })} required /></label>
            <label>Legal name<input defaultValue={settings.legalName} name="legalName" required /></label>
            <label className="full-field">Tagline<input defaultValue={settings.tagline} name="tagline" onChange={(event) => updatePreview({ tagline: event.target.value })} required /></label>
            <label>Logo URL<input defaultValue={settings.logoUrl} name="logoUrl" onChange={(event) => updatePreview({ logoUrl: event.target.value || undefined })} type="url" /></label>
            <label>Favicon URL<input defaultValue={settings.faviconUrl} name="faviconUrl" type="url" /></label>
            <MediaUploadField context="brand" label="Upload logo" onUploaded={(url) => { const input = document.querySelector<HTMLInputElement>('input[name="logoUrl"]'); if (input !== null) input.value = url; updatePreview({ logoUrl: url || undefined }); }} />
            <MediaUploadField context="brand" label="Upload favicon" onUploaded={(url) => { const input = document.querySelector<HTMLInputElement>('input[name="faviconUrl"]'); if (input !== null) input.value = url; }} />
            <label>Timezone<input defaultValue={settings.timezone} name="timezone" placeholder="Asia/Kolkata" required /></label>
            <label>Report recipients, one per line<textarea defaultValue={settings.reportRecipients.join("\n")} name="reportRecipients" rows={4} /></label>
          </div>
        </section>
        <section className="editor-panel">
          <h2>Customer contact</h2>
          <div className="form-grid">
            <label>Email<input defaultValue={settings.contact.email} name="email" required type="email" /></label>
            <label>Phone<input defaultValue={settings.contact.phone} name="phone" placeholder="+919876543210" required /></label>
            <label>WhatsApp phone<input defaultValue={settings.contact.whatsappPhone} name="whatsappPhone" /></label>
            <label>Instagram URL<input defaultValue={settings.contact.instagramUrl} name="instagramUrl" type="url" /></label>
            <label>Facebook URL<input defaultValue={settings.contact.facebookUrl} name="facebookUrl" type="url" /></label>
            <label>Pinterest URL<input defaultValue={settings.contact.pinterestUrl} name="pinterestUrl" type="url" /></label>
            <label>YouTube URL<input defaultValue={settings.contact.youtubeUrl} name="youtubeUrl" type="url" /></label>
          </div>
        </section>
        <section className="editor-panel"><h2>Search and sharing</h2><div className="form-grid"><label>SEO title<input defaultValue={settings.seo.title} name="seoTitle" required /></label><label className="full-field">SEO description<textarea defaultValue={settings.seo.description} name="seoDescription" required /></label><label>Social sharing image URL<input defaultValue={settings.seo.ogImageUrl} name="ogImageUrl" type="url" /></label></div></section>
        <section className="editor-panel">
          <h2>Storefront features</h2>
          <fieldset className="checkbox-group feature-checkboxes">
            <legend>Public capabilities</legend>
            <label><input defaultChecked={settings.features.searchEnabled} name="searchEnabled" type="checkbox" />Search</label>
            <label><input defaultChecked={settings.features.discountCodesEnabled} name="discountCodesEnabled" type="checkbox" />Discount codes</label>
            <label><input defaultChecked={settings.features.orderTrackingEnabled} name="orderTrackingEnabled" type="checkbox" />Order tracking</label>
            <label><input defaultChecked={settings.features.analyticsEnabled} name="analyticsEnabled" type="checkbox" />Analytics</label>
          </fieldset>
        </section>
        <section className="editor-panel">
          <h2>Theme</h2>
          <div className="form-grid theme-fields">
            <label>Primary colour<input defaultValue={settings.theme.primaryColour} name="primaryColour" onChange={(event) => updateTheme("primaryColour", event.target.value)} type="color" /></label>
            <label>Secondary colour<input defaultValue={settings.theme.secondaryColour} name="secondaryColour" type="color" /></label>
            <label>Accent colour<input defaultValue={settings.theme.accentColour} name="accentColour" onChange={(event) => updateTheme("accentColour", event.target.value)} type="color" /></label>
            <label>Background colour<input defaultValue={settings.theme.backgroundColour} name="backgroundColour" onChange={(event) => updateTheme("backgroundColour", event.target.value)} type="color" /></label>
            <label>Text colour<input defaultValue={settings.theme.textColour} name="textColour" onChange={(event) => updateTheme("textColour", event.target.value)} type="color" /></label>
            <label>Heading font family<select defaultValue={settings.theme.headingFontFamily} name="headingFontFamily" onChange={(event) => updateTheme("headingFontFamily", event.target.value)}>{BRAND_FONT_FAMILIES.map((font) => <option key={font}>{font}</option>)}</select></label>
            <label>Body font family<select defaultValue={settings.theme.bodyFontFamily} name="bodyFontFamily" onChange={(event) => updateTheme("bodyFontFamily", event.target.value)}>{BRAND_FONT_FAMILIES.map((font) => <option key={font}>{font}</option>)}</select></label>
          </div>
        </section>
        <button className="primary-action" type="submit">Save business settings</button>
        <section className="editor-panel configuration-transfer"><div><h2>Brand configuration</h2><p>Export or restore versioned identity, theme, contact, SEO and storefront content. Secrets and transactional data are excluded.</p></div><button onClick={() => { void downloadBrandConfiguration().then((result) => download(result.blob, result.filename)).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Configuration export failed.")); }} type="button">Export JSON</button><label>Import JSON<input accept="application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file === undefined) return; void file.text().then((text) => brandConfigurationDocumentSchema.parse(JSON.parse(text) as unknown)).then(importBrandConfiguration).then((value) => { setSettings(value); setPreview(value); setNotice("Brand configuration imported."); }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Configuration import failed.")); }} type="file" /></label></section>
      </form>
    </main>
  );
}
