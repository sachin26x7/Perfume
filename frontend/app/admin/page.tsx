import { redirect } from "next/navigation";
import { getSessionAdmin } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminIndexPage() {
  const admin = await getSessionAdmin();
  redirect(admin ? "/admin/dashboard" : "/admin/login");
}
