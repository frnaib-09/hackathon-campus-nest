import { Suspense } from "react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { Spinner } from "@/components/dashboard/ui";

export const metadata = { title: "Dashboard · Campus Nest Booking" };

export default function DashboardLayout({ children }) {
  return (
    <DashboardShell>
      <Suspense fallback={<Spinner />}>{children}</Suspense>
    </DashboardShell>
  );
}
