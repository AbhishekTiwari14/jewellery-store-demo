import { z } from "zod";

const csvTextSchema = z.string().min(1).max(900 * 1_024);
export const productCsvDryRunBodySchema = z.object({ csv: csvTextSchema }).strict();
export type ProductCsvDryRunBody = z.infer<typeof productCsvDryRunBodySchema>;
export const productCsvImportBodySchema = z.object({ csv: csvTextSchema, dryRunToken: z.string().regex(/^[a-f\d]{64}$/) }).strict();
export type ProductCsvImportBody = z.infer<typeof productCsvImportBodySchema>;
export const productCsvIssueSchema = z.object({ field: z.string().optional(), message: z.string().min(1), row: z.number().int().positive() }).strict();
export const productCsvDryRunResultSchema = z.object({
  canImport: z.boolean(),
  dryRunToken: z.string().regex(/^[a-f\d]{64}$/),
  issues: z.array(productCsvIssueSchema),
  productCount: z.number().int().nonnegative(),
  variantCount: z.number().int().nonnegative(),
}).strict();
export type ProductCsvDryRunResult = z.infer<typeof productCsvDryRunResultSchema>;
export const productCsvImportResultSchema = z.object({ createdCount: z.number().int().nonnegative(), updatedCount: z.number().int().nonnegative(), variantCount: z.number().int().nonnegative() }).strict();
export type ProductCsvImportResult = z.infer<typeof productCsvImportResultSchema>;
