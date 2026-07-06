import { useEffect, useState } from "react";
import { ShieldAlert, Trash2, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

const apiBase = (() => {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${base}/api`;
})();

interface DsarRow {
  id: string;
  kind: string;
  status: string;
  requestedAt: string;
  resolvedAt: string | null;
  graceUntil: string | null;
  downloadAvailable: boolean;
  downloadExpiresAt: string | null;
  notes: string | null;
}

export default function DsarAdmin() {
  const { isRtl } = useLanguage();
  const { toast } = useToast();
  const [rows, setRows] = useState<DsarRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    try {
      const r = await fetch(`${apiBase}/privacy/admin/dsar`, { credentials: "include" });
      if (r.status === 401 || r.status === 403) {
        toast({
          title: isRtl ? "غَير مَأذون" : "Unauthorized",
          variant: "destructive",
        });
        setLoading(false);
        return;
      }
      if (r.ok) {
        const j = await r.json();
        setRows(j.requests ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const act = async (id: string, action: "force_resolve" | "cancel") => {
    setBusy(id);
    try {
      const r = await fetch(`${apiBase}/privacy/admin/dsar/${id}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (r.ok) {
        toast({ title: isRtl ? "تَمّ" : "Done" });
        await load();
      } else {
        const j = await r.json().catch(() => ({}));
        toast({
          title: isRtl ? "فَشَل التَنفيذ" : "Action failed",
          description: j.error,
          variant: "destructive",
        });
      }
    } finally {
      setBusy(null);
    }
  };

  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "—");

  const pending = rows.filter((r) => r.status === "scheduled_delete");
  const completed = rows.filter((r) => r.status === "completed");
  const failed = rows.filter((r) => r.status === "failed");

  return (
    <div className="container max-w-5xl mx-auto px-4 py-12" dir={isRtl ? "rtl" : "ltr"}>
      <div className="flex items-center gap-3 mb-2">
        <ShieldAlert className="h-8 w-8 text-amber-600" />
        <h1 className="text-display-2 text-balance">
          {isRtl ? "إِدارة طَلَبات الخُصوصيّة" : "DSAR Admin Queue"}
        </h1>
      </div>
      <p className="text-muted-foreground mb-8">
        {isRtl
          ? "السُوبَر أَدمِن فَقَط. الحَذف نِهائي وَلا يُمكِن التَراجُع عَنه."
          : "Super admins only. Hard deletions cannot be undone."}
      </p>

      <SummaryCards
        pending={pending.length}
        completed={completed.length}
        failed={failed.length}
        isRtl={isRtl}
      />

      {loading ? (
        <div className="text-muted-foreground mt-8">{isRtl ? "جارِ التَحميل…" : "Loading…"}</div>
      ) : rows.length === 0 ? (
        <div className="rounded border border-dashed border-border p-12 text-center text-muted-foreground mt-8">
          {isRtl ? "لا تُوجَد طَلَبات." : "No requests."}
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-card overflow-hidden mt-8">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs">
              <tr>
                <th className="text-start px-3 py-2">User</th>
                <th className="text-start px-3 py-2">Kind</th>
                <th className="text-start px-3 py-2">Status</th>
                <th className="text-start px-3 py-2">Requested</th>
                <th className="text-start px-3 py-2">Grace until</th>
                <th className="text-start px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border" data-testid={`dsar-admin-${r.id}`}>
                  <td className="px-3 py-2 font-mono text-xs">{r.id.slice(0, 8)}</td>
                  <td className="px-3 py-2">{r.kind}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block rounded px-2 py-0.5 text-xs ${
                        r.status === "completed"
                          ? "bg-emerald-100 text-emerald-700"
                          : r.status === "failed"
                            ? "bg-rose-100 text-rose-700"
                            : r.status === "scheduled_delete"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-muted"
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{fmt(r.requestedAt)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{fmt(r.graceUntil)}</td>
                  <td className="px-3 py-2">
                    {r.status === "scheduled_delete" && (
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => act(r.id, "force_resolve")}
                          disabled={busy === r.id}
                          data-testid={`force-${r.id}`}
                        >
                          <Trash2 className="h-3 w-3 me-1" />
                          {isRtl ? "نَفِّذ الآن" : "Force"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => act(r.id, "cancel")}
                          disabled={busy === r.id}
                          data-testid={`cancel-${r.id}`}
                        >
                          <X className="h-3 w-3 me-1" />
                          {isRtl ? "أَلغِ" : "Cancel"}
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SummaryCards({
  pending,
  completed,
  failed,
  isRtl,
}: {
  pending: number;
  completed: number;
  failed: number;
  isRtl: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <Stat
        label={isRtl ? "بِاِنتِظار" : "Pending"}
        value={pending}
        accent="text-amber-700 bg-amber-50 border-amber-200"
      />
      <Stat
        label={isRtl ? "مُكتَمِلة" : "Completed"}
        value={completed}
        accent="text-emerald-700 bg-emerald-50 border-emerald-200"
      />
      <Stat
        label={isRtl ? "فاشِلة" : "Failed"}
        value={failed}
        accent="text-rose-700 bg-rose-50 border-rose-200"
      />
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: string;
}) {
  return (
    <div className={`rounded-lg border p-4 ${accent}`}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs uppercase tracking-wide opacity-80">{label}</div>
    </div>
  );
}
