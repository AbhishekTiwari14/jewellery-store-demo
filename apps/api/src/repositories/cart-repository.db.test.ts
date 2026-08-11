import { MongoMemoryServer } from "mongodb-memory-server-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  connectToDatabase,
  disconnectFromDatabase,
} from "../db/connection.js";
import {
  CartModel,
  InventoryItemModel,
  InventoryMovementModel,
  ProductModel,
} from "../models/index.js";
import { seedDemoData } from "../seeds/demo-seed-service.js";
import { DEMO_TEST_OWNER_PASSWORD } from "../test-support/demo-credentials.js";
import { CartService } from "../services/cart-service.js";

let mongoServer: MongoMemoryServer | undefined;
let cartService: CartService;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectToDatabase(mongoServer.getUri("jewellery-step7-cart-tests"));
  await seedDemoData({ demoMode: true, ownerPassword: DEMO_TEST_OWNER_PASSWORD, reset: true });
  cartService = new CartService();
}, 600_000);

afterAll(async () => {
  await disconnectFromDatabase();

  if (mongoServer !== undefined) {
    await mongoServer.stop();
  }
});

describe("Mongo cart repository", () => {
  it("persists cart changes without reserving or moving inventory", async () => {
    const product = await ProductModel.findOne({ slug: "luna-drop-earrings" })
      .select({ variants: 1 })
      .lean()
      .exec();
    const variant = product?.variants[0];

    expect(product).not.toBeNull();
    expect(variant).toBeDefined();

    if (product === null || variant === undefined) {
      throw new Error("The cart test requires the seeded Luna Drop variant.");
    }

    const inventoryBefore = await InventoryItemModel.findById(
      variant.inventoryItemId,
    )
      .select({ onHand: 1, reserved: 1 })
      .lean()
      .exec();
    const movementCountBefore = await InventoryMovementModel.countDocuments({
      inventoryItemId: variant.inventoryItemId,
    });
    const session = await cartService.getCart(undefined);
    const afterAdd = await cartService.addItem(session.cartId, {
      quantity: 1,
      variantId: variant._id.toString(),
    });
    const afterUpdate = await cartService.updateItem(
      session.cartId,
      variant._id.toString(),
      { quantity: 2 },
    );
    const persistedCart = await CartModel.findOne({ cartId: session.cartId })
      .lean()
      .exec();
    const afterRemove = await cartService.removeItem(
      session.cartId,
      variant._id.toString(),
    );
    const inventoryAfter = await InventoryItemModel.findById(
      variant.inventoryItemId,
    )
      .select({ onHand: 1, reserved: 1 })
      .lean()
      .exec();
    const movementCountAfter = await InventoryMovementModel.countDocuments({
      inventoryItemId: variant.inventoryItemId,
    });

    expect(afterAdd.cart.items[0]).toMatchObject({
      name: "Luna Drop Earrings",
      quantity: 1,
      status: "available",
    });
    expect(afterUpdate.cart.items[0]?.quantity).toBe(2);
    expect(persistedCart?.items[0]?.quantity).toBe(2);
    expect(afterRemove.cart.items).toEqual([]);
    expect(inventoryAfter).toMatchObject({
      onHand: inventoryBefore?.onHand,
      reserved: inventoryBefore?.reserved,
    });
    expect(movementCountAfter).toBe(movementCountBefore);
  });
});
