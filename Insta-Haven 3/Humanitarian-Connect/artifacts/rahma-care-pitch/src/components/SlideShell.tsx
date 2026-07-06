import type { ReactNode } from "react";

interface Props {
  n: string;
  nAr: string;
  dark?: boolean;
  teal?: boolean;
  children: [ReactNode, ReactNode];
}

export default function SlideShell({ n, nAr, dark = false, teal = false, children }: Props) {
  const [en, ar] = children;

  const bg = dark ? "bg-primary-dark text-bg" : teal ? "bg-primary text-bg" : "bg-bg text-text";
  const headerColor = dark || teal ? "text-accent/70" : "text-muted";
  const dividerColor = dark || teal ? "bg-accent/25" : "bg-line";
  const verticalDivider = dark || teal ? "border-accent/20" : "border-line";
  const topBar = dark || teal ? "bg-accent" : "bg-primary";

  return (
    <div className={`relative w-screen h-screen overflow-hidden flex flex-col ${bg}`}>
      {/* Top accent bar */}
      <div className={`h-[0.35vh] w-full shrink-0 ${topBar}`} />

      {/* Header row */}
      <div className={`flex items-center justify-between px-[5.5vw] h-[9vh] shrink-0 border-b ${verticalDivider}`}>
        <span
          style={{ fontFamily: "var(--font-body-family)" }}
          className={`text-[0.9vw] tracking-[0.3em] uppercase font-medium ${headerColor}`}
        >
          {n}
        </span>
        <div className={`flex-1 mx-[2vw] h-px ${dividerColor}`} />
        <span
          className={`text-[1.05vw] font-bold ${headerColor} ar-h`}
          dir="rtl"
        >
          {nAr}
        </span>
      </div>

      {/* Body — strict 50 / 50 */}
      <div className="flex-1 grid grid-cols-2 overflow-hidden">
        {/* English — left */}
        <div
          className={`px-[5vw] py-[4vh] flex flex-col overflow-hidden border-r ${verticalDivider}`}
          style={{ fontFamily: "var(--font-body-family)" }}
        >
          {en}
        </div>

        {/* Arabic — right */}
        <div
          className="px-[5vw] py-[4vh] flex flex-col overflow-hidden ar"
          style={{ fontFamily: "var(--font-arabic-family)" }}
          dir="rtl"
        >
          {ar}
        </div>
      </div>
    </div>
  );
}
