import { ReportsManager } from "@/components/admin/ReportsManager";
import styles from "@/components/admin/Admin.module.css";
import { fetchAdminSalesReportServer } from "@/services/serverApi";

export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage() {
  const report = await fetchAdminSalesReportServer();
  if (!report) {
    return (
      <div className={styles.panel} style={{ padding: "24px" }}>
        <p style={{ color: "#eb9d9d" }}>
          Unable to load sales analytics from the backend service.
        </p>
      </div>
    );
  }
  return <ReportsManager initialReport={report} />;
}
