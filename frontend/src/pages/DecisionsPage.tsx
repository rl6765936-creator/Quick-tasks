// יומן החלטות: כל מה שה-AI הציע, מה הוחלט ולמה. הצעות שממתינות נשארות כאן גם אחרי סגירת הצ'אט.
import { useState } from "react";
import ProposalCard from "../components/ProposalCard";
import { RobotHero } from "../components/Robot";
import { IconShield } from "../components/icons";
import { Card, Chip } from "../components/ui";
import type { Proposal } from "../lib/api";
import type { ProposalStore } from "../lib/proposals";

const FILTERS: { id: string; label: string; has: Proposal["status"][] | null }[] = [
  { id: "all", label: "הכול", has: null },
  { id: "yes", label: "אושרו", has: ["approved", "edited"] },
  { id: "no", label: "נדחו", has: ["rejected"] },
  { id: "blocked", label: "נחסמו", has: ["blocked"] },
];

export default function DecisionsPage({ store, onRevise }: { store: ProposalStore; onRevise: (p: Proposal, reason: string) => void }) {
  const [filter, setFilter] = useState("all");
  const [limit, setLimit] = useState(20);
  const count = (...s: Proposal["status"][]) => store.all.filter((p) => s.includes(p.status)).length;
  const pending = store.all.filter((p) => p.status === "pending");
  const has = FILTERS.find((f) => f.id === filter)!.has;
  const decided = store.all.filter((p) => p.status !== "pending" && (!has || has.includes(p.status)));
  const stats = [
    { label: "אושרו כמו שהן", n: count("approved"), tone: "text-success" },
    { label: "אושרו אחרי תיקון", n: count("edited"), tone: "text-teal" },
    { label: "נדחו", n: count("rejected"), tone: "text-danger" },
    { label: "נחסמו בכללי הבטיחות", n: count("blocked"), tone: "text-ink-soft" },
  ];

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink"><IconShield size={24} className="text-teal" /> יומן החלטות</h1>
        <p className="mt-1 text-sm text-ink-soft">ה-AI מציע, ההחלטה שלך. כאן רואים מה הוצע, מה הוחלט ולמה.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card fade-in !p-4"><div className={`text-3xl font-semibold ${s.tone}`}>{s.n}</div><div className="text-xs text-ink-soft">{s.label}</div></div>
        ))}
      </div>

      {store.all.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-ink-soft"><RobotHero className="h-40 w-40" mirrored />עוד אין הצעות. אפשר לבקש מ-HelpTask לסדר את מחר.</div>
      )}
      {pending.length > 0 && (
        <Card title="ממתינות להחלטה שלך" action={<Chip tone="gold">{pending.length}</Chip>}>
          <div className="grid items-start gap-3 lg:grid-cols-2">{pending.map((p) => <ProposalCard key={p.id} proposal={p} store={store} onRevise={onRevise} showTime />)}</div>
        </Card>
      )}
      {store.all.length > pending.length && (
        <Card title="מה כבר הוחלט" action={
          <div className="flex flex-wrap gap-1">
            {FILTERS.map((f) => (
              <button key={f.id} aria-pressed={filter === f.id} onClick={() => { setFilter(f.id); setLimit(20); }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${filter === f.id ? "bg-primary text-white" : "bg-cream text-ink-soft hover:bg-turquoise-soft"}`}>{f.label}</button>
            ))}
          </div>}>
          {decided.length === 0 && <p className="text-sm text-ink-faint">אין כאן כלום עדיין.</p>}
          <div className="grid items-start gap-3 lg:grid-cols-2">{decided.slice(0, limit).map((p) => <ProposalCard key={p.id} proposal={p} store={store} onRevise={onRevise} showTime />)}</div>
          {decided.length > limit && <button className="btn-soft mt-3" onClick={() => setLimit(limit + 20)}>עוד</button>}
        </Card>
      )}
    </div>
  );
}
