"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CreditCard,
  LayoutDashboard,
  Layers,
  MessageCircle,
  PhoneIncoming,
  ShieldCheck,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SignOutButton } from "@/components/sign-out-button";
import { BrandMark } from "@/components/brand/brand-mark";
import { adminLogOut } from "@/actions/admin";
import { NavPrefetcher } from "@/components/nav-prefetcher";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/requests", label: "Requests", icon: PhoneIncoming },
  { href: "/admin/clients", label: "Clients", icon: Building2 },
  { href: "/admin/plans", label: "Plans", icon: Layers },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/whatsapp", label: "WhatsApp", icon: MessageCircle },
];

export function AdminSidebar({ adminName }: { adminName: string }) {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="offcanvas" className="border-r border-sidebar-border bg-sidebar">
      <NavPrefetcher hrefs={NAV_ITEMS.map((item) => item.href)} current={pathname} />
      <SidebarHeader className="gap-4 p-4 pb-3">
        <Link href="/admin" aria-label="Platform overview" className="w-fit rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand">
          <BrandMark />
        </Link>
        <div className="flex items-center gap-3 rounded-2xl border border-sidebar-border bg-white p-3 shadow-[0_1px_2px_rgba(18,18,200,0.06)]">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
            <ShieldCheck className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight text-foreground">Admin console</p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-muted-foreground">Platform owner</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-3 pb-3">
        <nav aria-label="Platform">
          <SidebarMenu className="gap-1">
            {NAV_ITEMS.map((item) => {
              const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
              return (
                <SidebarMenuItem key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand ${active ? "bg-brand text-white shadow-[0_6px_16px_-8px_rgba(18,18,200,0.7)]" : "text-foreground hover:bg-white"}`}
                  >
                    <item.icon className="size-[17px] shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </nav>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        <div className="mb-2 flex items-center gap-2.5 rounded-xl border border-sidebar-border bg-white p-2">
          <Avatar className="size-8 rounded-lg">
            <AvatarFallback className="rounded-lg bg-brand text-[11px] font-bold text-white">{adminName.slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-foreground">{adminName}</p>
            <p className="truncate text-[10px] text-muted-foreground">Super admin</p>
          </div>
        </div>
        <form action={adminLogOut}>
          <SignOutButton className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-sidebar-border bg-white px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-red-200 hover:bg-red-50/50 hover:text-red-600 disabled:cursor-wait disabled:opacity-60">
            Sign out
          </SignOutButton>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}
