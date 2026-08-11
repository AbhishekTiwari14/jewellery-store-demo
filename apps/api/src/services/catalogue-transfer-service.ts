import { createHash } from "node:crypto";
import { ERROR_CODES, adminProductInputSchema, productCsvDryRunResultSchema, productCsvImportResultSchema, type AdminProductInput, type ProductCsvDryRunResult, type ProductCsvImportResult } from "@jewellery/contracts";
import { AppError } from "../errors/app-error.js";
import { csvCell, parseCsv } from "../lib/csv.js";
import { CatalogueTransferRepository, type CatalogueTransferRepositoryPort } from "../repositories/catalogue-transfer-repository.js";
import type { AdminProductRecord } from "../repositories/admin-catalogue-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import { AdminCatalogueService, type AdminCatalogueServicePort } from "./admin-catalogue-service.js";

const headers = ["slug", "name", "category", "short_description", "description", "is_featured", "tags_json", "badges_json", "collection_slugs_json", "media_json", "seo_title", "seo_description", "sku", "variant_title", "material", "colour", "finish", "size", "price_paise", "compare_at_price_paise", "weight_grams", "is_active"] as const;
type Issue = Readonly<{ field?: string; message: string; row: number }>;
type PlanItem = Readonly<{ existing: AdminProductRecord | null; input: AdminProductInput }>;
function token(brandId: string, csv: string): string { return createHash("sha256").update(`${brandId}\0${csv}`).digest("hex"); }
function jsonArray(value: string, row: number, field: string, issues: Issue[]): readonly unknown[] { try { const parsed: unknown = JSON.parse(value || "[]"); if (!Array.isArray(parsed)) throw new Error("Expected an array."); return parsed; } catch (error: unknown) { issues.push({ field, message: error instanceof Error ? error.message : "Invalid JSON array.", row }); return []; } }
function bool(value: string): boolean | string { return value === "true" ? true : value === "false" ? false : value; }
function optional(value: string): string | undefined { return value.trim() === "" ? undefined : value.trim(); }

export interface CatalogueTransferServicePort { dryRun(principal: AdminAuthenticatedPrincipal, csv: string): Promise<ProductCsvDryRunResult>; export(principal: AdminAuthenticatedPrincipal): Promise<Readonly<{ content: string; filename: string }>>; import(principal: AdminAuthenticatedPrincipal, csv: string, dryRunToken: string): Promise<ProductCsvImportResult>; }
export class CatalogueTransferService implements CatalogueTransferServicePort {
  public constructor(private readonly repository: CatalogueTransferRepositoryPort = new CatalogueTransferRepository(), private readonly catalogue: AdminCatalogueServicePort = new AdminCatalogueService(), private readonly now: () => Date = () => new Date()) {}
  public async export(principal: AdminAuthenticatedPrincipal) {
    const [products, collections] = await Promise.all([this.repository.listProducts(principal.brandId), this.repository.listCollections(principal.brandId)]); const collectionById = new Map(collections.map((entry) => [entry._id.toString(), entry.slug]));
    const rows: Array<readonly (string | number | boolean)[]> = [headers];
    for (const product of products) for (const variant of product.variants) rows.push([
      product.slug, product.name, product.category, product.shortDescription, product.description, product.isFeatured, JSON.stringify(product.tags), JSON.stringify(product.badges), JSON.stringify(product.collectionIds.map((id) => collectionById.get(id.toString())).filter((value): value is string => value !== undefined)), JSON.stringify([...product.media].sort((left, right) => left.sortOrder - right.sortOrder).map(({ alt, url }) => ({ alt, url }))), product.seo.title ?? "", product.seo.description ?? "", variant.sku, variant.title, variant.material, variant.colour, variant.finish, variant.size ?? "", variant.pricePaise, variant.compareAtPricePaise ?? "", variant.weightGrams, variant.isActive,
    ]);
    return { content: rows.map((row) => row.map(csvCell).join(",")).join("\r\n"), filename: `products-${this.now().toISOString().slice(0, 10)}.csv` };
  }
  public async dryRun(principal: AdminAuthenticatedPrincipal, csv: string) { const plan = await this.plan(principal.brandId, csv); return productCsvDryRunResultSchema.parse({ canImport: plan.issues.length === 0, dryRunToken: token(principal.brandId, csv), issues: plan.issues, productCount: plan.items.length, variantCount: plan.items.reduce((sum, item) => sum + item.input.variants.length, 0) }); }
  public async import(principal: AdminAuthenticatedPrincipal, csv: string, dryRunToken: string) {
    if (token(principal.brandId, csv) !== dryRunToken) throw new AppError({ code: ERROR_CODES.BAD_REQUEST, message: "CSV import token does not match the reviewed file.", statusCode: 400 });
    const plan = await this.plan(principal.brandId, csv);
    if (plan.issues.length > 0) throw new AppError({ code: ERROR_CODES.CONFLICT, message: "Catalogue conflicts appeared after the CSV dry-run. Review the file again.", statusCode: 409 });
    let createdCount = 0; let updatedCount = 0; for (const item of plan.items) { if (item.existing === null) { await this.catalogue.createProduct(principal, item.input); createdCount += 1; } else { await this.catalogue.updateProduct(principal, item.existing._id.toString(), item.input); updatedCount += 1; } }
    return productCsvImportResultSchema.parse({ createdCount, updatedCount, variantCount: plan.items.reduce((sum, item) => sum + item.input.variants.length, 0) });
  }
  private async plan(brandId: string, csv: string): Promise<Readonly<{ issues: readonly Issue[]; items: readonly PlanItem[] }>> {
    const issues: Issue[] = []; let rows: ReturnType<typeof parseCsv>; try { rows = parseCsv(csv); } catch (error: unknown) { return { issues: [{ message: error instanceof Error ? error.message : "CSV could not be parsed.", row: 1 }], items: [] }; }
    const heading = rows[0]; if (heading === undefined || heading.values.join("\0") !== headers.join("\0")) return { issues: [{ message: `CSV header must be exactly: ${headers.join(",")}`, row: 1 }], items: [] };
    const collections = await this.repository.listCollections(brandId); const collectionBySlug = new Map(collections.map((entry) => [entry.slug, entry._id.toString()]));
    const grouped = new Map<string, typeof rows>(); for (const row of rows.slice(1)) { if (row.values.length !== headers.length) { issues.push({ message: `Expected ${headers.length} columns but received ${row.values.length}.`, row: row.line }); continue; } const slug = row.values[0]?.trim() ?? ""; grouped.set(slug, [...(grouped.get(slug) ?? []), row]); }
    const items: PlanItem[] = [];
    for (const [slug, productRows] of grouped) {
      const first = productRows[0]; if (first === undefined) continue; const value = (name: typeof headers[number], row = first) => row.values[headers.indexOf(name)] ?? "";
      const collectionSlugs = jsonArray(value("collection_slugs_json"), first.line, "collection_slugs_json", issues).filter((entry): entry is string => typeof entry === "string"); const collectionIds = collectionSlugs.flatMap((entry) => { const id = collectionBySlug.get(entry); if (id === undefined) { issues.push({ field: "collection_slugs_json", message: `Collection slug ${entry} was not found.`, row: first.line }); return []; } return [id]; });
      const existing = await this.repository.findProductBySlug(brandId, slug); const existingBySku = new Map(existing?.variants.map((variant) => [variant.sku, variant]) ?? []);
      const media = jsonArray(value("media_json"), first.line, "media_json", issues); const variants = productRows.map((row) => { const sku = value("sku", row).trim().toUpperCase(); const previous = existingBySku.get(sku); return { colour: value("colour", row), compareAtPricePaise: optional(value("compare_at_price_paise", row)) === undefined ? undefined : Number(value("compare_at_price_paise", row)), finish: value("finish", row), isActive: bool(value("is_active", row)), material: value("material", row), pricePaise: Number(value("price_paise", row)), size: optional(value("size", row)), sku, title: value("variant_title", row), weightGrams: Number(value("weight_grams", row)), ...(previous === undefined ? {} : { variantId: previous._id.toString() }) }; });
      if (existing?.status === "archived") issues.push({ field: "slug", message: "Archived products must be restored before CSV update.", row: first.line });
      if (existing !== null && existing !== undefined) for (const variant of existing.variants) if (!variants.some((entry) => entry.sku === variant.sku)) issues.push({ field: "sku", message: `Existing SKU ${variant.sku} is missing; CSV cannot remove variants.`, row: first.line });
      for (const row of productRows.slice(1)) for (const field of headers.slice(0, 12)) if (value(field, row) !== value(field, first)) issues.push({ field, message: `Product field ${field} must be identical on every row for slug ${slug}.`, row: row.line });
      const candidate = adminProductInputSchema.safeParse({ badges: jsonArray(value("badges_json"), first.line, "badges_json", issues), category: value("category"), collectionIds, description: value("description"), isFeatured: bool(value("is_featured")), media, name: value("name"), seo: { ...(optional(value("seo_description")) === undefined ? {} : { description: value("seo_description") }), ...(optional(value("seo_title")) === undefined ? {} : { title: value("seo_title") }) }, shortDescription: value("short_description"), slug, tags: jsonArray(value("tags_json"), first.line, "tags_json", issues), variants });
      if (!candidate.success) { for (const entry of candidate.error.issues) issues.push({ field: entry.path.join("."), message: entry.message, row: first.line }); continue; }
      for (const variant of candidate.data.variants) { const owner = await this.repository.findSkuOwner(brandId, variant.sku); if (owner !== null && owner !== existing?._id.toString()) issues.push({ field: "sku", message: `SKU ${variant.sku} belongs to another product.`, row: first.line }); }
      items.push({ existing: existing ?? null, input: candidate.data });
    }
    return { issues, items };
  }
}
