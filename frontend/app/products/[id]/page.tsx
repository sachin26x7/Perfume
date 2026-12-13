import { notFound } from "next/navigation";
import { ProductDetailsView } from "@/components/products/ProductDetailsView";
import { fetchStorefrontProductBySlug } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await fetchStorefrontProductBySlug(id);
  if (!product) {
    return { title: "Fragrance Not Found — Maison Ambre" };
  }
  return {
    title: `${product.brand} ${product.name} — 3D Showroom`,
    description: product.description,
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await fetchStorefrontProductBySlug(id);
  if (!product) {
    notFound();
  }
  return <ProductDetailsView product={product} />;
}
