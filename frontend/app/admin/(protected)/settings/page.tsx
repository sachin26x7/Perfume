import { SettingsManager } from "@/components/admin/SettingsManager";
import { fetchAdminSettingsServer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const settings = (await fetchAdminSettingsServer()) ?? {
    storeName: "MAISON AMBRE",
    currencyCode: "USD",
    currencySymbol: "$",
    lowStockThreshold: 5,
    storefrontTagline: "THE ART OF FRAGRANCE",
  };
  return <SettingsManager initialSettings={settings} />;
}
