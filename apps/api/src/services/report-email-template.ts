import type { ReportPdfData } from "./report-pdf-structure.js";

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function label(value: string): string { return value.charAt(0).toUpperCase() + value.slice(1); }

export function reportEmailMessage(data: ReportPdfData): Readonly<{ html: string; subject: string; text: string }> {
  const subject = `${data.brand.name}: ${label(data.type)} report · ${data.period.from} to ${data.period.to}`;
  const text = `${data.brand.name}\n\nYour ${data.type} business report for ${data.period.from} to ${data.period.to} is attached.\n\n${data.snapshot.executiveSummary}\n\nSnapshot version ${data.version}.`;
  const html = `<div style="background:#f7f3ee;padding:32px;font-family:Arial,sans-serif;color:#2f2421"><div style="max-width:620px;margin:auto;background:#fff;padding:36px;border-top:4px solid ${escapeHtml(data.brand.theme.accentColour)}"><p style="letter-spacing:2px;text-transform:uppercase;font-size:12px">${escapeHtml(data.brand.name)}</p><h1 style="font-family:Georgia,serif;font-size:30px">${escapeHtml(label(data.type))} business report</h1><p>${escapeHtml(data.period.from)} to ${escapeHtml(data.period.to)} · version ${data.version}</p><p style="font-family:Georgia,serif;font-size:18px;line-height:1.5">${escapeHtml(data.snapshot.executiveSummary)}</p><p>The complete branded report is attached as a PDF.</p><hr style="border:0;border-top:1px solid #ddd5cc;margin:28px 0"><small>${escapeHtml(data.brand.legalName)} · ${escapeHtml(data.brand.contactEmail)}</small></div></div>`;
  return { html, subject, text };
}
