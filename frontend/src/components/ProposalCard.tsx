// הצעה אחת של ה-AI: מה ישתנה, למה, ומה ההחלטה. אותו כרטיס בצ'אט וביומן ההחלטות.
import { useEffect, useRef, useState } from "react";
import type { Proposal, ProposalView } from "../lib/api";
import { DAY_NAMES, fmtDayMonth, fromIso } from "../lib/dates";
import { playSound } from "../lib/sound";
import type { ProposalStore } from "../lib/proposals";
import { IconArrow, IconCheck, IconClose, IconEdit, IconFlag, IconPlus, IconRepeat, IconTrash } from "./icons";
import { Chip } from "./ui";

const TYPES = {
  add: { label: "הוספה", tone: "emerald", Icon: IconPlus },
  update: { label: "שינוי", tone: "brand", Icon: IconEdit },
  delete: { label: "מחיקה", tone: "rose", Icon: IconTrash },
} as const;

export const STATUS: Record<Proposal["status"], { label: string; tone: "emerald" | "brand" | "rose" | "gold" | "slate" }> = {
  pending: { label: "ממתינה לך", tone: "gold" },
  approved: { label: "אושרה", tone: "emerald" },
  edited: { label: "אושרה אחרי תיקון", tone: "brand" },
  rejected: { label: "נדחתה", tone: "rose" },
  blocked: { label: "נחסמה אוטומטית", tone: "slate" },
  superseded: { label: "הוחלפה בהצעה מתוקנת", tone: "slate" },
  expired: { label: "פג תוקף", tone: "slate" },
  undone: { label: "בוטלה", tone: "slate" },
};

const REASONS = ["השעה לא מתאימה", "היום הזה עמוס", "לא צריך את זה"];
const when = (v: ProposalView) => (v.date ? `יום ${DAY_NAMES[fromIso(v.date).getDay()]}, ${fmtDayMonth(fromIso(v.date))}` : "בלי תאריך");

function Side({ label, view, other, tone }: { label: string; view: ProposalView | null; other: ProposalView | null; tone: "old" | "new" }) {
  const changed = (k: keyof ProposalView) => Boolean(view && other && view[k] !== other[k]);
  const mark = (k: keyof ProposalView) => (changed(k) ? (tone === "old" ? "text-danger line-through" : "rounded bg-mint px-1 font-semibold text-teal-deep") : "");
  return (
    <div className={`min-w-0 flex-1 rounded-xl px-3 py-2 ring-1 ${tone === "old" ? "bg-cream/70 ring-line" : "bg-mint-soft ring-mint"}`}>
      <div className="text-[0.65rem] font-medium text-ink-faint">{label}</div>
      {view ? (
        <>
          <div className={`break-words text-sm font-medium ${view.important ? "text-must" : "text-ink"}`}><span className={mark("title")}>{view.title}</span></div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-soft">
            <span className={mark("date")}>{when(view)}</span>
            {(view.time || changed("time")) && <span dir="ltr" className={mark("time")}>{view.time ?? "בלי שעה"}</span>}
            {(view.important || changed("important")) && <span className={mark("important")}>{view.important ? "חובה" : "רגילה"}</span>}
          </div>
        </>
      ) : <div className="text-sm text-ink-faint">{tone === "old" ? "לא קיימת" : "לא תהיה בלוח"}</div>}
    </div>
  );
}

export default function ProposalCard({ proposal: p, store, onRevise, showTime = false }: {
  proposal: Proposal; store: ProposalStore; onRevise: (p: Proposal, reason: string) => void; showTime?: boolean;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "reject" | "delete">("view");
  const [draft, setDraft] = useState<ProposalView | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { label, tone, Icon } = TYPES[p.type];
  const pending = p.status === "pending";
  // הטופס שנפתח בתחתית הכרטיס לא נשאר מוסתר מתחת לשדה הכתיבה
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (mode !== "view") ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [mode]);

  const run = async (fn: () => Promise<string | null>, happy = false) => {
    if (busy) return false;
    setBusy(true); setErr(null);
    const message = await fn();
    setBusy(false); setErr(message);
    if (!message) { setMode("view"); if (happy) playSound("pop", 0.4); }
    return !message;
  };
  const rejectAnd = async (revise: boolean) => {
    const why = reason.trim();
    if (await run(() => store.reject(p, why)) && revise) onRevise(p, why);
  };

  return (
    <article ref={ref} aria-label={`הצעה: ${label}`} className={`pop-in flex flex-col gap-2 rounded-2xl bg-surface p-3 ring-1 transition ${pending ? "shadow-(--shadow-soft) ring-turquoise/60" : "ring-line"} ${["superseded", "blocked", "expired"].includes(p.status) ? "opacity-80" : ""}`}>
      <header className="flex flex-wrap items-center gap-1.5">
        <Chip tone={tone}><Icon size={12} />{label}</Chip>
        <Chip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Chip>
        {p.revises && <Chip><IconRepeat size={12} />הצעה מתוקנת</Chip>}
        {showTime && <span className="ms-auto text-[0.65rem] text-ink-faint" dir="ltr">{p.created.slice(8, 10)}/{p.created.slice(5, 7)} {p.created.slice(11, 16)}</span>}
      </header>

      <div className="flex items-stretch gap-1.5">
        {p.type !== "add" && <Side label="לפני" view={p.before} other={p.type === "delete" ? null : p.after} tone="old" />}
        {p.type !== "add" && <IconArrow size={16} className="shrink-0 self-center text-ink-faint" />}
        <Side label={p.type === "add" ? "משימה חדשה" : "אחרי"} view={p.after} other={p.before} tone="new" />
      </div>
      {p.status === "edited" && p.final && (
        <div className="flex"><Side label="מה שנשמר אחרי התיקון שלך" view={p.final} other={p.after} tone="new" /></div>
      )}

      {p.reason && <p className="text-xs leading-5 text-ink-soft"><b className="font-medium text-ink">למה? </b>{p.reason}</p>}
      {p.warnings.map((w) => <p key={w} className="rounded-xl bg-warning-soft px-3 py-1.5 text-xs text-warning">{w}</p>)}
      {p.blocked_by && <p className="rounded-xl bg-cream px-3 py-1.5 text-xs text-ink-soft">כלל בטיחות עצר את ההצעה: {p.blocked_by}</p>}
      {p.reject_reason && <p className="rounded-xl bg-danger-soft px-3 py-1.5 text-xs text-danger">הסיבה שלך: {p.reject_reason}</p>}
      {err && <p role="alert" className="rounded-xl bg-danger-soft px-3 py-1.5 text-xs text-danger">{err}</p>}

      {pending && mode === "view" && (
        <div className="flex flex-wrap gap-1.5">
          <button disabled={busy} className={p.type === "delete" ? "btn-danger !px-3 !py-1.5 text-xs" : "btn-primary !px-3 !py-1.5 text-xs"}
            onClick={() => (p.type === "delete" ? setMode("delete") : void run(() => store.approve(p), true))}><IconCheck size={14} />אישור</button>
          {p.type !== "delete" && (
            <button disabled={busy} className="btn-soft !px-3 !py-1.5 text-xs" onClick={() => { setDraft(p.after); setMode("edit"); }}><IconEdit size={14} />עריכה</button>
          )}
          <button disabled={busy} className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => setMode("reject")}><IconClose size={14} />דחייה</button>
        </div>
      )}

      {pending && mode === "delete" && (
        <div className="fade-in flex flex-wrap items-center gap-1.5 text-xs text-ink">
          <span className="me-1">למחוק מהלוח?</span>
          <button disabled={busy} className="btn-danger !px-3 !py-1.5 text-xs" onClick={() => void run(() => store.approve(p, undefined, true), true)}>כן, למחוק</button>
          <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => setMode("view")}>חזרה</button>
        </div>
      )}

      {pending && mode === "edit" && draft && (
        <form className="fade-in flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => store.approve(p, draft), true); }}>
          <input autoFocus aria-label="כותרת" className="input !py-1.5" maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <div className="flex flex-wrap items-center gap-1.5">
            <input type="date" required aria-label="תאריך" className="input !w-36 !px-2 !py-1.5 !text-xs" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            <input type="time" aria-label="שעה" className="input !w-28 !px-2 !py-1.5 !text-xs" value={draft.time ?? ""} onChange={(e) => setDraft({ ...draft, time: e.target.value || null })} />
            <button type="button" aria-label="משימת חובה" aria-pressed={draft.important} onClick={() => setDraft({ ...draft, important: !draft.important })}
              className={`rounded-full p-1.5 transition hover:bg-danger-soft ${draft.important ? "text-must" : "text-ink-faint"}`}><IconFlag size={16} fill={draft.important ? "currentColor" : "none"} /></button>
          </div>
          <div className="flex gap-1.5">
            <button disabled={busy || !draft.title.trim() || !draft.date} className="btn-primary !px-3 !py-1.5 text-xs"><IconCheck size={14} />אישור עם התיקון</button>
            <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => setMode("view")}>חזרה</button>
          </div>
        </form>
      )}

      {pending && mode === "reject" && (
        <form className="fade-in flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void rejectAnd(Boolean(reason.trim())); }}>
          <input autoFocus aria-label="סיבת הדחייה" className="input !py-1.5" maxLength={300} value={reason} placeholder="למה לא? HelpTask ילמד מזה" onChange={(e) => setReason(e.target.value)} />
          <div className="flex flex-wrap gap-1">
            {REASONS.map((r) => <button key={r} type="button" onClick={() => setReason(r)} className="rounded-full bg-cream px-2.5 py-1 text-[0.7rem] text-ink-soft ring-1 ring-line hover:bg-turquoise-soft">{r}</button>)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button disabled={busy || !reason.trim()} className="btn-primary !px-3 !py-1.5 text-xs"><IconRepeat size={14} />לדחות ולקבל הצעה אחרת</button>
            <button type="button" disabled={busy} className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => void rejectAnd(false)}>רק לדחות</button>
            <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => setMode("view")}>חזרה</button>
          </div>
        </form>
      )}

      {(p.status === "approved" || p.status === "edited") && (
        <button disabled={busy} className="self-start text-xs font-medium text-teal hover:underline" onClick={() => void run(() => store.undo(p))}>ביטול הפעולה</button>
      )}
    </article>
  );
}
