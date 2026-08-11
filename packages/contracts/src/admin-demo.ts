import { z } from "zod";

export const DEMO_SCENARIOS = [
  "healthy_store",
  "checkout_problem",
  "inventory_risk",
  "growth_opportunity",
] as const;
export const demoScenarioSchema = z.enum(DEMO_SCENARIOS);
export type DemoScenario = z.infer<typeof demoScenarioSchema>;

const simulationDateSchema = z.iso.date();

export const demoSimulationBodySchema = z
  .object({
    from: simulationDateSchema,
    scenario: demoScenarioSchema,
    seed: z.string().trim().min(1).max(80),
    to: simulationDateSchema,
  })
  .strict()
  .superRefine((value, context) => {
    const from = new Date(`${value.from}T00:00:00.000Z`);
    const to = new Date(`${value.to}T00:00:00.000Z`);
    const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
    if (days < 1) context.addIssue({ code: "custom", message: "The end date must not precede the start date.", path: ["to"] });
    if (days > 90) context.addIssue({ code: "custom", message: "A demo simulation may cover at most 90 days.", path: ["to"] });
  });
export type DemoSimulationBody = z.infer<typeof demoSimulationBodySchema>;

export const demoSimulationCountsSchema = z.object({
  carts: z.number().int().nonnegative(),
  checkouts: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  purchases: z.number().int().nonnegative(),
  refunds: z.number().int().nonnegative(),
  repeatCustomers: z.number().int().nonnegative(),
  views: z.number().int().nonnegative(),
  visitors: z.number().int().nonnegative(),
}).strict();
export type DemoSimulationCounts = z.infer<typeof demoSimulationCountsSchema>;

export const demoSimulationResultSchema = z.object({
  counts: demoSimulationCountsSchema,
  from: simulationDateSchema,
  inventoryRiskItems: z.number().int().nonnegative(),
  reportIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)),
  runId: z.string().regex(/^[a-f\d]{24}$/i),
  scenario: demoScenarioSchema,
  seed: z.string(),
  semanticChecksum: z.string().regex(/^[a-f\d]{64}$/),
  to: simulationDateSchema,
}).strict();
export type DemoSimulationResult = z.infer<typeof demoSimulationResultSchema>;

export const DEMO_RESET_CONFIRMATION = "RESET DEMO DATA" as const;
export const demoResetBodySchema = z.object({ confirmation: z.literal(DEMO_RESET_CONFIRMATION) }).strict();
export type DemoResetBody = z.infer<typeof demoResetBodySchema>;

export const demoResetResultSchema = z.object({
  analyticsEventsDeleted: z.number().int().nonnegative(),
  cartsDeleted: z.number().int().nonnegative(),
  customersDeleted: z.number().int().nonnegative(),
  inventoryAdjustmentsReversed: z.number().int().nonnegative(),
  ordersDeleted: z.number().int().nonnegative(),
  runsReset: z.number().int().nonnegative(),
}).strict();
export type DemoResetResult = z.infer<typeof demoResetResultSchema>;

export const demoControlStatusSchema = z.object({
  demoMode: z.boolean(),
  latestRun: demoSimulationResultSchema.nullable(),
}).strict();
export type DemoControlStatus = z.infer<typeof demoControlStatusSchema>;
