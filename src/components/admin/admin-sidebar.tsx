"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutDashboard, Building2, ShieldAlert, LogOut } from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { adminLogOut } from "@/actions/admin"

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/clients", label: "Clients", icon: Building2 },
]

export function AdminSidebar({ adminName }: { adminName: string }) {
  const pathname = usePathname()

  return (
    <Sidebar collapsible="offcanvas" className="border-r border-neutral-800 bg-neutral-950">
      <SidebarHeader className="border-b border-neutral-800 p-4">
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 font-bold text-white text-sm shadow-xs">
            <ShieldAlert className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-white leading-tight">LeadHub</p>
            <p className="truncate text-[11px] font-medium text-neutral-500 mt-0.5">Admin Console</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-3 py-3">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="px-3 text-[10px] font-bold tracking-wider text-neutral-500 uppercase mb-1.5">
            Platform
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href)
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className={`h-9 rounded-xl px-3 text-xs transition-all ${
                        active
                          ? "!bg-rose-600 !text-white font-semibold shadow-xs [&_svg]:!text-white"
                          : "text-neutral-400 hover:text-white hover:bg-neutral-900 font-medium"
                      }`}
                    >
                      <Link href={item.href}>
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-neutral-800 p-3">
        <div className="flex items-center gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-2 mb-2">
          <Avatar className="size-7 rounded-lg">
            <AvatarFallback className="rounded-lg bg-rose-600 text-white text-[11px] font-bold">
              {adminName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-white">{adminName}</p>
            <p className="truncate text-[10px] text-neutral-500">Super Admin</p>
          </div>
        </div>
        <form action={adminLogOut}>
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs font-medium text-neutral-400 hover:text-rose-400 hover:border-rose-900 transition-colors cursor-pointer"
          >
            <LogOut className="size-3.5" />
            Sign out
          </button>
        </form>
      </SidebarFooter>
    </Sidebar>
  )
}
