import { Types } from "mongoose";

import { BrandModel } from "../models/index.js";
import type { OrderEmailBrand } from "../services/email-templates.js";

export interface OrderBrandRepositoryPort {
  findActiveBrandId(): Promise<string | null>;
  findEmailBrand(brandId: string): Promise<OrderEmailBrand | null>;
}

export class OrderBrandRepository implements OrderBrandRepositoryPort {
  public async findActiveBrandId(): Promise<string | null> {
    const brand = await BrandModel.findOne({ deletedAt: null })
      .sort({ _id: 1 })
      .select("_id")
      .lean<{ _id: Types.ObjectId }>()
      .exec();

    return brand?._id.toString() ?? null;
  }

  public async findEmailBrand(brandId: string): Promise<OrderEmailBrand | null> {
    const brand = await BrandModel.findOne({
      _id: new Types.ObjectId(brandId),
      deletedAt: null,
    })
      .lean<{
        contact: { email: string };
        name: string;
        theme: { accentColour: string; primaryColour: string };
      }>()
      .exec();

    if (brand === null) return null;

    return {
      accentColour: brand.theme.accentColour,
      contactEmail: brand.contact.email,
      name: brand.name,
      primaryColour: brand.theme.primaryColour,
    };
  }
}
