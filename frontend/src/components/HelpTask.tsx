// HelpTask: עוזר קטן שנפתח מהצד. מציע הוספה, שינוי ומחיקה, ושום דבר לא קורה בלוח בלי אישור.
import { useEffect, useRef, useState } from "react";
import { ApiError, api, type ChatMsg, type Proposal } from "../lib/api";
import { nowHHMM, todayIso } from "../lib/dates";
import type { ProposalStore } from "../lib/proposals";
import ProposalCard from "./ProposalCard";
import { RobotAvatar, RobotHero } from "./Robot";
import { Chip } from "./ui";
import { IconCheck, IconClose, IconSend, IconShield } from "./icons";

/** בקשה שמגיעה מבחוץ: חלופה להצעה שנדחתה, גם מתוך יומן ההחלטות. n משתנה בכל בקשה. */
export interface Ask { text: string; revises: string; n: number }

const STARTERS = ["תסדר לי את מחר", "יש לי מבחן ביום חמישי, תעזור לי להתכונן", "תכניס לי הפסקה כל יום ב-16:00", "מה יש לי היום?"];

export default function HelpTask({ open, onClose, draft, proposals, ask, onRevise, openLog, demo }: {
  open: boolean; onClose: () => void; draft: string; proposals: ProposalStore; ask: Ask | null;
  onRevise: (p: Proposal, reason: string) => void; openLog: () => void; demo: boolean;
}) {
  const [turns, setTurns] = useState<ChatMsg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { if (open) { if (draft) setText(draft); setTimeout(() => inputRef.current?.focus(), 50); } }, [open, draft]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [turns, busy]);

  const send = async (content: string, revises?: string) => {
    const c = content.trim();
    if (!c || busy) return;
    const next: ChatMsg[] = [...turns, { role: "user", content: c }];
    setTurns(next); if (!revises) setText(""); setBusy(true); setErr(null);
    try {
      const res = await api.help(next.slice(-16).map((t) => ({ ...t, content: t.content.slice(0, 4000) })), todayIso(), nowHHMM(), revises);
      proposals.merge(res.proposals);
      setTurns([...next, { role: "assistant", content: res.reply || "הנה מה שאני מציע:", proposals: res.proposals.map((p) => p.id) }]);
    } catch (e) {
      setErr(e instanceof ApiError && e.code === "missing_api_key"
        ? "חסר מפתח OpenAI. מוסיפים OPENAI_API_KEY לקובץ .env ומפעילים מחדש."
        : e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };
  useEffect(() => { if (ask) void send(ask.text, ask.revises); }, [ask?.n]);

  // "לאשר הכול" כולל רק הוספות ושינויים בלי אזהרה. מחיקה ומה שמתנגש מחכים להחלטה נפרדת.
  const simple = (ids: string[] = []) => ids.map(proposals.byId).filter((p): p is Proposal => Boolean(p && p.status === "pending" && p.type !== "delete" && !p.warnings.length));
  const approveAll = async (ids?: string[]) => {
    setBusy(true); setErr(null);
    for (const p of simple(ids)) { const e = await proposals.approve(p); if (e) { setErr(e); break; } }
    setBusy(false);
  };

  return (
    <>
      <div onClick={onClose} className={`fixed inset-0 z-30 bg-charcoal/20 backdrop-blur-[2px] transition ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
      <aside
        aria-hidden={!open}
        className={`fixed inset-y-0 start-0 z-40 flex w-full max-w-md flex-col bg-canvas shadow-(--shadow-lift) transition-transform duration-300 ${
          open ? "translate-x-0" : "translate-x-full"}`}
      >
        <header className="flex items-center gap-3 border-b border-line bg-surface px-5 py-4">
          <RobotAvatar size={42} />
          <div className="flex-1">
            <div className="flex items-center gap-2 font-semibold text-ink">HelpTask{demo && <Chip tone="gold">הדגמה · תשובות מוכנות מראש</Chip>}</div>
            <div className="text-xs text-ink-faint">עוזר קטן לסידור השבוע</div>
          </div>
          <button onClick={openLog} title="יומן החלטות" aria-label="יומן החלטות" className="rounded-full p-2 text-teal hover:bg-turquoise-soft"><IconShield size={20} /></button>
          <button onClick={onClose} className="rounded-full p-2 text-ink-soft hover:bg-cream" aria-label="סגירה"><IconClose size={20} /></button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-5">
          {turns.length === 0 && (
            <div className="fade-in flex flex-col items-center gap-4 text-center">
              <RobotHero className="h-40 w-40" mirrored />
              <p className="max-w-xs text-sm leading-6 text-ink-soft">
                שלום! אני HelpTask. ספרו לי מה צריך, ואציע מה להוסיף, להזיז או למחוק. שום דבר לא משתנה בלוח בלי אישור שלכם.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {STARTERS.map((s) => (
                  <button key={s} onClick={() => void send(s)} className="rounded-full bg-surface px-3 py-1.5 text-xs font-medium text-teal-deep ring-1 ring-line transition hover:bg-turquoise-soft">{s}</button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-3">
            {turns.map((t, ti) => t.role === "user" ? (
              <div key={ti} className="pop-in max-w-[85%] self-end rounded-2xl rounded-se-md bg-primary px-4 py-2.5 text-sm leading-6 text-white">{t.content}</div>
            ) : (
              <div key={ti} className="pop-in flex items-start gap-2">
                <RobotAvatar size={32} />
                <div className="min-w-0 flex-1">
                  <div className="rounded-2xl rounded-ss-md bg-surface px-4 py-2.5 text-sm leading-6 text-ink shadow-(--shadow-soft) ring-1 ring-line/60 whitespace-pre-wrap">{t.content}</div>
                  {t.proposals && t.proposals.length > 0 && (
                    <div className="mt-2 flex flex-col gap-2">
                      {t.proposals.map((id) => { const p = proposals.byId(id); return p && <ProposalCard key={id} proposal={p} store={proposals} onRevise={onRevise} />; })}
                      {simple(t.proposals).length > 1 && (
                        <button disabled={busy} className="btn-soft self-start !py-1.5 text-xs" onClick={() => void approveAll(t.proposals)}>
                          <IconCheck size={14} />לאשר את {simple(t.proposals).length} ההצעות הפשוטות
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2">
                <RobotAvatar size={32} />
                <div className="flex gap-1 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line/60">
                  {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-turquoise" style={{ animationDelay: `${i * 0.15}s` }} />)}
                </div>
              </div>
            )}
            {err && <div className="rounded-2xl bg-danger-soft px-4 py-2.5 text-sm text-danger">{err}</div>}
            <div ref={endRef} />
          </div>
        </div>

        <form className="flex items-end gap-2 border-t border-line bg-surface p-3" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
          <textarea ref={inputRef} rows={1} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(text); } }}
            placeholder="למשל: ביום שני צריך לקנות מתנה ולהתקשר לסבא" className="input max-h-32 min-h-11 resize-none leading-6" />
          <button type="submit" className="btn-primary !px-3" disabled={!text.trim() || busy} aria-label="שליחה"><IconSend size={18} /></button>
        </form>
      </aside>
    </>
  );
}
