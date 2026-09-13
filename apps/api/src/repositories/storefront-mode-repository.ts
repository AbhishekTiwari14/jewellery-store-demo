import { storefrontStoreModeSchema, type StorefrontMerchandising } from "@jewellery/config";
import { Types } from "mongoose";

import { StorefrontConfigModel } from "../models/index.js";

export type StorefrontMode = StorefrontMerchandising["storeMode"];

export interface StorefrontModeRepositoryPort {
  findMode(brandId: string): Promise<StorefrontMode | null>;
}

export class StorefrontModeRepository implements StorefrontModeRepositoryPort {
  public async findMode(brandId: string): Promise<StorefrontMode | null> {
    const record = await StorefrontConfigModel.findOne({ brandId: new Types.ObjectId(brandId) })
      .select("storeMode")
      .lean()
      .exec();
    if (record === null) return null;
    return storefrontStoreModeSchema.parse(record.storeMode);
  }
}
