import Storefront from "@/components/Storefront";
import { fetchActiveStorefrontProducts } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function Home() {
  const products = await fetchActiveStorefrontProducts();
  return <Storefront products={products} />;
}
