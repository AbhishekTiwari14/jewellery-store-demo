import { Types } from "mongoose";

import { BrandModel } from "../models/index.js";

export type ReportBrandConfig = Readonly<{
  contactEmail: string;
  legalName: string;
  name: string;
  reportRecipients: readonly string[];
  tagline: string;
  theme: Readonly<{
    accentColour: string;
    backgroundColour: string;
    primaryColour: string;
    textColour: string;
  }>;
}>;

export interface ReportBrandRepositoryPort {
  find(brandId: string): Promise<ReportBrandConfig | null>;
}

export class ReportBrandRepository implements ReportBrandRepositoryPort {
  public async find(brandId: string): Promise<ReportBrandConfig | null> {
    const brand = await BrandModel.findOne({ _id: new Types.ObjectId(brandId), deletedAt: null })
      .select({ contact: 1, legalName: 1, name: 1, reportRecipients: 1, tagline: 1, theme: 1 })
      .lean()
      .exec();
    if (brand === null) return null;
    return {
      contactEmail: brand.contact.email,
      legalName: brand.legalName ?? brand.name,
      name: brand.name,
      reportRecipients: brand.reportRecipients,
      tagline: brand.tagline ?? "A considered view of your jewellery business.",
      theme: {
        accentColour: brand.theme.accentColour,
        backgroundColour: brand.theme.backgroundColour,
        primaryColour: brand.theme.primaryColour,
        textColour: brand.theme.textColour,
      },
    };
  }
}
