import { redirect } from "next/navigation";
import { CustomerLoginView } from "@/components/account/CustomerAuthViews";
import { getSessionCustomer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const user = await getSessionCustomer();
  if (user) {
    redirect(next === "checkout" ? "/?checkout=1" : "/");
  }
  return <CustomerLoginView nextTarget={next} />;
}
