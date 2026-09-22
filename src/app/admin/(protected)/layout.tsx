import { requireSuperAdmin } from "@/lib/admin-auth"
import { AdminSidebar } from "@/components/admin/admin-sidebar"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { ShieldAlert } from "lucide-react"

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireSuperAdmin()

  return (
    <SidebarProvider>
      <AdminSidebar adminName={admin.name} />
      <SidebarInset className="bg-neutral-950 text-neutral-100">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between border-b border-neutral-800 bg-neutral-950/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="-ml-1 text-neutral-400 hover:bg-neutral-900 rounded-lg" />
            <Separator orientation="vertical" className="mr-2 h-4 bg-neutral-800" />
            <span className="text-xs font-semibold text-neutral-400">Platform Administration</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-rose-900/50 bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-300">
            <ShieldAlert className="size-3.5" />
            <span>Elevated access</span>
          </div>
        </header>
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}
