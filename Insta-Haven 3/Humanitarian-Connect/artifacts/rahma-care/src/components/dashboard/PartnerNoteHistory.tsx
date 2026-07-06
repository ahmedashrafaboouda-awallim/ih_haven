import { useState } from "react";
import {
  getListPartnerDocumentReviewerNoteHistoryQueryKey,
  useListPartnerDocumentReviewerNoteHistory,
} from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";

const NOTE_HISTORY_INITIAL_VISIBLE = 5;
const NOTE_HISTORY_PAGE_SIZE = 10;

export function PartnerNoteHistory({
  partnerId,
  isRtl,
  defaultOpen = false,
}: {
  partnerId: string;
  isRtl: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [visibleCount, setVisibleCount] = useState(
    NOTE_HISTORY_INITIAL_VISIBLE,
  );
  const { data, isLoading, isError } =
    useListPartnerDocumentReviewerNoteHistory(partnerId, {
      query: {
        enabled: open,
        queryKey: getListPartnerDocumentReviewerNoteHistoryQueryKey(partnerId),
      },
    });
  const entries = data ?? [];
  const visibleEntries = entries.slice(0, visibleCount);
  const remaining = Math.max(0, entries.length - visibleCount);
  const labelToggle = isRtl
    ? open
      ? "إخفاء سجل تعديلات الملاحظة"
      : "عرض سجل تعديلات الملاحظة"
    : open
      ? "Hide note edit history"
      : "Show note edit history";

  function tokenizeForDiff(text: string): string[] {
    return text.match(/\s+|\S+/g) ?? [];
  }

  function computeWordDiff(
    prev: string,
    next: string,
  ): Array<{ type: "equal" | "removed" | "added"; text: string }> {
    const a = tokenizeForDiff(prev);
    const b = tokenizeForDiff(next);
    const n = a.length;
    const m = b.length;
    const dp: number[][] = Array.from({ length: n + 1 }, () =>
      new Array<number>(m + 1).fill(0),
    );
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] =
          a[i] === b[j]
            ? dp[i + 1][j + 1] + 1
            : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const out: Array<{ type: "equal" | "removed" | "added"; text: string }> =
      [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) {
        out.push({ type: "equal", text: a[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        out.push({ type: "removed", text: a[i] });
        i++;
      } else {
        out.push({ type: "added", text: b[j] });
        j++;
      }
    }
    while (i < n) {
      out.push({ type: "removed", text: a[i++] });
    }
    while (j < m) {
      out.push({ type: "added", text: b[j++] });
    }
    const merged: typeof out = [];
    for (const part of out) {
      const last = merged[merged.length - 1];
      if (last && last.type === part.type) {
        last.text += part.text;
      } else {
        merged.push({ ...part });
      }
    }
    return merged;
  }

  function changeBadge(t: "added" | "edited" | "cleared") {
    const map = isRtl
      ? { added: "أُضيفت", edited: "حُرّرت", cleared: "مُسحت" }
      : { added: "Added", edited: "Edited", cleared: "Cleared" };
    return (
      <Badge variant="outline" className="font-mono text-[10px]">
        {map[t]}
      </Badge>
    );
  }

  return (
    <details
      className="text-xs text-muted-foreground"
      open={open}
      onToggle={(e) => {
        const nextOpen = (e.target as HTMLDetailsElement).open;
        setOpen(nextOpen);
        if (!nextOpen) setVisibleCount(NOTE_HISTORY_INITIAL_VISIBLE);
      }}
      data-testid={`note-history-${partnerId}`}
    >
      <summary
        className="cursor-pointer select-none"
        data-testid={`note-history-toggle-${partnerId}`}
      >
        {labelToggle}
        {entries.length > 0 && (
          <span className="ms-1">({entries.length})</span>
        )}
      </summary>
      <div className="mt-1 ms-3">
        {isLoading && (
          <div data-testid={`note-history-loading-${partnerId}`}>
            {isRtl ? "جارٍ التحميل…" : "Loading…"}
          </div>
        )}
        {isError && (
          <div
            className="text-destructive"
            data-testid={`note-history-error-${partnerId}`}
          >
            {isRtl ? "تعذّر تحميل السجل." : "Could not load history."}
          </div>
        )}
        {!isLoading && !isError && entries.length === 0 && (
          <div data-testid={`note-history-empty-${partnerId}`}>
            {isRtl
              ? "لا توجد تعديلات للملاحظة بعد."
              : "No note edits yet."}
          </div>
        )}
        {!isLoading && entries.length > 0 && (
          <>
            <ul
              className="space-y-2"
              data-testid={`note-history-list-${partnerId}`}
            >
              {visibleEntries.map((e) => (
                <li
                  key={e.id}
                  className="border-s ps-2"
                  data-testid={`note-history-entry-${e.id}`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {changeBadge(e.changeType)}
                    <span className="font-medium text-foreground">
                      {e.actorName ?? (isRtl ? "مراجِع" : "reviewer")}
                    </span>
                    {e.actorIsActive === false && (
                      <span data-testid={`note-history-actor-inactive-${e.id}`}>
                        ({isRtl ? "غير نشط" : "inactive"})
                      </span>
                    )}
                    <span className="font-mono text-[11px]">
                      {new Date(e.editedAt).toLocaleString()}
                    </span>
                  </div>
                  {e.changeType === "edited" &&
                    (e.previousNote || e.newNote) && (
                      <div
                        className="mt-0.5 whitespace-pre-wrap break-words text-foreground"
                        data-testid={`note-history-diff-${e.id}`}
                      >
                        {computeWordDiff(
                          e.previousNote ?? "",
                          e.newNote ?? "",
                        ).map((part, idx) => {
                          if (part.type === "equal") {
                            return <span key={idx}>{part.text}</span>;
                          }
                          if (part.type === "added") {
                            return (
                              <span
                                key={idx}
                                className="bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-200"
                                data-testid={`note-history-diff-added-${e.id}`}
                              >
                                {part.text}
                              </span>
                            );
                          }
                          return (
                            <span
                              key={idx}
                              className="bg-red-100 text-red-900 line-through dark:bg-red-900/40 dark:text-red-200"
                              data-testid={`note-history-diff-removed-${e.id}`}
                            >
                              {part.text}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  {e.changeType === "cleared" && e.previousNote && (
                    <div
                      className="mt-0.5 whitespace-pre-wrap break-words line-through opacity-70"
                      data-testid={`note-history-prev-${e.id}`}
                    >
                      {e.previousNote}
                    </div>
                  )}
                  {e.changeType === "added" && e.newNote && (
                    <div
                      className="mt-0.5 whitespace-pre-wrap break-words text-foreground"
                      data-testid={`note-history-new-${e.id}`}
                    >
                      {e.newNote}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {(remaining > 0 ||
              visibleCount > NOTE_HISTORY_INITIAL_VISIBLE) && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {remaining > 0 && (
                  <button
                    type="button"
                    className="text-xs font-medium text-primary underline hover:no-underline"
                    onClick={() =>
                      setVisibleCount((c) => c + NOTE_HISTORY_PAGE_SIZE)
                    }
                    data-testid={`note-history-show-more-${partnerId}`}
                  >
                    {isRtl
                      ? `عرض المزيد (${remaining})`
                      : `Show more (${remaining})`}
                  </button>
                )}
                {visibleCount > NOTE_HISTORY_INITIAL_VISIBLE && (
                  <button
                    type="button"
                    className="text-xs font-medium text-muted-foreground underline hover:no-underline"
                    onClick={() =>
                      setVisibleCount(NOTE_HISTORY_INITIAL_VISIBLE)
                    }
                    data-testid={`note-history-show-less-${partnerId}`}
                  >
                    {isRtl ? "عرض أقل" : "Show less"}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </details>
  );
}

export default PartnerNoteHistory;
