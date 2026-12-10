import { useEffect, useState } from "react";
import { IconBell, IconCheck, IconSettings } from "../components/icons";
import { Card } from "../components/ui";
import type { Settings } from "../lib/api";
import { playSound, type SoundName } from "../lib/sound";

const SOUNDS: { id: SoundName; label: string }[] = [
  { id: "chime", label: "פעמונים שמחים" },
  { id: "bell", label: "פעמון רך" },
  { id: "pop", label: "פופ קצר" },
  { id: "none", label: "בלי צליל" },
];

export default function SettingsPage({ settings, save, testAlert }: {
  settings: Settings; save: (s: Settings) => Promise<void>; testAlert: () => void;
}) {
  const [s, setS] = useState(settings);
  const [saved, setSaved] = useState(false);
  const [perm, setPerm] = useState(typeof Notification === "undefined" ? "denied" : Notification.permission);
  useEffect(() => setS(settings), [settings]);

  const update = async (patch: Partial<Settings>) => {
    const next = { ...s, ...patch };
    setS(next);
    await save(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink">
        <IconSettings size={24} className="text-teal" /> הגדרות
        {saved && <span className="fade-in inline-flex items-center gap-1 text-sm font-normal text-success"><IconCheck size={14} />נשמר</span>}
      </h1>

      <Card title="שם" subtitle="לברכה במסך הראשי">
        <input className="input max-w-xs" value={s.name} maxLength={40} placeholder="השם שלך"
          onChange={(e) => setS({ ...s, name: e.target.value })} onBlur={() => void update({ name: s.name.trim() })} />
      </Card>

      <Card title="צליל התראה" icon={<IconBell size={18} />} subtitle="נשמע בשעה של כל משימה שיש לה שעה">
        <div className="grid gap-2 sm:grid-cols-2">
          {SOUNDS.map((o) => (
            <div key={o.id} className={`flex items-center justify-between gap-2 rounded-2xl p-3 ring-1 transition ${
              s.sound === o.id ? "bg-turquoise-soft ring-turquoise/50" : "bg-surface ring-line hover:bg-cream"}`}>
              <label className="flex flex-1 cursor-pointer items-center gap-2 text-sm font-medium text-ink">
                <input type="radio" name="sound" className="accent-teal" checked={s.sound === o.id} onChange={() => void update({ sound: o.id })} />
                {o.label}
              </label>
              {o.id !== "none" && (
                <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => playSound(o.id, s.volume)}>השמעה</button>
              )}
            </div>
          ))}
        </div>
        <label className="mt-4 flex items-center gap-3 text-sm text-ink-soft">
          עוצמה
          <input type="range" min={0.1} max={1} step={0.1} value={s.volume} className="w-48 accent-teal"
            onChange={(e) => setS({ ...s, volume: Number(e.target.value) })}
            onMouseUp={() => { void update({ volume: s.volume }); playSound(s.sound, s.volume); }}
            onTouchEnd={() => void update({ volume: s.volume })} />
        </label>
      </Card>

      <Card title="מתי להזכיר" subtitle="אפשר לקבל את הצליל קצת לפני">
        <div className="flex flex-wrap gap-2">
          {[0, 5, 10, 15, 30].map((m) => (
            <button key={m} onClick={() => void update({ remind_before: m })}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                s.remind_before === m ? "bg-primary text-white shadow-(--shadow-glow)" : "bg-surface text-ink ring-1 ring-line hover:bg-cream"}`}>
              {m === 0 ? "בדיוק בזמן" : `${m} דק' לפני`}
            </button>
          ))}
        </div>
      </Card>

      <Card title="התראה גם כשהחלון מוסתר" subtitle="הודעה קטנה של Windows, בנוסף לצליל">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="h-4 w-4 accent-teal" checked={s.notifications} onChange={(e) => void update({ notifications: e.target.checked })} />
            להציג הודעה
          </label>
          {perm !== "granted" && typeof Notification !== "undefined" && (
            <button className="btn-soft !py-2" onClick={() => void Notification.requestPermission().then(setPerm)}>לאשר הודעות בדפדפן</button>
          )}
          {perm === "granted" && <span className="text-xs text-success">הדפדפן מאשר הודעות</span>}
        </div>
        <button className="btn-primary mt-4" onClick={testAlert}><IconBell size={16} />ניסיון התראה עכשיו</button>
        <p className="mt-3 text-xs leading-5 text-ink-faint">
          הצליל נשמע כל עוד הלשונית של Quick Tasks פתוחה בדפדפן (אפשר למזער אותה). אם סוגרים את הדפדפן, לא יהיה צליל.
        </p>
      </Card>
    </div>
  );
}
