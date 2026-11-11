import { requireSuperAdmin } from "@/lib/admin-auth";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { ShieldCheck } from "lucide-react";
import { NotificationCenter } from "@/components/notification-center";
import { PageTransition } from "@/components/page-transition";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireSuperAdmin();

  return (
    <SidebarProvider>
      <AdminSidebar adminName={admin.name} />
      <SidebarInset className="min-w-0 bg-white text-foreground">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between border-b border-border bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1 rounded-lg text-brand-700 hover:bg-brand-100" />
            <Separator
              orientation="vertical"
              className="mr-2 h-4 bg-border"
            />
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Platform Administration
            </span>
          </div>
          <div className="flex items-center gap-2">
            <NotificationCenter userId={admin.id} home="/admin" />
            <div className="flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-100 px-2.5 py-1 text-[11px] font-semibold text-brand-700">
              <ShieldCheck className="size-3.5" />
              <span>Elevated Access</span>
            </div>
          </div>
        </header>
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <PageTransition>{children}</PageTransition>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
