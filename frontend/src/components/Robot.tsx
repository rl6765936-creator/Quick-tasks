// הרובוט – הפנים של HelpTask.
// התמונות נגזרות מתמונת הרובוט שהועלתה (רקע שקוף), כדי שהדמות תהיה זהה בכל מקום.
import type { ReactNode } from "react";
import robotFace from "../assets/robot/robot-face.webp";
import robotHero from "../assets/robot/robot.webp";

/** אווטאר עגול: בסרגל הצד, בבועות צ'אט ובהצעות. */
export function RobotAvatar({ size = 40, ring = true }: { size?: number; ring?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 overflow-hidden rounded-full bg-mint-soft ${ring ? "ring-2 ring-white shadow-(--shadow-soft)" : ""}`}
      style={{ width: size, height: size }}
    >
      <img src={robotFace} alt="" className="h-full w-full scale-[1.2] object-contain" draggable={false} />
    </span>
  );
}

/** הדמות המלאה, לכרטיס הפתיחה ולמצבים ריקים. mirrored הופך אותה כך שהיד מצביעה לכיוון הטקסט ב-RTL. */
export function RobotHero({ className = "", mirrored = false }: { className?: string; mirrored?: boolean }) {
  return (
    <div className={`float-soft pointer-events-none select-none ${className}`}>
      <img
        src={robotHero}
        alt="HelpTask"
        className={`h-full w-full object-contain drop-shadow-[0_18px_24px_rgb(57_143_137/0.18)] ${mirrored ? "-scale-x-100" : ""}`}
        draggable={false}
      />
    </div>
  );
}

/** "הרובוט אומר": בועה קטנה עם אווטאר. */
export function RobotSays({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex items-start gap-3 ${className}`}>
      <RobotAvatar size={36} />
      <div className="relative rounded-2xl rounded-ss-md bg-surface px-4 py-2.5 text-sm leading-6 text-ink shadow-(--shadow-soft) ring-1 ring-line/60">
        {children}
      </div>
    </div>
  );
}
