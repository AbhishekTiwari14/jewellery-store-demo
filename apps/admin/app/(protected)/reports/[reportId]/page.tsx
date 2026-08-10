import { AdminReportDetailPage } from "../../../../components/reports/admin-report-detail";

export default async function ReportPage({ params }: Readonly<{ params: Promise<{ reportId: string }> }>) { const { reportId } = await params; return <AdminReportDetailPage reportId={reportId} />; }
