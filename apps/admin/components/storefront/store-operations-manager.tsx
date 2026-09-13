"use client";

import { storefrontMerchandisingSchema, type AdminStorefrontConfig, type StorefrontMerchandising } from "@jewellery/config";
import { useEffect, useState } from "react";

import { getAdminStorefrontConfig, saveAdminStorefrontConfig } from "../../lib/admin-api-client";
import { useAdminSession } from "../protected-admin-shell";

type Section = "contact" | "notice" | "mode";
type Contact = StorefrontMerchandising["floatingContact"];
type Notice = StorefrontMerchandising["storeNotice"];
type Mode = StorefrontMerchandising["storeMode"];

const headings: Record<Section, string> = {
  contact: "Floating Contact",
  notice: "Store Notice",
  mode: "Store Mode",
};

export function StoreOperationsManager({ section }: Readonly<{ section: Section }>) {
  const session = useAdminSession();
  const [record, setRecord] = useState<AdminStorefrontConfig>();
  const [contact, setContact] = useState<Contact>();
  const [notice, setNotice] = useState<Notice>();
  const [mode, setMode] = useState<Mode>();
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [saving, setSaving] = useState(false);
  const canManageMode = session.permissions.includes("brand.manage");

  useEffect(() => {
    let active = true;
    void getAdminStorefrontConfig().then((loaded) => {
      if (!active) return;
      setRecord(loaded);
      setContact(loaded.configuration.floatingContact);
      setNotice(loaded.configuration.storeNotice);
      setMode(loaded.configuration.storeMode);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : "Store operations could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  const save = async () => {
    if (record === undefined || contact === undefined || notice === undefined || mode === undefined) return;
    setSaving(true);
    setError(undefined);
    setMessage(undefined);
    const candidate = storefrontMerchandisingSchema.safeParse({
      ...record.configuration,
      floatingContact: section === "contact" ? {
        ...contact,
        defaultMessage: contact.type === "whatsapp" && contact.defaultMessage?.trim()
          ? contact.defaultMessage.trim()
          : undefined,
      } : record.configuration.floatingContact,
      storeNotice: section === "notice" ? notice : record.configuration.storeNotice,
      storeMode: section === "mode" ? mode : record.configuration.storeMode,
    });
    if (!candidate.success) {
      const issue = candidate.error.issues[0];
      setError(issue === undefined ? "Review these settings." : `${issue.path.join(" → ")}: ${issue.message}`);
      setSaving(false);
      return;
    }
    try {
      const saved = await saveAdminStorefrontConfig(candidate.data);
      setRecord(saved);
      setContact(saved.configuration.floatingContact);
      setNotice(saved.configuration.storeNotice);
      setMode(saved.configuration.storeMode);
      setMessage(`${headings[section]} changes published.`);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Changes could not be published.");
    } finally {
      setSaving(false);
    }
  };

  if (record === undefined || contact === undefined || notice === undefined || mode === undefined) {
    return <main className="catalogue-page">{error === undefined ? <p aria-busy="true">Loading {headings[section]} settings...</p> : <section className="catalogue-error" role="alert"><h1>{headings[section]} unavailable</h1><p>{error}</p><button onClick={() => location.reload()} type="button">Try again</button></section>}</main>;
  }

  return <main className="catalogue-page storefront-promotion-page">
    <header className="catalogue-title"><div><p className="eyebrow">Storefront operations</p><h1>{headings[section]}</h1><p>Changes take effect on the public storefront after its brief configuration cache refresh.</p></div><button className="primary-action" disabled={saving || (section === "mode" && !canManageMode)} onClick={() => void save()} type="button">{saving ? "Publishing..." : "Publish changes"}</button></header>
    {error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}
    {message === undefined ? null : <p aria-live="polite" className="shell-notice business-notice">{message}</p>}
    <section className="editor-panel storefront-promotion-editor">
      {section === "contact" ? <><div><p className="eyebrow">Contact</p><h2>Floating contact control</h2><p>Use a verified store contact. WhatsApp numbers must include country code.</p></div><div className="form-grid"><label className="checkbox-label full-field"><input checked={contact.enabled} disabled={saving} onChange={(event) => setContact({ ...contact, enabled: event.target.checked })} type="checkbox" />Enable floating contact</label><label>Contact type<select disabled={saving} onChange={(event) => setContact({ ...contact, type: event.target.value as Contact["type"], defaultMessage: undefined })} value={contact.type}><option value="whatsapp">WhatsApp</option><option value="phone">Phone</option><option value="email">Email</option></select></label><label>Contact address or number<input disabled={saving} maxLength={254} onChange={(event) => setContact({ ...contact, contact: event.target.value })} placeholder="+919876543210" value={contact.contact} /></label>{contact.type === "whatsapp" ? <label className="full-field">Default message<textarea disabled={saving} maxLength={500} onChange={(event) => setContact({ ...contact, defaultMessage: event.target.value })} placeholder="Hi, I'm interested in {{productName}}&#10;{{productUrl}}" rows={3} value={contact.defaultMessage ?? ""} /><small>Optional product variables: {"{{productName}}"} and {"{{productUrl}}"}.</small></label> : null}</div></> : null}
      {section === "notice" ? <><div><p className="eyebrow">Message</p><h2>Store notice</h2><p>Shown once beneath the storefront header.</p></div><div className="form-grid"><label className="checkbox-label full-field"><input checked={notice.enabled} disabled={saving} onChange={(event) => setNotice({ ...notice, enabled: event.target.checked })} type="checkbox" />Enable store notice</label><label className="full-field">Notice text<textarea disabled={saving} maxLength={240} onChange={(event) => setNotice({ ...notice, message: event.target.value })} rows={3} value={notice.message} /></label></div></> : null}
      {section === "mode" ? <><div><p className="eyebrow">Ordering</p><h2>Store mode</h2><p>New cart additions and checkouts are blocked by the API outside Normal mode. Existing payment settlements remain available.</p></div><div className="form-grid">{!canManageMode ? <p className="catalogue-form-error" role="status">Only an Owner may change store mode.</p> : null}<label>Mode<select disabled={saving || !canManageMode} onChange={(event) => setMode(event.target.value as Mode)} value={mode}><option value="normal">Normal — online ordering open</option><option value="catalogue">Catalogue / enquiry — browse and contact</option><option value="orders_paused">Orders paused / vacation — browse only</option></select></label><p className="full-field">Use the Store Notice page to add a dated explanation for customers.</p></div></> : null}
    </section>
  </main>;
}
