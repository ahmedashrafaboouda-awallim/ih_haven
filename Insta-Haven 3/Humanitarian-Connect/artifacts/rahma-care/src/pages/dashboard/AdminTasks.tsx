import { useEffect, useState } from "react";
import {
  Plus, X, Send, AlertCircle, ArrowUp, Minus, ArrowDown, Flame,
  Loader2, CheckCircle2, Circle, RotateCcw, Trash2, MessageSquare,
  LayoutGrid, List, Activity, Filter, Calendar,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useLanguage } from "@/lib/i18n";

/**
 * AdminTasks — RahmaCare internal task & communication system.
 * Kanban / list / activity views over /api/tasks (staff-only, tasks:read/write).
 * Threaded comments + an immutable activity log per task. Bilingual (RTL/LTR),
 * shadcn tokens, plain fetch with the Bearer token (matching the codebase).
 */

// ── Auth-aware fetch (Bearer token from localStorage, like the rest of the app) ─
async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("rahma_token");
  const res = await fetch(path, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try { const d = await res.json(); message = d.message || d.error || message; } catch { /* noop */ }
    throw new Error(message);
  }
  return res.status === 204 ? (null as T) : res.json();
}

// ── Types ─────────────────────────────────────────────────────────────────────
type TaskStatus = "backlog" | "todo" | "in_progress" | "review" | "done" | "cancelled";
type TaskPriority = "urgent" | "high" | "medium" | "low";

interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  category: string;
  assignee: string;
  createdByName: string;
  dueDate: string | null;
  tags: string[];
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
}
interface Comment { id: string; taskId: string; author: string; body: string; createdAt: string; }
interface ActivityItem { id: string; taskId: string; taskTitle: string; actor: string; action: string; fromValue: string; toValue: string; createdAt: string; }

// ── Config ────────────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<TaskStatus, { ar: string; en: string; color: string; bg: string; icon: typeof Circle }> = {
  backlog:     { ar: "متراكم", en: "Backlog",     color: "text-muted-foreground", bg: "bg-muted",         icon: Circle },
  todo:        { ar: "مجدول", en: "To do",        color: "text-sky-500",          bg: "bg-sky-500/10",     icon: Circle },
  in_progress: { ar: "جارٍ العمل", en: "In progress", color: "text-amber-500",   bg: "bg-amber-500/10",   icon: Loader2 },
  review:      { ar: "مراجعة", en: "Review",       color: "text-violet-500",       bg: "bg-violet-500/10",  icon: RotateCcw },
  done:        { ar: "منجز", en: "Done",           color: "text-emerald-500",      bg: "bg-emerald-500/10", icon: CheckCircle2 },
  cancelled:   { ar: "ملغى", en: "Cancelled",      color: "text-rose-500",         bg: "bg-rose-500/10",    icon: X },
};
const PRIORITY_CONFIG: Record<TaskPriority, { ar: string; en: string; color: string; icon: typeof Circle }> = {
  urgent: { ar: "عاجل", en: "Urgent",   color: "text-red-500",          icon: Flame },
  high:   { ar: "عالية", en: "High",    color: "text-orange-500",       icon: ArrowUp },
  medium: { ar: "متوسطة", en: "Medium", color: "text-yellow-600",       icon: Minus },
  low:    { ar: "منخفضة", en: "Low",    color: "text-muted-foreground", icon: ArrowDown },
};
const CATEGORIES = ["general", "field", "logistics", "finance", "media", "partners"];
const STATUSES = Object.keys(STATUS_CONFIG) as TaskStatus[];
const PRIORITIES = Object.keys(PRIORITY_CONFIG) as TaskPriority[];
const BOARD: TaskStatus[] = ["todo", "in_progress", "review", "done", "backlog"];
const FLOW: TaskStatus[] = ["backlog", "todo", "in_progress", "review", "done"];
function nextStatus(s: TaskStatus): TaskStatus { const i = FLOW.indexOf(s); return i === -1 || i >= FLOW.length - 1 ? s : (FLOW[i + 1] as TaskStatus); }

function relTime(dateStr: string, isRtl: boolean): string {
  const m = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (m < 1) return isRtl ? "الآن" : "now";
  if (m < 60) return isRtl ? `منذ ${m} د` : `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return isRtl ? `منذ ${h} س` : `${h}h ago`;
  const d = Math.floor(h / 24);
  return isRtl ? `منذ ${d} يوم` : `${d}d ago`;
}
function activityLabel(a: ActivityItem, isRtl: boolean): string {
  const L = (ar: string, en: string) => (isRtl ? ar : en);
  switch (a.action) {
    case "created": return L("أنشأ المهمة", "created the task");
    case "status_changed": { const s = STATUS_CONFIG[a.toValue as TaskStatus]; return L(`غيّر الحالة إلى: ${s ? s.ar : a.toValue}`, `moved to ${s ? s.en : a.toValue}`); }
    case "priority_changed": { const p = PRIORITY_CONFIG[a.toValue as TaskPriority]; return L(`غيّر الأولوية: ${p ? p.ar : a.toValue}`, `priority → ${p ? p.en : a.toValue}`); }
    case "assigned": return a.toValue ? L(`كلّف إلى ${a.toValue}`, `assigned to ${a.toValue}`) : L("أزال التكليف", "unassigned");
    case "commented": return L(`علّق: ${a.toValue.slice(0, 60)}`, `commented: ${a.toValue.slice(0, 60)}`);
    default: return a.action;
  }
}

function initials(name: string): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter((w) => w.replace(/\./g, "").length > 1);
  return (parts.length ? parts : name.trim().split(/\s+/)).slice(0, 2).map((w) => w.charAt(0)).join("");
}
function Avatar({ name, index = 0 }: { name: string; index?: number }) {
  const tone = index % 2 === 0 ? "bg-primary/15 text-primary" : "bg-emerald-500/15 text-emerald-600";
  return <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${name ? tone : "bg-muted text-muted-foreground"}`}>{initials(name)}</span>;
}

const inputCls = "w-full h-10 px-3 rounded-lg bg-background border border-input text-[13px] text-foreground outline-none focus:border-primary/50 transition-colors";

// ── Create modal ──────────────────────────────────────────────────────────────
function CreateTaskModal({ assignees, isRtl, onClose, onCreated }: { assignees: string[]; isRtl: boolean; onClose: () => void; onCreated: (t: Task) => void; }) {
  const L = (ar: string, en: string) => (isRtl ? ar : en);
  const [f, setF] = useState({ title: "", description: "", priority: "medium" as TaskPriority, status: "todo" as TaskStatus, category: "general", assignee: "", dueDate: "", tags: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  async function submit() {
    if (f.title.trim().length < 2) { setError(L("العنوان مطلوب", "Title is required")); return; }
    setSaving(true); setError(null);
    try {
      const { task } = await apiFetch<{ task: Task }>("/api/tasks", {
        method: "POST",
        body: JSON.stringify({ title: f.title.trim(), description: f.description.trim(), priority: f.priority, status: f.status, category: f.category, assignee: f.assignee, dueDate: f.dueDate || null, tags: f.tags.split(",").map((s) => s.trim()).filter(Boolean) }),
      });
      onCreated(task);
    } catch (e) { setError(e instanceof Error ? e.message : L("تعذّر الإنشاء", "Failed")); setSaving(false); }
  }
  const label = (s: string) => <span className="block text-[12px] font-semibold text-muted-foreground mb-1.5">{s}</span>;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={onClose}>
      <div className="w-full max-w-lg rounded-xl bg-card border shadow-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b sticky top-0 bg-card">
          <h3 className="text-[15px] font-bold text-foreground">{L("مهمة جديدة", "New task")}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-4">
          {error && <div className="rounded-lg px-3 py-2 bg-rose-500/10 border border-rose-500/30 text-rose-600 text-[12.5px] flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}
          <label className="block">{label(L("العنوان", "Title"))}<input autoFocus value={f.title} onChange={(e) => set("title", e.target.value)} className={inputCls} placeholder={L("ما الذي يجب إنجازه؟", "What needs doing?")} /></label>
          <label className="block">{label(L("الوصف", "Description"))}<textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={3} className={`${inputCls} h-auto py-2 resize-none`} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">{label(L("الأولوية", "Priority"))}<select value={f.priority} onChange={(e) => set("priority", e.target.value)} className={inputCls}>{PRIORITIES.map((p) => <option key={p} value={p}>{L(PRIORITY_CONFIG[p].ar, PRIORITY_CONFIG[p].en)}</option>)}</select></label>
            <label className="block">{label(L("الحالة", "Status"))}<select value={f.status} onChange={(e) => set("status", e.target.value)} className={inputCls}>{STATUSES.map((s) => <option key={s} value={s}>{L(STATUS_CONFIG[s].ar, STATUS_CONFIG[s].en)}</option>)}</select></label>
            <label className="block">{label(L("المسؤول", "Assignee"))}<input list="rc-assignees" value={f.assignee} onChange={(e) => set("assignee", e.target.value)} className={inputCls} /><datalist id="rc-assignees">{assignees.map((a) => <option key={a} value={a} />)}</datalist></label>
            <label className="block">{label(L("التصنيف", "Category"))}<select value={f.category} onChange={(e) => set("category", e.target.value)} className={inputCls}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
            <label className="block">{label(L("تاريخ الاستحقاق", "Due date"))}<input type="date" value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} className={inputCls} /></label>
            <label className="block">{label(L("وسوم (بفاصلة)", "Tags (comma)"))}<input value={f.tags} onChange={(e) => set("tags", e.target.value)} className={inputCls} /></label>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t sticky bottom-0 bg-card">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg bg-muted text-muted-foreground text-[13px] font-semibold hover:text-foreground">{L("إلغاء", "Cancel")}</button>
          <button type="button" onClick={submit} disabled={saving} className="h-9 px-5 rounded-lg bg-primary text-primary-foreground text-[13px] font-bold hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-2">{saving && <Loader2 className="w-4 h-4 animate-spin" />}{L("إنشاء", "Create")}</button>
        </div>
      </div>
    </div>
  );
}

// ── Detail panel ──────────────────────────────────────────────────────────────
function TaskDetailPanel({ task, isRtl, assignees, onClose, onUpdated, onDeleted }: { task: Task; isRtl: boolean; assignees: string[]; onClose: () => void; onUpdated: (t: Task) => void; onDeleted: (id: string) => void; }) {
  const L = (ar: string, en: string) => (isRtl ? ar : en);
  const [comments, setComments] = useState<Comment[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch<{ comments: Comment[]; activity: ActivityItem[] }>(`/api/tasks/${task.id}/comments`)
      .then((d) => { if (!cancelled) { setComments(d.comments); setActivity(d.activity); } })
      .catch(() => { /* keep empty */ })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [task.id]);

  async function patch(body: Partial<Pick<Task, "status" | "priority" | "assignee">>) {
    try { const { task: u } = await apiFetch<{ task: Task }>(`/api/tasks/${task.id}`, { method: "PATCH", body: JSON.stringify(body) }); onUpdated(u); } catch { /* noop */ }
  }
  async function postComment() {
    if (draft.trim().length < 1) return;
    setPosting(true);
    try { const { comment } = await apiFetch<{ comment: Comment }>(`/api/tasks/${task.id}/comments`, { method: "POST", body: JSON.stringify({ body: draft.trim() }) }); setComments((p) => [...p, comment]); setDraft(""); onUpdated({ ...task, commentCount: task.commentCount + 1 }); } catch { /* noop */ } finally { setPosting(false); }
  }
  const sc = STATUS_CONFIG[task.status];
  const flabel = (s: string) => <span className="block text-[12px] font-semibold text-muted-foreground mb-1.5">{s}</span>;

  return (
    <div className="fixed inset-0 z-50 flex justify-start bg-black/50" onClick={onClose}>
      <div className="w-full max-w-xl h-full bg-card border-e shadow-lg overflow-y-auto flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b sticky top-0 bg-card z-10">
          <div className="min-w-0">
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${sc.bg} ${sc.color}`}>{L(sc.ar, sc.en)}</span>
            <h3 className="text-[16px] font-bold text-foreground leading-snug mt-1">{task.title}</h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button" onClick={() => { if (window.confirm(L("حذف هذه المهمة نهائيًا؟", "Delete this task permanently?"))) onDeleted(task.id); }} className="p-2 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"><Trash2 className="w-4 h-4" /></button>
            <button type="button" onClick={onClose} className="p-2 rounded-lg text-muted-foreground hover:bg-muted"><X className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="p-5 space-y-4 border-b">
          {task.description && <p className="text-[13px] text-muted-foreground leading-relaxed whitespace-pre-wrap">{task.description}</p>}
          <div className="grid grid-cols-2 gap-3">
            <label className="block">{flabel(L("الحالة", "Status"))}<select value={task.status} onChange={(e) => patch({ status: e.target.value as TaskStatus })} className={inputCls}>{STATUSES.map((s) => <option key={s} value={s}>{L(STATUS_CONFIG[s].ar, STATUS_CONFIG[s].en)}</option>)}</select></label>
            <label className="block">{flabel(L("الأولوية", "Priority"))}<select value={task.priority} onChange={(e) => patch({ priority: e.target.value as TaskPriority })} className={inputCls}>{PRIORITIES.map((p) => <option key={p} value={p}>{L(PRIORITY_CONFIG[p].ar, PRIORITY_CONFIG[p].en)}</option>)}</select></label>
            <label className="block">{flabel(L("المسؤول", "Assignee"))}<input list="rc-assignees-d" defaultValue={task.assignee} onBlur={(e) => e.target.value !== task.assignee && patch({ assignee: e.target.value })} className={inputCls} /><datalist id="rc-assignees-d">{assignees.map((a) => <option key={a} value={a} />)}</datalist></label>
            <div>{flabel(L("الموعد", "Due"))}<div className="h-10 px-3 rounded-lg bg-muted border border-input text-[13px] text-muted-foreground flex items-center">{task.dueDate ? new Date(task.dueDate).toLocaleDateString(isRtl ? "ar-EG" : "en-US") : "—"}</div></div>
          </div>
          {task.tags.length > 0 && <div className="flex flex-wrap gap-1.5">{task.tags.map((t) => <span key={t} className="rounded-full px-2.5 py-0.5 bg-muted text-[11px] text-muted-foreground">{t}</span>)}</div>}
        </div>
        <div className="flex-1 p-5 space-y-4">
          <div className="flex items-center gap-2 text-[12px] font-bold text-muted-foreground"><MessageSquare className="w-3.5 h-3.5" /> {L("النقاش", "Discussion")} ({comments.length})</div>
          {loading ? <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 text-primary animate-spin" /></div>
            : comments.length === 0 ? <p className="text-[12.5px] text-muted-foreground/70 text-center py-4">{L("لا نقاش بعد — ابدأه.", "No discussion yet — start it.")}</p>
            : <div className="space-y-3">{comments.map((c, i) => (
                <div key={c.id} className="flex items-start gap-2.5">
                  <Avatar name={c.author} index={i} />
                  <div className="flex-1 min-w-0 rounded-lg bg-muted px-3 py-2">
                    <div className="flex items-center gap-2"><span className="text-[12.5px] font-semibold text-foreground">{c.author}</span><span className="text-[10.5px] text-muted-foreground">{relTime(c.createdAt, isRtl)}</span></div>
                    <p className="text-[13px] text-foreground/80 mt-0.5 whitespace-pre-wrap leading-relaxed">{c.body}</p>
                  </div>
                </div>))}</div>}
          {activity.length > 0 && <div className="pt-3 mt-3 border-t space-y-2">
            <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground/70 uppercase"><Activity className="w-3 h-3" /> {L("السجلّ", "Log")}</div>
            {activity.map((a) => <div key={a.id} className="flex items-center gap-2 text-[11.5px] text-muted-foreground"><span className="font-semibold text-foreground/70">{a.actor}</span><span>{activityLabel(a, isRtl)}</span><span className="ms-auto shrink-0 text-muted-foreground/60">{relTime(a.createdAt, isRtl)}</span></div>)}
          </div>}
        </div>
        <div className="p-4 border-t sticky bottom-0 bg-card">
          <div className="flex items-end gap-2">
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={1} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) postComment(); }} placeholder={L("اكتب تعليقًا…", "Write a comment…")} className="flex-1 px-3 py-2.5 rounded-lg bg-background border border-input text-[13px] text-foreground outline-none focus:border-primary/50 resize-none max-h-32" />
            <button type="button" onClick={postComment} disabled={posting || !draft.trim()} className="h-11 w-11 shrink-0 rounded-lg bg-primary text-primary-foreground grid place-items-center hover:opacity-90 disabled:opacity-50">{posting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 rtl:-scale-x-100" />}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Card ──────────────────────────────────────────────────────────────────────
function TaskCard({ task, index, isRtl, onOpen, onAdvance, onDelete }: { task: Task; index: number; isRtl: boolean; onOpen: () => void; onAdvance: () => void; onDelete: () => void; }) {
  const L = (ar: string, en: string) => (isRtl ? ar : en);
  const pc = PRIORITY_CONFIG[task.priority]; const PIcon = pc.icon;
  const canAdvance = task.status !== nextStatus(task.status);
  const overdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== "done";
  return (
    <div className="group rounded-lg bg-card border p-3 hover:border-primary/40 transition-colors">
      <button type="button" onClick={onOpen} className="block w-full text-start">
        <div className="flex items-start justify-between gap-2">
          <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${pc.color}`}><PIcon className="w-3 h-3" /> {L(pc.ar, pc.en)}</span>
          {task.assignee && <Avatar name={task.assignee} index={index} />}
        </div>
        <div className="mt-2 text-[13.5px] font-semibold text-foreground leading-snug line-clamp-2">{task.title}</div>
        {task.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{task.tags.slice(0, 3).map((t) => <span key={t} className="rounded px-1.5 py-0.5 bg-muted text-[10px] text-muted-foreground">{t}</span>)}</div>}
        <div className="mt-2.5 flex items-center gap-3 text-[11px] text-muted-foreground">
          {task.commentCount > 0 && <span className="inline-flex items-center gap-1"><MessageSquare className="w-3 h-3" />{task.commentCount}</span>}
          {task.dueDate && <span className={`inline-flex items-center gap-1 ${overdue ? "text-rose-500 font-semibold" : ""}`}><Calendar className="w-3 h-3" />{new Date(task.dueDate).toLocaleDateString(isRtl ? "ar-EG" : "en-US")}</span>}
        </div>
      </button>
      <div className="mt-2.5 flex items-center gap-1 pt-2.5 border-t">
        {canAdvance && <button type="button" onClick={onAdvance} className="flex-1 h-7 rounded-md bg-muted hover:bg-primary/10 text-[11.5px] font-semibold text-muted-foreground hover:text-primary transition-colors">{L("نقل إلى", "Move to")} {L(STATUS_CONFIG[nextStatus(task.status)].ar, STATUS_CONFIG[nextStatus(task.status)].en)} {isRtl ? "←" : "→"}</button>}
        <button type="button" onClick={onDelete} className="p-1.5 rounded-md text-muted-foreground/50 hover:text-rose-500 hover:bg-rose-500/10 transition-colors opacity-0 group-hover:opacity-100"><Trash2 className="w-3.5 h-3.5" /></button>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
type View = "kanban" | "list" | "activity";

export default function AdminTasks() {
  const { isRtl } = useLanguage();
  const L = (ar: string, en: string) => (isRtl ? ar : en);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [feed, setFeed] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("kanban");
  const [fAssignee, setFAssignee] = useState("");
  const [fPriority, setFPriority] = useState("");
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  async function load() {
    try { setError(null); const d = await apiFetch<{ tasks: Task[]; assignees: string[] }>("/api/tasks"); setTasks(d.tasks); setAssignees(d.assignees); }
    catch (e) { setError(e instanceof Error ? e.message : L("تعذّر التحميل", "Failed to load")); }
    finally { setLoading(false); }
  }
  async function loadFeed() { try { const d = await apiFetch<{ feed: ActivityItem[] }>("/api/tasks/activity"); setFeed(d.feed); } catch { /* silent */ } }
  useEffect(() => { void load(); void loadFeed(); }, []);

  async function advance(task: Task) {
    const to = nextStatus(task.status); if (to === task.status) return;
    setTasks((p) => p.map((t) => (t.id === task.id ? { ...t, status: to } : t)));
    try { await apiFetch(`/api/tasks/${task.id}`, { method: "PATCH", body: JSON.stringify({ status: to }) }); void loadFeed(); } catch { void load(); }
  }
  async function remove(id: string) {
    setTasks((p) => p.filter((t) => t.id !== id)); if (selectedId === id) setSelectedId(null);
    try { await apiFetch(`/api/tasks/${id}`, { method: "DELETE" }); } catch { void load(); }
  }
  const filtered = tasks.filter((t) => (!fAssignee || t.assignee === fAssignee) && (!fPriority || t.priority === fPriority));
  const selected = tasks.find((t) => t.id === selectedId) ?? null;
  const aIdx = (name: string) => { const i = assignees.indexOf(name); return i === -1 ? 0 : i; };

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex-1 min-w-[180px]">
            <h1 className="text-2xl font-bold text-foreground">{L("المهام والتواصل", "Tasks & Communication")}</h1>
            <p className="text-[13px] text-muted-foreground mt-0.5">{tasks.length} {L("مهمة", "tasks")} · {tasks.filter((t) => t.status === "done").length} {L("منجزة", "done")} · {tasks.filter((t) => t.status === "in_progress").length} {L("جارية", "active")}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-muted rounded-lg p-1">
              {([["kanban", LayoutGrid, L("لوحة", "Board")], ["list", List, L("قائمة", "List")], ["activity", Activity, L("النشاط", "Activity")]] as const).map(([v, Icon, lbl]) => (
                <button key={v} type="button" onClick={() => setView(v)} className={`flex items-center gap-1.5 px-3 h-8 rounded-md text-[12.5px] font-medium transition-colors ${view === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}><Icon className="w-3.5 h-3.5" />{lbl}</button>
              ))}
            </div>
            <button type="button" onClick={() => setCreating(true)} className="flex items-center gap-2 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-[13px] font-semibold hover:opacity-90"><Plus className="w-4 h-4" /> {L("مهمة جديدة", "New task")}</button>
          </div>
        </div>

        {error && <div className="rounded-lg px-4 py-3 bg-rose-500/10 border border-rose-500/30 text-rose-600 text-[13px] flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}

        {view !== "activity" && (
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-muted-foreground" />
            <select value={fAssignee} onChange={(e) => setFAssignee(e.target.value)} className="h-8 px-3 rounded-lg bg-muted border-0 text-[12.5px] text-foreground outline-none"><option value="">{L("كل المسؤولين", "All assignees")}</option>{assignees.map((a) => <option key={a} value={a}>{a}</option>)}</select>
            <select value={fPriority} onChange={(e) => setFPriority(e.target.value)} className="h-8 px-3 rounded-lg bg-muted border-0 text-[12.5px] text-foreground outline-none"><option value="">{L("كل الأولويات", "All priorities")}</option>{PRIORITIES.map((p) => <option key={p} value={p}>{L(PRIORITY_CONFIG[p].ar, PRIORITY_CONFIG[p].en)}</option>)}</select>
            {(fAssignee || fPriority) && <button type="button" onClick={() => { setFAssignee(""); setFPriority(""); }} className="h-8 px-3 rounded-lg bg-muted text-muted-foreground hover:text-foreground text-[12px] flex items-center gap-1"><X className="w-3 h-3" /> {L("إلغاء", "Clear")}</button>}
          </div>
        )}

        {loading ? <div className="flex items-center justify-center h-56"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div> : <>
          {view === "kanban" && (
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
              {BOARD.map((status) => { const cfg = STATUS_CONFIG[status]; const Icon = cfg.icon; const col = filtered.filter((t) => t.status === status);
                return (
                  <div key={status} className="space-y-2">
                    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg ${cfg.bg}`}><Icon className={`w-3.5 h-3.5 ${cfg.color} ${status === "in_progress" ? "animate-spin" : ""}`} /><span className={`text-[12.5px] font-bold ${cfg.color}`}>{L(cfg.ar, cfg.en)}</span><span className="ms-auto text-[11px] text-muted-foreground font-mono">{col.length}</span></div>
                    <div className="space-y-2 min-h-[56px]">
                      {col.map((task) => <TaskCard key={task.id} task={task} index={aIdx(task.assignee)} isRtl={isRtl} onOpen={() => setSelectedId(task.id)} onAdvance={() => advance(task)} onDelete={() => remove(task.id)} />)}
                      {col.length === 0 && <div className="rounded-lg border border-dashed h-14 grid place-items-center text-[11px] text-muted-foreground/50">{L("لا مهام", "Empty")}</div>}
                    </div>
                  </div>
                ); })}
            </div>
          )}
          {view === "list" && (
            <div className="rounded-xl bg-card border overflow-hidden">
              <table className="w-full text-[13px]">
                <thead className="bg-muted/40 text-muted-foreground text-[11px] uppercase"><tr>
                  <th className="text-start px-4 py-3 font-semibold">{L("المهمة", "Task")}</th>
                  <th className="text-start px-4 py-3 font-semibold hidden sm:table-cell">{L("الأولوية", "Priority")}</th>
                  <th className="text-start px-4 py-3 font-semibold hidden md:table-cell">{L("المسؤول", "Assignee")}</th>
                  <th className="text-start px-4 py-3 font-semibold hidden lg:table-cell">{L("الموعد", "Due")}</th>
                  <th className="text-start px-4 py-3 font-semibold">{L("الحالة", "Status")}</th>
                </tr></thead>
                <tbody>
                  {filtered.length === 0 && <tr><td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">{L("لا مهام", "No tasks")}</td></tr>}
                  {filtered.map((task) => { const sc = STATUS_CONFIG[task.status]; const pc = PRIORITY_CONFIG[task.priority]; const PIcon = pc.icon; const SIcon = sc.icon; const overdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== "done";
                    return (
                      <tr key={task.id} className="border-t hover:bg-muted/20 cursor-pointer" onClick={() => setSelectedId(task.id)}>
                        <td className="px-4 py-3"><div className="font-semibold text-foreground leading-tight">{task.title}</div>{task.commentCount > 0 && <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground"><MessageSquare className="w-3 h-3" />{task.commentCount}</div>}</td>
                        <td className="px-4 py-3 hidden sm:table-cell"><span className={`inline-flex items-center gap-1 text-[12px] font-semibold ${pc.color}`}><PIcon className="w-3.5 h-3.5" />{L(pc.ar, pc.en)}</span></td>
                        <td className="px-4 py-3 hidden md:table-cell">{task.assignee ? <div className="flex items-center gap-2"><Avatar name={task.assignee} index={aIdx(task.assignee)} /><span className="text-[12px]">{task.assignee}</span></div> : <span className="text-muted-foreground/40">—</span>}</td>
                        <td className="px-4 py-3 hidden lg:table-cell">{task.dueDate ? <span className={`text-[12px] ${overdue ? "text-rose-500 font-semibold" : "text-muted-foreground"}`}>{new Date(task.dueDate).toLocaleDateString(isRtl ? "ar-EG" : "en-US")}</span> : <span className="text-muted-foreground/40">—</span>}</td>
                        <td className="px-4 py-3"><span className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full ${sc.bg} ${sc.color}`}><SIcon className={`w-3 h-3 ${task.status === "in_progress" ? "animate-spin" : ""}`} />{L(sc.ar, sc.en)}</span></td>
                      </tr>
                    ); })}
                </tbody>
              </table>
            </div>
          )}
          {view === "activity" && (
            <div className="rounded-xl bg-card border divide-y overflow-hidden">
              {feed.length === 0 && <div className="py-12 text-center text-muted-foreground">{L("لا نشاط بعد", "No activity yet")}</div>}
              {feed.map((item, i) => (
                <div key={item.id} className="flex items-start gap-3 px-5 py-3.5 hover:bg-muted/20 transition-colors">
                  <Avatar name={item.actor} index={i} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap"><span className="font-semibold text-foreground text-[13px]">{item.actor}</span><span className="text-muted-foreground text-[13px]">{activityLabel(item, isRtl)}</span></div>
                    <button type="button" onClick={() => setSelectedId(item.taskId)} className="text-[12px] text-primary/80 hover:text-primary mt-0.5 truncate block max-w-[260px] text-start">{item.taskTitle}</button>
                  </div>
                  <span className="text-[11.5px] text-muted-foreground/60 shrink-0 mt-0.5">{relTime(item.createdAt, isRtl)}</span>
                </div>
              ))}
            </div>
          )}
        </>}

        {creating && <CreateTaskModal assignees={assignees} isRtl={isRtl} onClose={() => setCreating(false)} onCreated={(task) => { setTasks((p) => [task, ...p]); setAssignees((p) => (task.assignee && !p.includes(task.assignee) ? [...p, task.assignee].sort() : p)); setCreating(false); setSelectedId(task.id); void loadFeed(); }} />}
        {selected && <TaskDetailPanel task={selected} isRtl={isRtl} assignees={assignees} onClose={() => setSelectedId(null)} onUpdated={(u) => { setTasks((p) => p.map((t) => (t.id === u.id ? u : t))); void loadFeed(); }} onDeleted={(id) => remove(id)} />}
      </div>
    </DashboardLayout>
  );
}
