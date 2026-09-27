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

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireSuperAdmin();

  return (
    <SidebarProvider>
      <AdminSidebar adminName={admin.name} />
      <SidebarInset className="bg-[#FAF8F5] text-neutral-900">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between border-b border-[#E7E5E0] bg-[#FAF8F5]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1 text-neutral-700 hover:bg-[#F2EFE9] rounded-lg" />
            <Separator
              orientation="vertical"
              className="mr-2 h-4 bg-[#D8D5CD]"
            />
            <span className="text-xs font-bold tracking-wider text-neutral-600 uppercase">
              Platform Administration
            </span>
          </div>
          <div className="flex items-center gap-2">
            <NotificationCenter userId={admin.id} home="/admin" />
            <div className="flex items-center gap-1.5 rounded-lg border border-[#E2DFD8] bg-[#F4F1EB] px-2.5 py-1 text-[11px] font-semibold text-neutral-700 shadow-2xs">
              <ShieldCheck className="size-3.5 text-neutral-700" />
              <span>Elevated Access</span>
            </div>
          </div>
        </header>
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
