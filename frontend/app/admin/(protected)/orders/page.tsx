import { OrdersManager } from "@/components/admin/OrdersManager";
import {
  fetchAdminOrdersServer,
  fetchAdminSettingsServer,
} from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const [orders, settings] = await Promise.all([
    fetchAdminOrdersServer(),
    fetchAdminSettingsServer(),
  ]);
  return (
    <OrdersManager
      initialOrders={orders}
      currencySymbol={settings?.currencySymbol ?? "$"}
    />
  );
}
