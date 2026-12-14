import { redirect } from "next/navigation";
import { CustomerRegisterView } from "@/components/account/CustomerAuthViews";
import { getSessionCustomer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const user = await getSessionCustomer();
  if (user) {
    redirect(next === "checkout" ? "/?checkout=1" : "/");
  }
  return <CustomerRegisterView nextTarget={next} />;
}
