"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  PhoneIncoming,
  ShieldCheck,
  CreditCard,
} from "lucide-react";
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
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SignOutButton } from "@/components/sign-out-button";
import { adminLogOut } from "@/actions/admin";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/requests", label: "Requests", icon: PhoneIncoming },
  { href: "/admin/clients", label: "Clients", icon: Building2 },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
];

export function AdminSidebar({ adminName }: { adminName: string }) {
  const pathname = usePathname();

  return (
    <Sidebar
      collapsible="offcanvas"
      className="border-r border-[#E2DFD8] bg-white"
    >
      {/* Brand Header */}
      <SidebarHeader className="border-b border-[#ECE9E2] p-4">
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-neutral-900 font-bold text-white text-sm shadow-xs">
            <ShieldCheck className="size-4.5 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-neutral-900 leading-tight">
              LeadHub
            </p>
            <p className="truncate text-[11px] font-medium text-neutral-500 mt-0.5">
              Admin Console
            </p>
          </div>
        </div>
      </SidebarHeader>

      {/* Navigation */}
      <SidebarContent className="px-3 py-3">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="px-3 text-[10px] font-bold tracking-wider text-neutral-400 uppercase mb-1.5">
            Platform
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname.startsWith(item.href);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className={`h-9 rounded-xl px-3 text-xs transition-all ${
                        active
                          ? "!bg-neutral-900 !text-white font-semibold shadow-xs [&_svg]:!text-white"
                          : "text-neutral-600 hover:text-neutral-950 hover:bg-[#F4F1EA] font-medium"
                      }`}
                    >
                      <Link href={item.href}>
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* Footer */}
      <SidebarFooter className="border-t border-[#ECE9E2] p-3">
        <div className="flex items-center gap-2.5 rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-2 mb-2">
          <Avatar className="size-7 rounded-lg">
            <AvatarFallback className="rounded-lg bg-neutral-900 text-white text-[11px] font-bold">
              {adminName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-neutral-900">
              {adminName}
            </p>
            <p className="truncate text-[10px] text-neutral-500">Super Admin</p>
          </div>
        </div>
        <form action={adminLogOut}>
          <SignOutButton className="flex w-full items-center gap-2 rounded-xl border border-[#ECE9E2] bg-white px-3 py-2 text-xs font-medium text-neutral-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait">
            Sign out
          </SignOutButton>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}
