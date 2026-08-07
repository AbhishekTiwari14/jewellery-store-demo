import type { HydratedDocument } from "mongoose";

import { BrandModel, type Brand } from "../models/index.js";

export type PublicBrandDocument = HydratedDocument<Brand>;

export interface BrandConfigRepositoryPort {
  findActiveBrand(): Promise<PublicBrandDocument | null>;
}

export class BrandConfigRepository implements BrandConfigRepositoryPort {
  public async findActiveBrand(): Promise<PublicBrandDocument | null> {
    return BrandModel.findOne({ deletedAt: null }).sort({ _id: 1 }).exec();
  }
}
