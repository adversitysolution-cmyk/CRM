import { requireOrg } from "@/lib/auth";
import { getDueFollowUpCount } from "@/lib/queries/calls";
import { AppSidebar } from "@/components/app-sidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { DashboardBreadcrumb } from "@/components/dashboard-breadcrumb";
import Link from "next/link";
import { Plus } from "lucide-react";
import { NotificationCenter } from "@/components/notification-center";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { organization, user, membership } = await requireOrg();
  const isTelecaller =
    membership.role === "TELECALLER" || membership.role === "MEMBER";
  const isWorker = isTelecaller || membership.role === "MEMBER";
  const dueFollowUps = isWorker
    ? await getDueFollowUpCount(organization.id, user.id)
    : 0;

  return (
    <SidebarProvider>
      <AppSidebar
        organizationName={organization.name}
        companyType={organization.companyType}
        userName={user.name}
        userTitle={membership.title}
        role={membership.role}
        dueFollowUps={dueFollowUps}
      />
      <SidebarInset className="bg-[#FAF8F5] text-neutral-900">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between border-b border-[#E7E5E0] bg-[#FAF8F5]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1 text-neutral-700 hover:bg-[#F2EFE9] rounded-lg" />
            <Separator
              orientation="vertical"
              className="mr-2 h-4 bg-[#D8D5CD]"
            />
            <DashboardBreadcrumb />
          </div>

          {!isTelecaller && (
            <div className="flex items-center gap-2">
              <NotificationCenter userId={user.id} />
              <Link
                href="/dashboard/sources/new"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#D8D5CD] bg-white px-3 py-1 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-[#F2EFE9] transition-colors"
              >
                <Plus className="size-3.5" />
                <span>Connect Source</span>
              </Link>
            </div>
          )}
          {isTelecaller && <NotificationCenter userId={user.id} />}
        </header>
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
