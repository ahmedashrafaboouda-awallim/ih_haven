import { useCallback, useEffect, useState } from "react";
import { useCreateCase } from "@workspace/api-client-react";
import {
  caseSubmissionQueue,
  type CaseSubmissionPayload,
  type QueuedItem,
} from "@/lib/offline-queue";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/lib/i18n";

interface UseOfflineCaseQueueResult {
  items: QueuedItem<CaseSubmissionPayload>[];
  isDraining: boolean;
  isOnline: boolean;
  /** Manually attempt to drain the queue (e.g. user clicks "Retry now"). */
  drain: () => Promise<void>;
}

// React surface over the case-submission queue singleton.
// Mirrors queue contents into state and auto-drains on the `online` event
// + on mount. The drain lock lives on the queue singleton, so mounting
// this hook in multiple components is safe.
export function useOfflineCaseQueue(): UseOfflineCaseQueueResult {
  const [items, setItems] = useState<QueuedItem<CaseSubmissionPayload>[]>([]);
  const [isDraining, setIsDraining] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const createCase = useCreateCase();
  const { toast } = useToast();
  const { isRtl } = useLanguage();

  const refresh = useCallback(async () => {
    const all = await caseSubmissionQueue.peekAll();
    setItems(all);
  }, []);

  const drain = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    setIsDraining(true);
    try {
      await caseSubmissionQueue.drainWith(async (item) => {
        const result = await createCase.mutateAsync({ data: item.payload });
        toast({
          title: isRtl ? "تَمَّ إِرسال طَلَب مَحفوظ" : "Saved request submitted",
          description:
            (isRtl ? "رَمز الحالة: " : "Case code: ") + (result?.caseId ?? "—"),
        });
      });
    } finally {
      setIsDraining(false);
    }
  }, [createCase, toast, isRtl]);

  useEffect(() => {
    void refresh();
    const unsub = caseSubmissionQueue.subscribe(() => {
      void refresh();
    });
    const onOnline = () => {
      setIsOnline(true);
      void drain();
    };
    const onOffline = () => setIsOnline(false);
    if (typeof window !== "undefined") {
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
    }
    if (typeof navigator !== "undefined" && navigator.onLine) {
      void drain();
    }
    return () => {
      unsub();
      if (typeof window !== "undefined") {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      }
    };
    // drain/refresh are intentionally omitted; re-subscribing the
    // online/offline listeners on every render would leak handlers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { items, isDraining, isOnline, drain };
}
