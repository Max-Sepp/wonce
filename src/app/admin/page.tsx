import { Suspense } from "react";
import type { Metadata } from "next";
import { isAdmin } from "@/lib/session";
import { getAdminData } from "@/lib/data";
import { AdminLogin } from "@/components/admin/login";
import { AdminDashboard } from "@/components/admin/dashboard";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

async function AdminGate() {
  if (!(await isAdmin())) return <AdminLogin />;
  const data = await getAdminData();
  return <AdminDashboard data={data} />;
}

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <AdminGate />
    </Suspense>
  );
}
