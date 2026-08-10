import { createHash } from "node:crypto";

import { ERROR_CODES, reportDeliveryListSchema, reportDeliveryResultSchema, type AdminReportDeliveryBody, type ReportDeliveryAttempt, type ReportDeliveryKind, type ReportDeliveryList, type ReportDeliveryResult } from "@jewellery/contracts";

import { AppError } from "../errors/app-error.js";
import { AdminReportRepository, type AdminReportRecord, type AdminReportRepositoryPort } from "../repositories/admin-report-repository.js";
import { ReportBrandRepository, type ReportBrandRepositoryPort } from "../repositories/report-brand-repository.js";
import { ReportDeliveryRepository, type ReportDeliveryRecord, type ReportDeliveryRepositoryPort } from "../repositories/report-delivery-repository.js";
import type { AdminAuthenticatedPrincipal } from "./admin-auth-service.js";
import type { EmailProvider } from "./email-provider.js";
import { reportEmailMessage } from "./report-email-template.js";
import { ReportPdfRenderer, type ReportPdfRendererPort } from "./report-pdf-renderer.js";
import type { ReportPdfData } from "./report-pdf-structure.js";

type Download = Readonly<{ content: Buffer; filename: string }>;

export interface ReportDeliveryServicePort {
  deliver(principal: AdminAuthenticatedPrincipal, reportId: string, body: AdminReportDeliveryBody, kind: ReportDeliveryKind): Promise<ReportDeliveryResult>;
  download(principal: AdminAuthenticatedPrincipal, reportId: string): Promise<Download>;
  list(principal: AdminAuthenticatedPrincipal, reportId: string): Promise<ReportDeliveryList>;
}

function recipientHash(recipient: string): string {
  return createHash("sha256").update(recipient.trim().toLowerCase()).digest("hex").slice(0, 12);
}

function safeFilename(data: ReportPdfData): string {
  const brand = data.brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "brand";
  return `${brand}-${data.type}-report-${data.period.from}-${data.period.to}-v${data.version}.pdf`;
}

function deliveryView(record: ReportDeliveryRecord): ReportDeliveryAttempt {
  return {
    attemptedAt: record.attemptedAt.toISOString(), attemptNumber: record.attemptNumber,
    errorCode: record.errorCode ?? null, id: record._id.toString(), kind: record.kind,
    provider: record.provider, providerMessageId: record.providerMessageId ?? null,
    recipientHash: record.recipientHash, sentAt: record.sentAt?.toISOString() ?? null, status: record.status,
  };
}

function errorCode(error: unknown): string {
  return error instanceof Error && error.name.length > 0 ? error.name.slice(0, 100) : "UnknownEmailProviderError";
}

export class ReportDeliveryService implements ReportDeliveryServicePort {
  private readonly brands: ReportBrandRepositoryPort;
  private readonly deliveries: ReportDeliveryRepositoryPort;
  private readonly emailProvider: EmailProvider;
  private readonly now: () => Date;
  private readonly pdf: ReportPdfRendererPort;
  private readonly reports: AdminReportRepositoryPort;

  public constructor(options: Readonly<{
    brands?: ReportBrandRepositoryPort;
    deliveries?: ReportDeliveryRepositoryPort;
    emailProvider: EmailProvider;
    now?: () => Date;
    pdf?: ReportPdfRendererPort;
    reports?: AdminReportRepositoryPort;
  }>) {
    this.brands = options.brands ?? new ReportBrandRepository();
    this.deliveries = options.deliveries ?? new ReportDeliveryRepository();
    this.emailProvider = options.emailProvider;
    this.now = options.now ?? (() => new Date());
    this.pdf = options.pdf ?? new ReportPdfRenderer();
    this.reports = options.reports ?? new AdminReportRepository();
  }

  public async download(principal: AdminAuthenticatedPrincipal, reportId: string): Promise<Download> {
    const data = await this.data(principal.brandId, reportId);
    return { content: await this.pdf.render(data), filename: safeFilename(data) };
  }

  public async list(principal: AdminAuthenticatedPrincipal, reportId: string): Promise<ReportDeliveryList> {
    await this.report(principal.brandId, reportId);
    const records = await this.deliveries.list(principal.brandId, reportId);
    return reportDeliveryListSchema.parse({ items: records.map(deliveryView) });
  }

  public async deliver(principal: AdminAuthenticatedPrincipal, reportId: string, body: AdminReportDeliveryBody, kind: ReportDeliveryKind): Promise<ReportDeliveryResult> {
    const data = await this.data(principal.brandId, reportId);
    if (data.brand.reportRecipients.length === 0) {
      throw new AppError({ code: ERROR_CODES.CONFLICT, message: "No report recipients are configured for this brand.", statusCode: 409 });
    }
    const content = await this.pdf.render(data);
    const filename = safeFilename(data);
    const email = reportEmailMessage(data);
    const now = this.now();
    const results: ReportDeliveryRecord[] = [];
    let skippedCount = 0;
    await this.reports.setDeliveryStatus(principal.brandId, reportId, "pending", null);

    for (const recipient of data.brand.reportRecipients) {
      const hash = recipientHash(recipient);
      const claim = await this.deliveries.claim({ brandId: principal.brandId, idempotencyKey: body.idempotencyKey, kind, now, provider: this.emailProvider.name, recipientHash: hash, reportId, reportVersion: data.version });
      if (!claim.claimed) { skippedCount += 1; results.push(claim.record); continue; }
      try {
        const sent = await this.emailProvider.send({
          attachments: [{ contentBase64: content.toString("base64"), contentType: "application/pdf", filename }],
          html: email.html, idempotencyKey: `${body.idempotencyKey}:${hash}`, subject: email.subject, text: email.text, to: recipient,
        });
        results.push(await this.deliveries.markSent(principal.brandId, claim.record._id.toString(), sent.messageId, this.now()));
      } catch (error: unknown) {
        results.push(await this.deliveries.markFailed(principal.brandId, claim.record._id.toString(), errorCode(error)));
      }
    }

    const sentCount = results.filter((record) => record.status === "sent").length;
    const failedCount = results.filter((record) => record.status === "failed").length;
    const summaryStatus = failedCount > 0 ? "failed" : results.some((record) => record.status === "pending") ? "pending" : "sent";
    const deliveredAt = summaryStatus === "sent" ? this.now() : null;
    await this.reports.setDeliveryStatus(principal.brandId, reportId, summaryStatus, deliveredAt);
    return reportDeliveryResultSchema.parse({ failedCount, items: results.map(deliveryView), sentCount, skippedCount });
  }

  private async data(brandId: string, reportId: string): Promise<ReportPdfData> {
    const [report, brand] = await Promise.all([this.report(brandId, reportId), this.brands.find(brandId)]);
    if (brand === null) throw new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Brand configuration was not found.", statusCode: 404 });
    if (report.status !== "ready" || report.snapshot == null || report.generatedAt == null) {
      throw new AppError({ code: ERROR_CODES.CONFLICT, message: "Only ready report snapshots can be rendered or delivered.", statusCode: 409 });
    }
    return { brand, generatedAt: report.generatedAt.toISOString(), period: { from: report.periodStart.toISOString().slice(0, 10), to: report.periodEnd.toISOString().slice(0, 10) }, snapshot: report.snapshot, type: report.type, version: report.version };
  }

  private async report(brandId: string, reportId: string): Promise<AdminReportRecord> {
    const report = await this.reports.findById(brandId, reportId);
    if (report === null) throw new AppError({ code: ERROR_CODES.NOT_FOUND, message: "Report was not found.", statusCode: 404 });
    return report;
  }
}
