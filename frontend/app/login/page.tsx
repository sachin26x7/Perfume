import { redirect } from "next/navigation";
import { CustomerLoginView } from "@/components/account/CustomerAuthViews";
import { getSessionCustomer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getSessionCustomer();
  if (user) {
    redirect("/");
  }
  return <CustomerLoginView />;
}
