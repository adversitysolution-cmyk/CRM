import { cookies } from "next/headers";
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
import { NotificationCenter } from "@/components/notification-center";
import { PageTransition } from "@/components/page-transition";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { organization, user, membership } = await requireOrg();
  // Remember collapsed/expanded across reloads so the sidebar never jumps on load.
  const defaultOpen = (await cookies()).get("sidebar_state")?.value !== "false";
  const isTelecaller =
    membership.role === "TELECALLER" || membership.role === "MEMBER";
  const isWorker = isTelecaller || membership.role === "MEMBER";
  const dueFollowUps = isWorker
    ? await getDueFollowUpCount(organization.id, user.id)
    : 0;

  return (
    <SidebarProvider defaultOpen={defaultOpen} style={{ "--sidebar-width-icon": "4.5rem" } as React.CSSProperties}>
      <AppSidebar
        organizationName={organization.name}
        companyType={organization.companyType}
        userName={user.name}
        userTitle={membership.title}
        role={membership.role}
        canHostMeetings={membership.canHostMeetings}
        dueFollowUps={dueFollowUps}
        productsLabel={organization.productLabelPlural}
      />
      <SidebarInset className="min-w-0 bg-white text-foreground">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between border-b border-border bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1 rounded-lg text-brand-700 hover:bg-brand-100" />
            <Separator
              orientation="vertical"
              className="mr-2 h-4 bg-border"
            />
            <DashboardBreadcrumb productsLabel={organization.productLabelPlural} />
          </div>

          <NotificationCenter userId={user.id} />
        </header>
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <PageTransition>{children}</PageTransition>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
