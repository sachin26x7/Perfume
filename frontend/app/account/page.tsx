import { redirect } from "next/navigation";
import { CustomerAccountShell } from "@/components/account/CustomerAccountClient";
import { getSessionCustomer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AccountOverviewPage() {
  const user = await getSessionCustomer();
  if (!user) {
    redirect("/login");
  }
  return <CustomerAccountShell section="overview" />;
}
