"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  CalendarDays,
  CalendarRange,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardList,
  CreditCard,
  FileText,
  KeyRound,
  Mail,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  FolderOpen,
  MessageCircle,
  MessageSquareText,
  MoonStar,
  Globe,
  PhoneCall,
  Plug,
  Radio,
  Settings,
  Trophy,
  Package,
  Ticket,
  Gift,
  HeartHandshake,
  QrCode,
  UserCog,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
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
import { BrandMark } from "@/components/brand/brand-mark";
import { logOut } from "@/actions/auth";
import { usePendingPath } from "@/lib/navigation-store";
import { NavPrefetcher } from "@/components/nav-prefetcher";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Leaf = { href: string; label: string; icon: LucideIcon; exact?: boolean; badge?: number; hint?: string };
type Group = { id: string; label: string; icon: LucideIcon; items: Leaf[] };
type Entry = Leaf | Group;
const isGroup = (entry: Entry): entry is Group => "items" in entry;

/** A short sentence shown when you hover an item, so nobody has to guess what a page is for. */
const HINTS: Record<string, string> = {
  "/dashboard": "Your calendar and a summary of everything",
  sales: "Leads, pipelines and your customers",
  "/dashboard/leads": "Everyone who has contacted you",
  "/dashboard/pipelines": "The stages a lead moves through",
  "/dashboard/plans": "What happens to a new lead, day by day",
  "/dashboard/inactive": "Leads set aside after a long silence",
  "/dashboard/email": "The address your emails come from, and a test",
  "/dashboard/website": "See who visits your website, and which customers are browsing",
  "/dashboard/customers": "Leads you have won",
  "/dashboard/products": "What you sell, with options and prices",
  "/dashboard/offers": "Codes you give customers",
  "/dashboard/interested": "People waiting for a product",
  "/dashboard/team-board": "Who is doing what right now, and who is waiting",
  "/dashboard/operations": "What your team did and how fast",
  reach: "Email campaigns, journeys and forms",
  "/dashboard/campaigns": "Send an email to many people at once",
  "/dashboard/journeys": "Automatic follow-ups that run by themselves",
  "/dashboard/forms": "Build forms that collect new leads",
  "/dashboard/walk-ins": "Personal links and QR codes that make a walk-in customer yours",
  "/dashboard/reach/statistics": "Opens, clicks and results of your emails",
  whatsapp: "Chats with customers and your WhatsApp number",
  "/dashboard/whatsapp": "Everyone who has chatted with you on WhatsApp",
  "/dashboard/whatsapp/templates": "Messages Meta has approved for starting chats",
  "/dashboard/whatsapp/replies": "Answers your team sends in one click",
  "/dashboard/whatsapp/library": "Price lists and brochures to send",
  "/dashboard/whatsapp/campaigns": "Send an approved template to a group of leads",
  "/dashboard/whatsapp/settings": "Your connected number and who can use it",
  meetings: "Booked calls and your availability",
  "/dashboard/conversations/meetings": "Your meeting types and bookings",
  reports: "Business and call performance",
  "/dashboard/reports": "Revenue, pipeline and team results",
  "/dashboard/calls/reports": "How many calls your team made",
  integrations: "Lead sources and API keys",
  "/dashboard/settings/telecallers": "Add and manage your team",
  "/dashboard/sources": "Where your leads come from",
  "/dashboard/api-keys": "Connect other tools to LeadHub",
  "/dashboard/settings": "Company details and preferences",
  "/dashboard/billing": "Your plan, invoices and renewal date",
  "/dashboard/calls": "Leads assigned to you",
  "/dashboard/today": "Who to answer and what to do next, in order",
};

const ROLE_LABEL: Record<string, string> = {
  OWNER: "Company owner",
  ADMIN: "Admin",
  MEMBER: "Team member",
  TELECALLER: "Telecaller",
};

/**
 * What each role sees. Owners and admins get a short tree: a handful of
 * sections that open to reveal their pages. Members and telecallers get a
 * flat, minimal list because they work from their own queue.
 */
function buildNav(role: string, canHostMeetings: boolean, dueFollowUps: number, productsLabel: string): Entry[] {
  const manager = role === "OWNER" || role === "ADMIN";
  const meetings: Group = {
    id: "meetings",
    label: "Meetings",
    icon: CalendarDays,
    items: [{ href: "/dashboard/conversations/meetings", label: "My meetings", icon: CalendarDays }],
  };
  if (!manager) {
    return flattenSingles([
      { href: "/dashboard", label: "My dashboard", icon: LayoutDashboard, exact: true },
      { href: "/dashboard/today", label: "Today", icon: ListChecks, badge: dueFollowUps },
      { href: "/dashboard/calls", label: "My leads", icon: PhoneCall },
      { href: "/dashboard/walk-ins", label: "My walk-in QR", icon: QrCode },
      ...(canHostMeetings ? [meetings] : []),
    ]);
  }
  const entries: Entry[] = [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
    { href: "/dashboard/today", label: "Today", icon: ListChecks },
    {
      id: "sales", label: "Sales", icon: Users,
      items: [
        { href: "/dashboard/leads", label: "Leads", icon: Users },
        { href: "/dashboard/pipelines", label: "Pipelines", icon: Workflow },
        { href: "/dashboard/plans", label: "Follow-up plans", icon: CalendarRange },
        { href: "/dashboard/inactive", label: "Inactive leads", icon: MoonStar },
        { href: "/dashboard/customers", label: "Customers", icon: Trophy },
        { href: "/dashboard/products", label: productsLabel, icon: Package },
        { href: "/dashboard/offers", label: "Offers", icon: Ticket },
        { href: "/dashboard/scratch-cards", label: "Scratch cards", icon: Gift },
        { href: "/dashboard/interested", label: "Interested", icon: HeartHandshake },
        { href: "/dashboard/team-board", label: "Team board", icon: Activity },
        { href: "/dashboard/operations", label: "Operations", icon: ClipboardList },
      ],
    },
    {
      id: "reach", label: "Reach", icon: Megaphone,
      items: [
        { href: "/dashboard/campaigns", label: "Campaigns", icon: Megaphone },
        { href: "/dashboard/journeys", label: "Journeys", icon: Workflow },
        { href: "/dashboard/forms", label: "Forms", icon: FileText },
        { href: "/dashboard/walk-ins", label: "Walk-in links", icon: QrCode },
        { href: "/dashboard/qr", label: "QR codes", icon: QrCode },
        { href: "/dashboard/website", label: "Website", icon: Globe },
        { href: "/dashboard/reach/statistics", label: "Statistics", icon: BarChart3 },
      ],
    },
    {
      id: "whatsapp", label: "WhatsApp", icon: MessageCircle,
      items: [
        { href: "/dashboard/whatsapp", label: "Conversations", icon: MessageCircle, exact: true },
        { href: "/dashboard/whatsapp/templates", label: "Templates", icon: FileText },
        { href: "/dashboard/whatsapp/replies", label: "Saved replies", icon: MessageSquareText },
        { href: "/dashboard/whatsapp/library", label: "File library", icon: FolderOpen },
        { href: "/dashboard/whatsapp/campaigns", label: "Campaigns", icon: Megaphone },
        { href: "/dashboard/whatsapp/settings", label: "Settings", icon: Settings },
      ],
    },
    ...(canHostMeetings ? [meetings] : []),
    {
      id: "reports", label: "Reports", icon: ChartNoAxesCombined,
      items: [
        ...(role === "OWNER" ? [{ href: "/dashboard/reports", label: "Business reports", icon: ChartNoAxesCombined }] : []),
        { href: "/dashboard/insights", label: "Sales and stock", icon: Package },
        { href: "/dashboard/calls/reports", label: "Call reports", icon: BarChart3 },
      ],
    },
    {
      id: "integrations", label: "Integrations", icon: Plug,
      items: [
        { href: "/dashboard/sources", label: "Lead sources", icon: Radio },
        { href: "/dashboard/email", label: "Email", icon: Mail },
        { href: "/dashboard/api-keys", label: "API keys", icon: KeyRound },
      ],
    },
    { href: "/dashboard/settings/telecallers", label: "My team", icon: UserCog },
    { href: "/dashboard/settings", label: "Settings", icon: Settings, exact: true },
    ...(role === "OWNER" ? [{ href: "/dashboard/billing", label: "Plan & billing", icon: CreditCard } as Leaf] : []),
  ];
  return flattenSingles(entries);
}

/** A section with one page is just a link: no point making people open it first. */
function flattenSingles(entries: Entry[]): Entry[] {
  return entries.map((entry) => (isGroup(entry) && entry.items.length === 1 ? { ...entry.items[0], label: entry.label, icon: entry.icon, hint: HINTS[entry.id] } : entry));
}

const isActive = (pathname: string, leaf: Leaf) => (leaf.exact ? pathname === leaf.href : pathname === leaf.href || pathname.startsWith(`${leaf.href}/`));
// "/dashboard/settings" must not light up for its own sub-pages that have their own entry.
const OWN_ENTRIES = ["/dashboard/settings/telecallers"];
// A lead's own page lives at /dashboard/calls/<id>; for owners and admins it belongs to "Leads" in the menu.
const LEAD_PAGE = /^\/dashboard\/calls\/(?!reports)[^/]+/;
const leafActive = (pathname: string, leaf: Leaf) => {
  if (leaf.href === "/dashboard/leads" && LEAD_PAGE.test(pathname)) return true;
  if (leaf.href === "/dashboard/settings" && OWN_ENTRIES.some((own) => pathname.startsWith(own))) return false;
  return isActive(pathname, leaf);
};

/** Wraps a row so hovering it shows a one-line explanation beside the sidebar. */
function Hint({ text, children }: { text?: string; children: React.ReactElement }) {
  if (!text) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={12} className="max-w-56 rounded-lg px-3 py-2 text-xs leading-snug">{text}</TooltipContent>
    </Tooltip>
  );
}

const rowBase = "group flex w-full items-center gap-2.5 rounded-xl px-3 text-[13px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand";

export function AppSidebar({
  organizationName,
  companyType,
  userName,
  userTitle,
  role,
  canHostMeetings = false,
  dueFollowUps = 0,
  productsLabel = "Products",
}: {
  organizationName: string;
  companyType: string;
  userName: string;
  userTitle?: string | null;
  role: string;
  canHostMeetings?: boolean;
  dueFollowUps?: number;
  productsLabel?: string;
}) {
  const currentPath = usePathname();
  // Highlight the destination the moment it is clicked, not when the page finally arrives.
  const pendingPath = usePendingPath();
  const pathname = pendingPath ? pendingPath.split("?")[0] : currentPath;
  const nav = React.useMemo(() => buildNav(role, canHostMeetings, dueFollowUps, productsLabel), [role, canHostMeetings, dueFollowUps, productsLabel]);
  const activeGroup = nav.find((entry): entry is Group => isGroup(entry) && entry.items.some((leaf) => leafActive(pathname, leaf)))?.id ?? null;
  // One section is open at a time: the one you are in. Going anywhere else closes it.
  const [openGroup, setOpenGroup] = React.useState<string | null>(activeGroup);
  React.useEffect(() => {
    setOpenGroup(activeGroup);
  }, [activeGroup]);

  const hrefs = React.useMemo(() => nav.flatMap((entry) => (isGroup(entry) ? entry.items.map((leaf) => leaf.href) : [entry.href])), [nav]);

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar">
      <NavPrefetcher hrefs={hrefs} current={currentPath} />
      {/* Full sidebar. Hidden by CSS (not by script) when collapsed, so toggling never flickers. */}
      <div className="flex min-h-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
      <SidebarHeader className="gap-4 p-4 pb-3">
        <Link href="/dashboard" aria-label="Go to your dashboard" className="w-fit rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand">
          <BrandMark />
        </Link>
        <div className="flex items-center gap-3 rounded-2xl border border-sidebar-border bg-white p-3 shadow-[0_1px_2px_rgba(18,18,200,0.06)]">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-sm font-extrabold text-brand-700">
            {organizationName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight text-foreground">{organizationName}</p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-muted-foreground">{ROLE_LABEL[role] ?? companyType}</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-3 pb-3">
        <nav aria-label="Main">
          <TooltipProvider delayDuration={450} skipDelayDuration={150}>
          <SidebarMenu className="gap-1">
            {nav.map((entry) => {
              if (!isGroup(entry)) {
                const active = leafActive(pathname, entry);
                const Icon = entry.icon;
                return (
                  <SidebarMenuItem key={entry.href}>
                    <Hint text={entry.hint ?? HINTS[entry.href]}>
                      <Link
                        href={entry.href}
                        aria-current={active ? "page" : undefined}
                        className={`${rowBase} h-10 ${active ? "bg-brand text-white shadow-[0_6px_16px_-8px_rgba(18,18,200,0.7)]" : "text-foreground hover:bg-white"}`}
                      >
                        <Icon className="size-[17px] shrink-0" />
                        <span className="flex-1 truncate">{entry.label}</span>
                        {!!entry.badge && entry.badge > 0 && (
                          <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold ${active ? "bg-white text-brand" : "bg-red-600 text-white"}`}>
                            {entry.badge > 99 ? "99+" : entry.badge}
                          </span>
                        )}
                      </Link>
                    </Hint>
                  </SidebarMenuItem>
                );
              }
              const expanded = openGroup === entry.id;
              const hasActive = entry.id === activeGroup;
              const Icon = entry.icon;
              const headerClass = `${rowBase} h-10 ${hasActive ? "bg-white text-brand-700 shadow-[0_1px_2px_rgba(18,18,200,0.08)]" : "text-foreground hover:bg-white"}`;
              const headerBody = (
                <>
                  <Icon className="size-[17px] shrink-0" />
                  <span className="flex-1 truncate text-left">{entry.label}</span>
                  <ChevronDown className={`size-3.5 shrink-0 opacity-60 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
                </>
              );
              return (
                <SidebarMenuItem key={entry.id}>
                  <Hint text={HINTS[entry.id]}>
                    {hasActive ? (
                      // Already inside this section: the header just folds or unfolds it.
                      <button type="button" aria-expanded={expanded} aria-controls={`nav-${entry.id}`} onClick={() => setOpenGroup((current) => (current === entry.id ? null : entry.id))} className={headerClass}>
                        {headerBody}
                      </button>
                    ) : (
                      // From anywhere else, clicking a section opens it and goes to its first page.
                      <Link href={entry.items[0].href} aria-expanded={expanded} aria-controls={`nav-${entry.id}`} onClick={() => setOpenGroup(entry.id)} className={headerClass}>
                        {headerBody}
                      </Link>
                    )}
                  </Hint>
                  <div id={`nav-${entry.id}`} inert={!expanded} aria-hidden={!expanded} className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                    <div className="ml-[18px] mt-1 min-h-0 space-y-0.5 overflow-hidden border-l-2 border-sidebar-border pl-2.5">
                      {entry.items.map((leaf) => {
                        const active = leafActive(pathname, leaf);
                        const LeafIcon = leaf.icon;
                        return (
                          <Hint key={leaf.href} text={HINTS[leaf.href]}>
                            <Link
                              href={leaf.href}
                              aria-current={active ? "page" : undefined}
                              className={`${rowBase} h-9 ${active ? "bg-brand text-white shadow-[0_6px_16px_-8px_rgba(18,18,200,0.7)]" : "text-foreground/80 hover:bg-white hover:text-foreground"}`}
                            >
                              <LeafIcon className="size-4 shrink-0" />
                              <span className="truncate">{leaf.label}</span>
                            </Link>
                          </Hint>
                        );
                      })}
                    </div>
                  </div>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
          </TooltipProvider>
        </nav>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-2.5 rounded-xl border border-sidebar-border bg-white p-2 text-left transition-colors hover:border-brand-200 hover:bg-brand-50">
              <Avatar className="size-8 rounded-lg">
                <AvatarFallback className="rounded-lg bg-brand text-[11px] font-bold text-white">{userName.slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-foreground">{userName}</p>
                <p className="truncate text-[10px] text-muted-foreground">{userTitle || ROLE_LABEL[role] || "Team member"}</p>
              </div>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 rounded-xl border-border bg-white p-1.5 shadow-md">
            {(role === "OWNER" || role === "ADMIN") && (
              <DropdownMenuItem asChild className="rounded-lg text-xs focus:bg-brand-50">
                <Link href="/dashboard/settings" className="flex items-center gap-2">
                  <Settings className="size-3.5 text-muted-foreground" />
                  Workspace settings
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator className="my-1 bg-border" />
            <DropdownMenuItem asChild className="rounded-lg text-xs text-rose-600 focus:bg-rose-50 focus:text-rose-700">
              <form action={logOut} className="w-full">
                <SignOutButton className="flex w-full items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-wait">Sign out</SignOutButton>
              </form>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
      </div>
      <CollapsedRail
        nav={nav}
        pathname={pathname}
        activeGroup={activeGroup}
        organizationName={organizationName}
        userName={userName}
        role={role}
      />
    </Sidebar>
  );
}

const railButton = "relative flex size-11 items-center justify-center rounded-xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand";

/**
 * What the sidebar becomes when collapsed: a slim rail of icons. A single page
 * is a link; a section opens a small panel beside the rail listing its pages.
 */
function CollapsedRail({ nav, pathname, activeGroup, organizationName, userName, role }: { nav: Entry[]; pathname: string; activeGroup: string | null; organizationName: string; userName: string; role: string }) {
  const [openFlyout, setOpenFlyout] = React.useState<string | null>(null);
  React.useEffect(() => {
    setOpenFlyout(null);
  }, [pathname]);
  return (
    <div className="hidden min-h-0 flex-1 flex-col items-center group-data-[collapsible=icon]:flex">
      <div className="flex h-16 shrink-0 items-center justify-center">
        <Link href="/dashboard" aria-label="Go to your dashboard" className="flex size-11 items-center justify-center rounded-xl outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-brand">
          <BrandMark showName={false} />
        </Link>
      </div>
      <TooltipProvider delayDuration={200} skipDelayDuration={100}>
        <nav aria-label="Main" className="no-scrollbar flex min-h-0 w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto px-2 py-2">
          {nav.map((entry) => {
            if (!isGroup(entry)) {
              const active = leafActive(pathname, entry);
              const Icon = entry.icon;
              return (
                <Tooltip key={entry.href}>
                  <TooltipTrigger asChild>
                    <Link href={entry.href} aria-label={entry.label} aria-current={active ? "page" : undefined} className={`${railButton} ${active ? "bg-brand text-white shadow-[0_6px_16px_-8px_rgba(18,18,200,0.7)]" : "text-foreground hover:bg-white"}`}>
                      <Icon className="size-5" />
                      {!!entry.badge && entry.badge > 0 && <span className="absolute right-1 top-1 size-2.5 rounded-full bg-red-600 ring-2 ring-sidebar" />}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={10} className="rounded-lg px-3 py-1.5 text-xs font-semibold">{entry.label}</TooltipContent>
                </Tooltip>
              );
            }
            const Icon = entry.icon;
            const active = entry.id === activeGroup;
            const open = openFlyout === entry.id;
            return (
              <Popover key={entry.id} open={open} onOpenChange={(next) => setOpenFlyout(next ? entry.id : null)}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <button type="button" aria-label={`${entry.label} menu`} aria-haspopup="menu" className={`${railButton} ${active ? "bg-brand text-white shadow-[0_6px_16px_-8px_rgba(18,18,200,0.7)]" : open ? "bg-white text-brand-700 shadow-[0_1px_2px_rgba(18,18,200,0.08)]" : "text-foreground hover:bg-white"}`}>
                        <Icon className="size-5" />
                      </button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={10} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${open ? "hidden" : ""}`}>{entry.label}</TooltipContent>
                </Tooltip>
                <PopoverContent side="right" align="start" sideOffset={12} className="w-60 gap-0 rounded-2xl border border-sidebar-border bg-white p-2 shadow-[0_18px_40px_-16px_rgba(18,18,200,0.35)]">
                  <div className="px-3 pb-2 pt-2">
                    <p className="text-sm font-bold text-foreground">{entry.label}</p>
                    {HINTS[entry.id] && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{HINTS[entry.id]}</p>}
                  </div>
                  <div className="space-y-0.5 border-t border-sidebar-border pt-2">
                    {entry.items.map((leaf) => {
                      const leafIsActive = leafActive(pathname, leaf);
                      const LeafIcon = leaf.icon;
                      return (
                        <Link key={leaf.href} href={leaf.href} onClick={() => setOpenFlyout(null)} aria-current={leafIsActive ? "page" : undefined} className={`${rowBase} h-10 ${leafIsActive ? "bg-brand text-white shadow-[0_6px_16px_-8px_rgba(18,18,200,0.7)]" : "text-foreground/85 hover:bg-brand-50 hover:text-foreground"}`}>
                          <LeafIcon className="size-4 shrink-0" />
                          <span className="truncate">{leaf.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            );
          })}
        </nav>
      </TooltipProvider>
      <div className="flex w-full shrink-0 flex-col items-center gap-2 border-t border-sidebar-border px-2 py-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label={`${userName}, ${ROLE_LABEL[role] ?? ""} at ${organizationName}`} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <Avatar className="size-10 rounded-xl">
                <AvatarFallback className="rounded-xl bg-brand text-xs font-bold text-white">{userName.slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" sideOffset={12} className="w-56 rounded-xl border-border bg-white p-1.5 shadow-md">
            <div className="px-2 pb-1.5 pt-1">
              <p className="truncate text-xs font-bold text-foreground">{userName}</p>
              <p className="truncate text-[11px] text-muted-foreground">{organizationName}</p>
            </div>
            <DropdownMenuSeparator className="my-1 bg-border" />
            {(role === "OWNER" || role === "ADMIN") && (
              <DropdownMenuItem asChild className="rounded-lg text-xs focus:bg-brand-50">
                <Link href="/dashboard/settings" className="flex items-center gap-2">
                  <Settings className="size-3.5 text-muted-foreground" />
                  Workspace settings
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild className="rounded-lg text-xs text-rose-600 focus:bg-rose-50 focus:text-rose-700">
              <form action={logOut} className="w-full">
                <SignOutButton className="flex w-full items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-wait">Sign out</SignOutButton>
              </form>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
