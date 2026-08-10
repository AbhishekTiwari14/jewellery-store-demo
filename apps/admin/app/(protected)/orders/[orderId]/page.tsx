import { OrderDetailPage } from "../../../../components/orders/order-detail-page";

export default async function OrderPage({ params }: Readonly<{ params: Promise<{ orderId: string }> }>) {
  const { orderId } = await params;
  return <OrderDetailPage orderId={orderId} />;
}
