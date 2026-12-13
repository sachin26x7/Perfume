import { InventoryManager } from "@/components/admin/InventoryManager";
import {
  fetchAdminProductsServer,
  fetchAdminSettingsServer,
} from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const [products, settings] = await Promise.all([
    fetchAdminProductsServer(),
    fetchAdminSettingsServer(),
  ]);
  const threshold = settings?.lowStockThreshold ?? 5;
  return <InventoryManager initialProducts={products} lowStockThreshold={threshold} />;
}
