import { ProductCatalog } from "@/components/products/ProductCatalog";
import { fetchActiveStorefrontProducts } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "3D Fragrance Catalog — Maison Ambre",
  description:
    "Browse luxury perfume houses rendered in real-time 3D. Search by brand, notes, category, and concentration.",
};

export default async function ProductsPage() {
  const products = await fetchActiveStorefrontProducts();
  return <ProductCatalog products={products} />;
}
