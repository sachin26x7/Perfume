import { ProductsManager } from "@/components/admin/ProductsManager";
import { listAvailableGlbModels } from "@/services/modelScanner";
import {
  fetchAdminCategoriesServer,
  fetchAdminProductsServer,
} from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const [products, categories] = await Promise.all([
    fetchAdminProductsServer(),
    fetchAdminCategoriesServer(),
  ]);
  const models = listAvailableGlbModels();
  return (
    <ProductsManager
      initialProducts={products}
      availableModels={models}
      categories={categories}
    />
  );
}
