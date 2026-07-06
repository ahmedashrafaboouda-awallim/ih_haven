import { useCountUpWhen } from "@/hooks/useMotion";

interface KpiArcProps {
  /** 0–100 percentage. */
  value: number;
  label: string;
  sublabel: string;
  /** CSS colour (token or hex) for the arc + value. */
  color: string;
  size?: number;
}

/**
 * KpiArc — a circular progress arc for a PERCENTAGE metric. Counts up + sweeps on
 * mount (reuses the shared count-up hook). For light sections; track uses the border
 * token. Absolute counts stay as count-up cards — arcs are for ratios only.
 */
export function KpiArc({ value, label, sublabel, color, size = 116 }: KpiArcProps) {
  const counted = useCountUpWhen(value, true, 1400);
  const r = size / 2 - 9;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.min(Math.max(counted, 0), 100) / 100);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--border))" strokeWidth="7" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="font-display text-2xl font-bold tabular-nums" style={{ color }} dir="ltr">
            {Math.round(counted)}%
          </span>
        </div>
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{sublabel}</p>
      </div>
    </div>
  );
}
