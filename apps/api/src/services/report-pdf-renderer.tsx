import { renderToBuffer } from "@react-pdf/renderer";

import { ReportPdfDocument } from "./report-pdf-document.js";
import type { ReportPdfData } from "./report-pdf-structure.js";

export interface ReportPdfRendererPort {
  render(data: ReportPdfData): Promise<Buffer>;
}

export class ReportPdfRenderer implements ReportPdfRendererPort {
  public async render(data: ReportPdfData): Promise<Buffer> {
    return renderToBuffer(<ReportPdfDocument data={data} />);
  }
}
