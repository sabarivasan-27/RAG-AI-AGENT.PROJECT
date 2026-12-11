import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="chamfer-card">
      <div className="chamfer-card-inner h-full p-4">
        <p className="text-[13px] font-normal leading-[1.4] text-[var(--text-muted)]">{label}</p>
        <p className="mt-2 text-[36px] font-semibold leading-[1.1] tracking-[-0.02em] tabular-nums text-[var(--text)]">
          {value}
        </p>
        {hint && <p className="mt-1.5 text-[13px] leading-[1.4] text-[var(--text-muted)]">{hint}</p>}
      </div>
    </div>
  );
}

export const Stat = StatCard;
