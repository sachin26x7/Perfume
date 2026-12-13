import { SecurityManager } from "@/components/admin/SecurityManager";
import styles from "@/components/admin/Admin.module.css";
import { fetchAdminSecurityServer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  const overview = await fetchAdminSecurityServer();
  if (!overview) {
    return (
      <div className={styles.panel} style={{ padding: "24px" }}>
        <p style={{ color: "#eb9d9d" }}>
          Unable to load administrator security overview.
        </p>
      </div>
    );
  }
  return <SecurityManager initialOverview={overview} />;
}
