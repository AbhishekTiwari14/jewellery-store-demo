import { Types } from "mongoose";

import { ProductModel } from "../models/index.js";
import type { ProductSearchInput, SearchProvider } from "./search-provider.js";

type MongoTextMatch = Readonly<{
  _id: Types.ObjectId;
}>;

export class MongoTextSearchProvider implements SearchProvider {
  private readonly now: () => Date;

  public constructor(now: () => Date = () => new Date()) {
    this.now = now;
  }

  public async searchProductIds(
    input: ProductSearchInput,
  ): Promise<readonly string[]> {
    const matches = await ProductModel.aggregate<MongoTextMatch>([
      {
        $match: {
          $text: { $search: input.query },
          brandId: new Types.ObjectId(input.brandId),
          deletedAt: null,
          publishedAt: { $lte: this.now(), $ne: null },
          status: "published",
        },
      },
      { $set: { searchScore: { $meta: "textScore" } } },
      { $sort: { searchScore: -1, _id: 1 } },
      { $project: { _id: 1 } },
    ]).exec();

    return matches.map((match) => match._id.toString());
  }
}
