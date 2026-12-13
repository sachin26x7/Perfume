import Link from "next/link";
import { ProductEditor3D } from "@/components/admin/ProductEditor3D";
import styles from "@/components/admin/Admin.module.css";
import { listAvailableGlbModels } from "@/services/modelScanner";
import { fetchAdminCategoriesServer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminNewProductPage() {
  const categories = await fetchAdminCategoriesServer();
  const availableModels = listAvailableGlbModels();

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>DYNAMIC 3D PRODUCT AUTHORING</p>
          <h1 className={styles.pageTitle}>Add New Fragrance</h1>
        </div>
        <Link href="/admin/products" className={styles.secondaryBtn}>
          Back to Catalog
        </Link>
      </div>

      <ProductEditor3D availableModels={availableModels} categories={categories} />
    </div>
  );
}
