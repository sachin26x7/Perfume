import { CustomersManager } from "@/components/admin/CustomersManager";
import { fetchAdminCustomersServer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const customers = await fetchAdminCustomersServer();
  return <CustomersManager initialCustomers={customers} />;
}
