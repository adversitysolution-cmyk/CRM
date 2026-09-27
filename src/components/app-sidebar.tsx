"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Radio,
  KeyRound,
  Settings,
  PhoneCall,
  BarChart3,
  UserCog,
  Megaphone,
  Workflow,
  ChartNoAxesCombined,
  ClipboardList,
  CreditCard,
  Trophy,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SignOutButton } from "@/components/sign-out-button";
import { logOut } from "@/actions/auth";

const STAFF_NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/leads", label: "Leads", icon: Users },
  { href: "/dashboard/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/dashboard/pipelines", label: "Pipelines", icon: Workflow },
  { href: "/dashboard/customers", label: "Customers", icon: Trophy },
  { href: "/dashboard/operations", label: "Operations", icon: ClipboardList },
  { href: "/dashboard/calls/reports", label: "Call Reports", icon: BarChart3 },
  { href: "/dashboard/sources", label: "Sources", icon: Radio },
  { href: "/dashboard/api-keys", label: "API keys", icon: KeyRound },
  {
    href: "/dashboard/settings/telecallers",
    label: "My Team",
    icon: UserCog,
  },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

const OWNER_REPORT_ITEM = {
  href: "/dashboard/reports",
  label: "Business Reports",
  icon: ChartNoAxesCombined,
};
const OWNER_BILLING_ITEM = {
  href: "/dashboard/billing",
  label: "Plan & Billing",
  icon: CreditCard,
};

const WORKER_NAV_ITEMS = [
  { href: "/dashboard", label: "My Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/calls", label: "My Leads", icon: PhoneCall },
];

const ROLE_LABEL: Record<string, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MEMBER: "Workspace Member",
  TELECALLER: "Telecaller",
};

export function AppSidebar({
  organizationName,
  companyType,
  userName,
  userTitle,
  role,
  dueFollowUps = 0,
}: {
  organizationName: string;
  companyType: string;
  userName: string;
  userTitle?: string | null;
  role: string;
  dueFollowUps?: number;
}) {
  const pathname = usePathname();
  const isTelecaller = role === "TELECALLER";
  const isMember = role === "MEMBER";
  const canManageTelecallers = role === "OWNER" || role === "ADMIN";
  const NAV_ITEMS =
    isTelecaller || isMember
      ? WORKER_NAV_ITEMS
      : (() => {
          const staff = STAFF_NAV_ITEMS.filter(
            (item) =>
              canManageTelecallers ||
              (item.href !== "/dashboard/settings/telecallers" &&
                item.href !== "/dashboard/campaigns" &&
                item.href !== "/dashboard/pipelines"),
          );
          if (role === "OWNER") {
            staff.splice(5, 0, OWNER_REPORT_ITEM);
            staff.push(OWNER_BILLING_ITEM);
          }
          // A Member is also an individual worker (see requireOrg's canOperate
          // logic) — they get their own assigned-leads queue in addition to
          // the broader read access other Members-only items already give.
          return staff;
        })();

  return (
    <Sidebar
      collapsible="offcanvas"
      style={
        {
          "--sidebar": "#FFFFFF",
          "--sidebar-foreground": "#171717",
          "--sidebar-accent": "#F4F1EA",
          "--sidebar-accent-foreground": "#171717",
          "--sidebar-border": "#E2DFD8",
          "--sidebar-ring": "#A3A3A3",
        } as React.CSSProperties
      }
      className="border-r border-[#E2DFD8] bg-white"
    >
      {/* Workspace Header */}
      <SidebarHeader className="border-b border-[#ECE9E2] bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-neutral-900 font-bold text-white text-sm shadow-xs">
            {organizationName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-neutral-900 leading-tight">
              {organizationName}
            </p>
            <p className="truncate text-[11px] font-medium text-neutral-500 mt-0.5">
              {companyType}
            </p>
          </div>
        </div>
      </SidebarHeader>

      {/* Main Navigation */}
      <SidebarContent className="bg-white px-3 py-3">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="px-3 text-[10px] font-bold tracking-wider text-neutral-400 uppercase mb-1.5">
            Workspace
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const exactMatchHrefs = [
                  "/dashboard",
                  "/dashboard/calls",
                  "/dashboard/settings",
                ];
                const active = exactMatchHrefs.includes(item.href)
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className={`h-9 rounded-xl px-3 text-xs transition-all ${
                        active
                          ? "!bg-neutral-900 !text-white font-semibold shadow-xs [&_svg]:!text-white"
                          : "!text-neutral-600 hover:!text-neutral-950 hover:!bg-[#F4F1EA] font-medium [&_svg]:!text-neutral-500"
                      }`}
                    >
                      <Link href={item.href}>
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                        {item.href === "/dashboard/calls" &&
                          dueFollowUps > 0 && (
                            <span
                              className={`ml-auto flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                                active
                                  ? "bg-white text-neutral-900"
                                  : "bg-red-600 text-white"
                              }`}
                            >
                              {dueFollowUps > 99 ? "99+" : dueFollowUps}
                            </span>
                          )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* Profile & Account Footer */}
      <SidebarFooter className="border-t border-[#ECE9E2] bg-white p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-2.5 rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-2 text-left transition-colors hover:border-[#D8D5CD] hover:bg-[#F2EFE9] cursor-pointer">
              <Avatar className="size-7 rounded-lg">
                <AvatarFallback className="rounded-lg bg-neutral-900 text-white text-[11px] font-bold">
                  {userName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-neutral-900">
                  {userName}
                </p>
                <p className="truncate text-[10px] text-neutral-500">
                  {userTitle || ROLE_LABEL[role] || "Workspace Member"}
                </p>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-56 rounded-xl border-[#E2DFD8] bg-white p-1.5 shadow-md"
          >
            <DropdownMenuItem
              asChild
              className="rounded-lg text-xs text-neutral-700 focus:bg-neutral-100"
            >
              <Link
                href="/dashboard/settings"
                className="flex items-center gap-2"
              >
                <Settings className="size-3.5 text-neutral-500" />
                Workspace Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator className="my-1 bg-[#ECE9E2]" />
            <DropdownMenuItem
              asChild
              className="rounded-lg text-xs text-rose-600 focus:bg-rose-50 focus:text-rose-700"
            >
              <form action={logOut} className="w-full">
                <SignOutButton className="flex w-full items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-wait">
                  Sign out
                </SignOutButton>
              </form>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
