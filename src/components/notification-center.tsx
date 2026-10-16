import { formatDistanceToNowStrict } from "date-fns";
import { Bell, BellRing, CalendarClock, CheckCheck, CreditCard, Hourglass, PhoneCall, UserPlus, Workflow, type LucideIcon } from "lucide-react";
import { getNotifications } from "@/lib/notifications";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/actions/notifications";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** The icon and colour that make a notification recognisable at a glance. */
function look(type: string, priority: string): { icon: LucideIcon; tone: string } {
  const tone =
    priority === "CRITICAL"
      ? "bg-rose-50 text-rose-600"
      : priority === "IMPORTANT"
        ? "bg-[#ECF1FF] text-brand"
        : "bg-neutral-100 text-neutral-600";
  if (type.includes("ASSIGNED")) return { icon: UserPlus, tone };
  if (type.includes("MEETING")) return { icon: CalendarClock, tone };
  if (type.includes("WAITING")) return { icon: Hourglass, tone };
  if (type.includes("SUBSCRIPTION") || type.includes("PAYMENT")) return { icon: CreditCard, tone };
  if (type.includes("CALL") || type.includes("FOLLOW") || type.includes("SLA")) return { icon: PhoneCall, tone };
  if (type.includes("JOURNEY") || type.includes("AUTOMATION") || type.includes("STAGE")) return { icon: Workflow, tone };
  return { icon: BellRing, tone };
}

export async function NotificationCenter({
  userId,
  home = "/dashboard",
}: {
  userId: string;
  home?: string;
}) {
  const { items, unread } = await getNotifications(userId);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const groups = [
    { label: "Today", rows: items.filter((item) => item.createdAt >= startOfToday) },
    { label: "Earlier", rows: items.filter((item) => item.createdAt < startOfToday) },
  ].filter((group) => group.rows.length);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          className="relative flex size-9 items-center justify-center rounded-xl border border-[#C7D1EE] bg-white text-neutral-700 transition-colors hover:bg-[#E9EFFF] focus-visible:outline-2 focus-visible:outline-brand"
        >
          <Bell className="size-4" />
          {unread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-dot px-1 text-[9px] font-bold text-white ring-2 ring-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="w-[min(400px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border-[#DCE3F5] bg-white p-0 shadow-[0_24px_48px_-24px_rgba(18,18,200,0.35)]"
      >
        <div className="flex items-center justify-between border-b border-[#E5EBFA] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <p className="text-sm font-bold text-foreground">Notifications</p>
            {unread > 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">{unread} new</span>}
          </div>
          {unread > 0 && (
            <form action={markAllNotificationsRead}>
              <button type="submit" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-brand transition-colors hover:bg-[#ECF1FF]">
                <CheckCheck className="size-3.5" />
                Mark all read
              </button>
            </form>
          )}
        </div>
        <div className="max-h-[440px] overflow-y-auto">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="sticky top-0 z-10 bg-[#F8FAFF]/95 px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-500 backdrop-blur">{group.label}</p>
              {group.rows.map((item) => {
                const { icon: Icon, tone } = look(item.type, item.priority);
                return (
                  <form key={item.id} action={markNotificationRead.bind(null, item.id, item.href || home)}>
                    <button
                      type="submit"
                      className={`flex w-full items-start gap-3 border-b border-[#EEF2FC] px-4 py-3.5 text-left transition-colors hover:bg-[#F5F8FF] focus-visible:bg-[#F5F8FF] focus-visible:outline-none ${item.readAt ? "" : "bg-[#FAFBFF]"}`}
                    >
                      <span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className={`text-[13px] leading-snug text-foreground ${item.readAt ? "font-semibold" : "font-bold"}`}>{item.title}</span>
                          {!item.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-neutral-600">{item.body}</span>
                        <span className="mt-1 block text-[11px] text-neutral-400">{formatDistanceToNowStrict(item.createdAt, { addSuffix: true })}</span>
                      </span>
                    </button>
                  </form>
                );
              })}
            </div>
          ))}
          {!items.length && (
            <div className="px-6 py-12 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#ECF1FF]"><CheckCheck className="size-5 text-brand" /></span>
              <p className="mt-3 text-sm font-semibold text-foreground">You&apos;re all caught up</p>
              <p className="mt-0.5 text-xs text-neutral-500">New assignments, follow-ups and meetings will show up here.</p>
            </div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
