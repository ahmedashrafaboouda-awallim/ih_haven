import React from "react";
import { Bell } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { useListRecentRegistrationReviews } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const SEEN_AT_KEY = "rahma_recent_reviews_seen_at";

function readSeenAt(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.sessionStorage.getItem(SEEN_AT_KEY);
    if (!raw) return 0;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function writeSeenAt(ts: number) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SEEN_AT_KEY, String(ts));
  } catch {
    // sessionStorage may be unavailable (e.g. private mode); ignore.
  }
}

export default function RecentReviewActivity() {
  const { isRtl } = useLanguage();
  // Poll on the same cadence as the Pending tab banner so the header widget
  // and the banner stay in lock-step.
  const { data: reviews } = useListRecentRegistrationReviews({
    query: { refetchInterval: 15000, refetchIntervalInBackground: false },
  } as any);

  const [open, setOpen] = React.useState(false);
  // Track the "last seen" timestamp in sessionStorage so the unread badge
  // count survives navigations between dashboard pages without persisting
  // across browser sessions (avoids stale state across logins).
  const [seenAt, setSeenAt] = React.useState<number>(() => readSeenAt());

  const items = reviews ?? [];
  const unreadCount = React.useMemo(() => {
    if (items.length === 0) return 0;
    return items.filter((r) => new Date(r.createdAt).getTime() > seenAt).length;
  }, [items, seenAt]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next && items.length > 0) {
      // Mark everything currently visible as seen so the unread badge
      // disappears; it will reappear automatically when newer reviews
      // arrive on the next poll.
      const newest = items.reduce((acc, r) => {
        const t = new Date(r.createdAt).getTime();
        return t > acc ? t : acc;
      }, 0);
      if (newest > seenAt) {
        setSeenAt(newest);
        writeSeenAt(newest);
      }
    }
  };

  const triggerLabel = isRtl ? "نشاط المراجعة الحديث" : "Recent review activity";

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="relative h-8 px-2 gap-1.5 text-xs"
          aria-label={triggerLabel}
          data-testid="recent-reviews-widget-trigger"
        >
          <Bell className="h-4 w-4" />
          <span className="hidden lg:inline">
            {isRtl ? "النشاط" : "Activity"}
          </span>
          {unreadCount > 0 && (
            <span
              className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold flex items-center justify-center"
              data-testid="recent-reviews-widget-badge"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={isRtl ? "start" : "end"}
        className="w-80 p-0"
        data-testid="recent-reviews-widget-popover"
      >
        <div className="px-4 py-3 border-b">
          <div className="text-sm font-semibold text-foreground">
            {triggerLabel}
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {isRtl
              ? "موافقات ورفض الشركاء من المراجعين الآخرين خلال الفترة الأخيرة."
              : "Partner approvals and rejections by other reviewers, refreshed automatically."}
          </p>
        </div>
        <div className="max-h-80 overflow-y-auto">
          {items.length === 0 ? (
            <div
              className="px-4 py-6 text-center text-xs text-muted-foreground"
              data-testid="recent-reviews-widget-empty"
            >
              {isRtl
                ? "لا يوجد نشاط مراجعة حديث."
                : "No recent review activity."}
            </div>
          ) : (
            <ul className="divide-y">
              {items.map((r) => {
                const approved = r.action === "registration_approved";
                const who =
                  r.targetOrganizationName ||
                  r.targetName ||
                  r.targetEmail ||
                  (isRtl ? "شريك" : "a partner");
                const reviewer =
                  r.actorName || (isRtl ? "مراجِع آخر" : "another reviewer");
                // Each row links to the matching audit log entry. The audit
                // page treats `#audit-row-<id>` as a deep link and highlights
                // the row (handled both on initial mount and via a hashchange
                // listener), so this works whether the admin is already on
                // /dashboard/audit (only the hash changes — no reload, the
                // hashchange listener fires) or on any other dashboard page
                // (full nav, then the mount-time effect picks up the hash).
                // The activity log id returned by /users/recent-reviews is
                // the same id used for audit log rows.
                const auditHref = `/dashboard/audit#audit-row-${encodeURIComponent(r.id)}`;
                const ariaLabel = isRtl
                  ? `عرض إدخال سجل التدقيق لـ ${who}`
                  : `View audit log entry for ${who}`;
                return (
                  <li
                    key={r.id}
                    data-testid={`recent-reviews-widget-item-${r.id}`}
                  >
                    <a
                      href={auditHref}
                      aria-label={ariaLabel}
                      onClick={() => setOpen(false)}
                      className="block px-4 py-2.5 text-xs space-y-1 hover:bg-muted focus:bg-muted focus:outline-none"
                      data-testid={`recent-reviews-widget-item-link-${r.id}`}
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant={approved ? "default" : "destructive"}
                          className="text-[10px]"
                        >
                          {approved
                            ? isRtl
                              ? "تمّت الموافقة"
                              : "Approved"
                            : isRtl
                              ? "تمّ الرفض"
                              : "Rejected"}
                        </Badge>
                        <span className="font-medium text-foreground truncate">
                          {who}
                        </span>
                      </div>
                      <div className="text-muted-foreground">
                        {isRtl ? "بواسطة" : "by"}{" "}
                        <span className="text-foreground font-medium">
                          {reviewer}
                        </span>
                        <span className="mx-1">·</span>
                        <span>{new Date(r.createdAt).toLocaleTimeString()}</span>
                      </div>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
