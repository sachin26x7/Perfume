import { CategoriesManager } from "@/components/admin/CategoriesManager";
import { fetchAdminCategoriesServer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const categories = await fetchAdminCategoriesServer();
  return <CategoriesManager initialCategories={categories} />;
}
