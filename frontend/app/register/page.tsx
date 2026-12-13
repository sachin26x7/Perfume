import { redirect } from "next/navigation";
import { CustomerRegisterView } from "@/components/account/CustomerAuthViews";
import { getSessionCustomer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getSessionCustomer();
  if (user) {
    redirect("/");
  }
  return <CustomerRegisterView />;
}
