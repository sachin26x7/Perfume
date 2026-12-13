import { redirect } from "next/navigation";
import { CustomerForgotPasswordView } from "@/components/account/CustomerAuthViews";
import { getSessionCustomer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage() {
  const user = await getSessionCustomer();
  if (user) {
    redirect("/");
  }
  return <CustomerForgotPasswordView />;
}
