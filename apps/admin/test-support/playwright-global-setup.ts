import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { hash } from "bcryptjs";

import { startE2eApi } from "../../api/src/test-support/e2e-api.js";

const adminUrl = "http://127.0.0.1:3011";

function startAdmin(): ChildProcess {
  const workspaceDirectory = fileURLToPath(new URL("../../../", import.meta.url));
  const adminDirectory = path.join(workspaceDirectory, "apps", "admin");
  const nextCli = path.join(adminDirectory, "node_modules", "next", "dist", "bin", "next");
  return spawn(process.execPath, [nextCli, "dev", "--port", "3011", "--hostname", "127.0.0.1"], {
    cwd: adminDirectory,
    env: {
      ...process.env,
      NEXT_DIST_DIR: ".next-e2e",
      NEXT_PUBLIC_API_URL: "http://127.0.0.1:4010",
    },
    stdio: "inherit",
  });
}

async function waitForAdmin(child: ChildProcess): Promise<void> {
  const deadline = Date.now() + 120_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`The E2E admin app exited with code ${child.exitCode}.`);
    try {
      const response = await fetch(`${adminUrl}/login`, { signal: AbortSignal.timeout(10_000) });
      if (response.ok) return;
      lastError = new Error(`The E2E admin app returned HTTP ${response.status}.`);
    } catch (error: unknown) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("The E2E admin app did not become ready in time.", { cause: lastError });
}

async function stopAdmin(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  child.kill();
  const forceTimer = setTimeout(() => child.kill("SIGKILL"), 10_000);
  forceTimer.unref();
  await once(child, "exit");
  clearTimeout(forceTimer);
}

async function seedAdminTestData(): Promise<void> {
  const [{ AdminUserModel, BrandModel, InventoryItemModel, OrderModel, ProductModel }] = await Promise.all([
    import("../../api/src/models/index.js"),
  ]);
  const brand = await BrandModel.findOne({ deletedAt: null }).select("_id").lean().exec();
  if (brand === null) throw new Error("The seeded E2E brand was not found.");
  await AdminUserModel.create({
    brandId: brand._id,
    email: "marketing@lunarae.example",
    name: "Demo Marketing",
    passwordHash: await hash("MarketingDemo!2026", 4),
    role: "marketing",
  });
  const product = await ProductModel.findOne({
    brandId: brand._id,
    deletedAt: null,
    status: "published",
  }).exec();
  const variant = product?.variants[0];
  if (product === null || variant === undefined) {
    throw new Error("A seeded E2E product variant was not found.");
  }
  await InventoryItemModel.updateOne(
    { _id: variant.inventoryItemId },
    { $set: { lowStockThreshold: 1, onHand: 1, reserved: 0 } },
    { runValidators: true },
  ).exec();
  await InventoryItemModel.create({
    brandId: brand._id,
    lowStockThreshold: 1,
    onHand: 2,
    reserved: 0,
    sku: "E2E-INVENTORY-001",
  });
  await OrderModel.create({
    brandId: brand._id,
    customerSnapshot: {
      email: "overview.customer@example.test",
      name: "Overview Customer",
      phone: "+919876543210",
    },
    discountPaise: 0,
    fulfilmentStatus: "unfulfilled",
    items: [
      {
        imageUrl: product.media[0]?.url ?? null,
        inventoryItemId: variant.inventoryItemId,
        lineTotalPaise: variant.pricePaise,
        productId: product._id,
        productName: product.name,
        quantity: 1,
        sku: variant.sku,
        unitPricePaise: variant.pricePaise,
        variant: {
          colour: variant.colour,
          finish: variant.finish,
          material: variant.material,
          ...(variant.size === null || variant.size === undefined
            ? {}
            : { size: variant.size }),
          title: variant.title,
        },
        variantId: variant._id,
      },
    ],
    orderNumber: "ORD-E2E-OVERVIEW",
    paymentStatus: "paid",
    shippingAddressSnapshot: {
      city: "Mumbai",
      countryCode: "IN",
      line1: "1 Demonstration Avenue",
      postalCode: "400001",
      recipientName: "Overview Customer",
      state: "Maharashtra",
    },
    shippingPaise: 0,
    status: "confirmed",
    subtotalPaise: variant.pricePaise,
    taxPaise: 0,
    totalPaise: variant.pricePaise,
  });
}

export default async function globalSetup() {
  const api = await startE2eApi({ corsAllowedOrigin: adminUrl });
  await seedAdminTestData();
  const admin = startAdmin();
  try {
    await waitForAdmin(admin);
  } catch (error: unknown) {
    await stopAdmin(admin);
    await api.stop();
    throw error;
  }
  return async () => {
    await stopAdmin(admin);
    await api.stop();
  };
}
