import { OrderPrintView } from "../../../../../components/orders/order-print-view";

export default async function OrderPrintPage({ params, searchParams }: Readonly<{
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ document?: string }>;
}>) {
  const [{ orderId }, query] = await Promise.all([params, searchParams]);
  return <OrderPrintView documentType={query.document === "packing-slip" ? "packing-slip" : "invoice"} orderId={orderId} />;
}
