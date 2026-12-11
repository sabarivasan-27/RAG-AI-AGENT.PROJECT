import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[40px] font-medium leading-[1.15] tracking-[-0.02em] text-[var(--text)]">
          {title}
        </h1>
        {subtitle && <p className="mt-1.5 text-[15px] leading-[1.55] text-[var(--text-muted)]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
