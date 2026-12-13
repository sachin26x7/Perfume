import { CouponsManager } from "@/components/admin/CouponsManager";
import {
  fetchAdminCouponRedemptionsServer,
  fetchAdminCouponsServer,
  fetchAdminProductsServer,
} from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminCouponsPage() {
  const [coupons, products, redemptions] = await Promise.all([
    fetchAdminCouponsServer(),
    fetchAdminProductsServer(),
    fetchAdminCouponRedemptionsServer(),
  ]);
  return (
    <CouponsManager
      initialCoupons={coupons}
      products={products}
      initialRedemptions={redemptions}
    />
  );
}
