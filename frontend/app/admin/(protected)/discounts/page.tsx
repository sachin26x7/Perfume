import { DiscountsManager } from "@/components/admin/DiscountsManager";
import { fetchAdminProductsServer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminDiscountsPage() {
  const products = await fetchAdminProductsServer();
  return <DiscountsManager initialProducts={products} />;
}
