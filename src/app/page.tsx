"use client";

import { DashboardProvider } from "@/data/provider";
import { Dashboard } from "@/features/dashboard";

export default function Page() {
  return (
    <DashboardProvider>
      <Dashboard />
    </DashboardProvider>
  );
}
