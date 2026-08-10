"use client";

import {
  privateBrandSettingsInputSchema,
  type PrivateBrandSettings,
} from "@jewellery/config";
import { type FormEvent, useEffect, useState } from "react";

import {
  getAdminSettings,
  saveAdminSettings,
} from "../../lib/admin-api-client";

export function BusinessSettingsPage() {
  const [settings, setSettings] = useState<PrivateBrandSettings>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    getAdminSettings().then(setSettings).catch((caught: unknown) => {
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
        instagramUrl: optionalText("instagramUrl"),
        phone: values.get("phone"),
        whatsappPhone: optionalText("whatsappPhone"),
      },
      features: {
        analyticsEnabled: values.get("analyticsEnabled") === "on",
        discountCodesEnabled: values.get("discountCodesEnabled") === "on",
        orderTrackingEnabled: values.get("orderTrackingEnabled") === "on",
        searchEnabled: values.get("searchEnabled") === "on",
      },
      legalName: values.get("legalName"),
      name: values.get("name"),
      reportRecipients: String(values.get("reportRecipients") ?? "")
        .split("\n")
        .map((recipient) => recipient.trim())
        .filter(Boolean),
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
      setSettings(await saveAdminSettings(parsed.data));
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
      <form className="business-content-form" onSubmit={submit}>
        <section className="editor-panel">
          <h2>Business identity</h2>
          <div className="form-grid">
            <label>Display name<input defaultValue={settings.name} name="name" required /></label>
            <label>Legal name<input defaultValue={settings.legalName} name="legalName" required /></label>
            <label className="full-field">Tagline<input defaultValue={settings.tagline} name="tagline" required /></label>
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
          </div>
        </section>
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
            <label>Primary colour<input defaultValue={settings.theme.primaryColour} name="primaryColour" type="color" /></label>
            <label>Secondary colour<input defaultValue={settings.theme.secondaryColour} name="secondaryColour" type="color" /></label>
            <label>Accent colour<input defaultValue={settings.theme.accentColour} name="accentColour" type="color" /></label>
            <label>Background colour<input defaultValue={settings.theme.backgroundColour} name="backgroundColour" type="color" /></label>
            <label>Text colour<input defaultValue={settings.theme.textColour} name="textColour" type="color" /></label>
            <label>Heading font family<input defaultValue={settings.theme.headingFontFamily} name="headingFontFamily" /></label>
            <label>Body font family<input defaultValue={settings.theme.bodyFontFamily} name="bodyFontFamily" /></label>
          </div>
        </section>
        <button className="primary-action" type="submit">Save business settings</button>
      </form>
    </main>
  );
}
