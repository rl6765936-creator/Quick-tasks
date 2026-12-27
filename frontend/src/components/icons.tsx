// אייקונים בקו דק אחיד (במקום אמוג'י), כדי שהממשק ייראה עקבי ונקי.
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Base({ size = 20, children, ...rest }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      {children}
    </svg>
  );
}

export const IconHome = (p: P) => (
  <Base {...p}><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" /></Base>
);
export const IconTasks = (p: P) => (
  <Base {...p}><rect x="4" y="4" width="16" height="16" rx="4" /><path d="m8.5 12 2.5 2.5 4.5-5" /></Base>
);
export const IconAssistant = (p: P) => (
  <Base {...p}><rect x="4" y="7" width="16" height="12" rx="5" /><path d="M12 7V4.5" /><circle cx="12" cy="3.5" r="1" />
    <path d="M9 12.5v.5M15 12.5v.5M10 15.5c1.2.8 2.8.8 4 0" /></Base>
);
export const IconCalendar = (p: P) => (
  <Base {...p}><rect x="4" y="5.5" width="16" height="14.5" rx="3.5" /><path d="M8 3.5v4M16 3.5v4M4 10h16" /></Base>
);
export const IconInsights = (p: P) => (
  <Base {...p}><path d="M5 19V11M10 19V6M15 19v-5M20 19V9" /></Base>
);
export const IconSettings = (p: P) => (
  <Base {...p}><circle cx="12" cy="12" r="3" />
    <path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3h-4.4l-.4 2.6a7 7 0 0 0-2 1.2L5.1 5.9l-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4.4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z" /></Base>
);
export const IconPlus = (p: P) => <Base {...p}><path d="M12 5v14M5 12h14" /></Base>;
export const IconClock = (p: P) => <Base {...p}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 2" /></Base>;
export const IconStar = (p: P) => (
  <Base {...p}><path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.7l5.4-.8z" /></Base>
);
export const IconCheck = (p: P) => <Base {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Base>;
export const IconSparkle = (p: P) => (
  <Base {...p}><path d="M12 4v3M12 17v3M4 12h3M17 12h3M6.5 6.5l2 2M15.5 15.5l2 2M6.5 17.5l2-2M15.5 8.5l2-2" /></Base>
);
export const IconArrow = (p: P) => <Base {...p}><path d="M15 6l-6 6 6 6" /></Base>; // מצביע "קדימה" ב-RTL
export const IconFlag = (p: P) => <Base {...p}><path d="M5 20V5M5 5h11l-2 4 2 4H5" /></Base>;
export const IconEdit = (p: P) => <Base {...p}><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></Base>;
export const IconTrash = (p: P) => (
  <Base {...p}><path d="M5 7h14M10 7V5h4v2M7 7l1 12a1.5 1.5 0 0 0 1.5 1.4h5A1.5 1.5 0 0 0 16 19l1-12" /></Base>
);
export const IconRepeat = (p: P) => <Base {...p}><path d="M5 10a6 6 0 0 1 10.5-4M19 14a6 6 0 0 1-10.5 4" /><path d="M15 3v3.5h-3.5M9 21v-3.5h3.5" /></Base>;
export const IconBell = (p: P) => (
  <Base {...p}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></Base>
);
export const IconBellOff = (p: P) => (
  <Base {...p}><path d="M8.5 5.6A6 6 0 0 1 18 11v4M6 11v5l-1.5 2H17M10 20.5a2 2 0 0 0 4 0M4 4l16 16" /></Base>
);
export const IconClose = (p: P) => <Base {...p}><path d="M6 6l12 12M18 6 6 18" /></Base>;
export const IconSend = (p: P) => <Base {...p}><path d="M20 4 9.5 14.5M20 4l-6.5 16-4-5.5L4 10.5z" /></Base>;
export const IconWeek = (p: P) => (
  <Base {...p}><rect x="3.5" y="5" width="17" height="14" rx="3" /><path d="M9.2 5v14M14.8 5v14" /></Base>
);
export const IconDay = (p: P) => (
  <Base {...p}><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8 9h8M8 12.5h5M8 16h6" /></Base>
);
export const IconBook = (p: P) => (
  <Base {...p}><path d="M12 7c-2-1.6-4.6-2-8-2v13c3.4 0 6 .4 8 2 2-1.6 4.6-2 8-2V5c-3.4 0-6 .4-8 2zM12 7v13" /></Base>
);
export const IconShield = (p: P) => (
  <Base {...p}><path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.4 7 9 4.1-1.6 7-4.7 7-9V6z" /><path d="m9 12 2.2 2.2L15.2 10" /></Base>
);
export const IconChevron = (p: P) => <Base {...p}><path d="m9 6 6 6-6 6" /></Base>;
