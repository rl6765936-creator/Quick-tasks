// רכיבי ממשק בסיסיים - אותם רכיבים כמו ב-My Tasks.
import type { ReactNode } from "react";

export const PALETTE = ["#398f89", "#d2b27a", "#66bdb4", "#8fb39a", "#c98f7e", "#7d9bb5", "#a99a7a", "#4f8f9e"];
export const colorOf = (i: number) => PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length];

export function Card({ title, icon, children, className = "", action, subtitle }: {
  title?: string; icon?: ReactNode; children: ReactNode; className?: string; action?: ReactNode; subtitle?: string;
}) {
  return (
    <section className={`card fade-in ${className}`}>
      {title && (
        <header className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
              {icon && <span className="text-teal" aria-hidden>{icon}</span>}
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-faint">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

type Tone = "brand" | "emerald" | "gold" | "rose" | "slate";
export function Chip({ children, tone = "slate", className = "" }: { children: ReactNode; tone?: Tone; className?: string }) {
  const tones: Record<Tone, string> = {
    slate: "bg-cream text-ink-soft",
    brand: "bg-turquoise-soft text-teal-deep",
    emerald: "bg-success-soft text-success",
    gold: "bg-sand-soft text-warning",
    rose: "bg-danger-soft text-danger",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}>{children}</span>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="fade-in flex items-center justify-between gap-3 rounded-(--radius-card) bg-danger-soft p-4 text-sm text-danger ring-1 ring-danger/15">
      <span>{message}</span>
      {onRetry && <button className="btn-ghost" onClick={onRetry}>נסו שוב</button>}
    </div>
  );
}

/** טבעת התקדמות מונפשת. value בין 0 ל-1. */
export function ProgressRing({ value, size = 96, stroke = 10, children }: {
  value: number; size?: number; stroke?: number; children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-mint)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#ring-grad)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1)" }}
        />
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--color-turquoise)" />
            <stop offset="100%" stopColor="var(--color-teal)" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
