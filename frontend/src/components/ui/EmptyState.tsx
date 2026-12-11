import type { ReactNode } from "react";

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center">
      <p className="text-[14px] font-medium text-[var(--text)]">{title}</p>
      {hint && <p className="max-w-md text-[13px] text-[var(--text-muted)]">{hint}</p>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
