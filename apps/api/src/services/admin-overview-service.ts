import {
  adminOverviewSchema,
  type AdminOverview,
} from "@jewellery/contracts";

import {
  AdminOverviewRepository,
  type AdminOverviewRepositoryPort,
} from "../repositories/admin-overview-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { principalHasPermission } from "./admin-auth-service.js";

export interface AdminOverviewServicePort {
  getOverview(principal: AdminAuthenticatedPrincipal): Promise<AdminOverview>;
}

type AdminOverviewServiceDependencies = Readonly<{
  now?: () => Date;
  repository?: AdminOverviewRepositoryPort;
}>;

export class AdminOverviewService implements AdminOverviewServicePort {
  private readonly now: () => Date;
  private readonly repository: AdminOverviewRepositoryPort;

  public constructor(dependencies: AdminOverviewServiceDependencies = {}) {
    this.now = dependencies.now ?? (() => new Date());
    this.repository =
      dependencies.repository ?? new AdminOverviewRepository();
  }

  public async getOverview(
    principal: AdminAuthenticatedPrincipal,
  ): Promise<AdminOverview> {
    const canViewOrders = principalHasPermission(principal, "orders.view");
    const canViewInventory = principalHasPermission(
      principal,
      "inventory.view",
    );
    const canViewAnalytics = principalHasPermission(principal, "analytics.view");
    const analyticsFrom = new Date(this.now());
    analyticsFrom.setUTCDate(analyticsFrom.getUTCDate() - 29);
    analyticsFrom.setUTCHours(0, 0, 0, 0);
    const [orders, inventory, analytics] = await Promise.all([
      canViewOrders
        ? this.repository.loadOrderOverview(principal.brandId)
        : Promise.resolve({ access: "forbidden" } as const),
      canViewInventory
        ? this.repository.loadInventoryOverview(principal.brandId)
        : Promise.resolve({ access: "forbidden" } as const),
      canViewAnalytics
        ? this.repository.loadAnalyticsOverview(principal.brandId, analyticsFrom)
        : Promise.resolve({ access: "forbidden" } as const),
    ]);

    return adminOverviewSchema.parse({
      analytics,
      generatedAt: this.now().toISOString(),
      inventory,
      orders,
    });
  }
}
