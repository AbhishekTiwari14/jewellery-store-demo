import { reportSnapshotSchema } from "@jewellery/contracts";
import { isValidElement } from "react";
import { describe, expect, it } from "vitest";

import { BrandModel } from "../models/index.js";
import type { BrandConfigRepositoryPort } from "../repositories/brand-config-repository.js";
import type { ReportBrandConfig } from "../repositories/report-brand-repository.js";
import { BrandConfigService } from "./brand-config-service.js";
import { ReportPdfDocument } from "./report-pdf-document.js";
import type { ReportPdfData } from "./report-pdf-structure.js";
import { reportEmailMessage } from "./report-email-template.js";

describe("white-label brand propagation", () => {
  it("uses a changed brand in the storefront DTO, report email and PDF metadata", async () => {
    const brand = new BrandModel({
      brandKey: "aster-house",
      contact: { email: "care@aster.example", phone: "+919000000001" },
      content: {},
      currency: "INR",
      features: { analyticsEnabled: true, discountCodesEnabled: true, orderTrackingEnabled: true, searchEnabled: true },
      legalName: "Aster House Jewellery Private Limited",
      locale: "en-IN",
      name: "Aster House",
      reportRecipients: ["owner@aster.example"],
      seo: { description: "Sculptural jewellery by Aster House.", title: "Aster House Jewellery" },
      tagline: "Sculpted around light.",
      theme: { accentColour: "#A66B3F", backgroundColour: "#FFF9F2", bodyFontFamily: "Manrope", headingFontFamily: "Playfair Display", primaryColour: "#2B1712", secondaryColour: "#E7D1C1", textColour: "#2B1712" },
      timezone: "Asia/Kolkata",
    });
    const storefrontRepository: BrandConfigRepositoryPort = { findActiveBrand: async () => brand };

    const storefront = await new BrandConfigService(storefrontRepository).getPublicBrandConfig();
    expect(storefront).toMatchObject({ name: "Aster House", seo: { title: "Aster House Jewellery" }, tagline: "Sculpted around light." });

    const reportBrand: ReportBrandConfig = {
      contactEmail: brand.contact.email,
      legalName: brand.legalName ?? brand.name,
      name: brand.name,
      reportRecipients: brand.reportRecipients,
      tagline: brand.tagline ?? "",
      theme: { accentColour: brand.theme.accentColour, backgroundColour: brand.theme.backgroundColour, primaryColour: brand.theme.primaryColour, textColour: brand.theme.textColour },
    };
    const data: ReportPdfData = {
      brand: reportBrand,
      generatedAt: "2026-08-11T12:00:00.000Z",
      period: { from: "2026-08-10", to: "2026-08-10" },
      snapshot: reportSnapshotSchema.parse({ comparisons: [], executiveSummary: "A deterministic white-label report.", funnel: [], insights: [], inventoryRisks: [], kpis: [], previousPeriod: { from: "2026-08-09", to: "2026-08-09" }, products: [], sources: [], timezone: "Asia/Kolkata" }),
      type: "daily",
      version: 1,
    };

    const email = reportEmailMessage(data);
    expect(email.subject).toContain("Aster House");
    expect(email.html).toContain("Aster House Jewellery Private Limited");
    expect(email.html).toContain("#A66B3F");

    const pdf = ReportPdfDocument({ data });
    expect(isValidElement<{ author?: string; title?: string }>(pdf)).toBe(true);
    if (!isValidElement<{ author?: string; title?: string }>(pdf)) throw new Error("Report PDF root is not a React element.");
    expect(pdf.props.author).toBe("Aster House Jewellery Private Limited");
    expect(pdf.props.title).toBe("Aster House daily report");
  });
});
