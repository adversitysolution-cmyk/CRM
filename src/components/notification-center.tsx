import { Bell, CheckCheck } from "lucide-react";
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
import { Button } from "@/components/ui/button";
export async function NotificationCenter({
  userId,
  home = "/dashboard",
}: {
  userId: string;
  home?: string;
}) {
  const { items, unread } = await getNotifications(userId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label="Notifications"
          className="relative flex size-8 items-center justify-center rounded-lg border border-[#D8D5CD] bg-white text-neutral-700 hover:bg-[#F2EFE9]"
        >
          <Bell className="size-4" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[360px] overflow-hidden rounded-2xl border-[#E2DFD8] bg-white p-0 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#ECE9E2] p-4">
          <div>
            <p className="text-sm font-bold text-neutral-900">Notifications</p>
            <p className="text-[10px] text-neutral-500">{unread} unread</p>
          </div>
          {unread > 0 && (
            <form action={markAllNotificationsRead}>
              <Button
                type="submit"
                variant="ghost"
                pendingText="Marking…"
                className="h-7 gap-1 px-2 text-[10px] font-semibold text-neutral-600"
              >
                <CheckCheck className="size-3" />
                Mark all read
              </Button>
            </form>
          )}
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {items.map((item) => (
            <form
              key={item.id}
              action={markNotificationRead.bind(
                null,
                item.id,
                item.href || home,
              )}
            >
              <Button
                type="submit"
                variant="ghost"
                className={`h-auto w-full justify-start rounded-none border-b border-[#F0EDE6] p-4 text-left whitespace-normal hover:bg-[#FAF8F5] ${item.readAt ? "opacity-65" : ""}`}
              >
                <div className="flex gap-2">
                  <span
                    className={`mt-1 size-2 shrink-0 rounded-full ${item.priority === "CRITICAL" ? "bg-rose-600" : item.priority === "IMPORTANT" ? "bg-amber-500" : "bg-sky-500"}`}
                  />
                  <div>
                    <p className="text-xs font-bold text-neutral-900">
                      {item.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-4 text-neutral-600">
                      {item.body}
                    </p>
                    <p className="mt-1 text-[9px] text-neutral-400">
                      {item.createdAt.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>
              </Button>
            </form>
          ))}
          {!items.length && (
            <p className="p-8 text-center text-xs text-neutral-500">
              You&apos;re all caught up.
            </p>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
