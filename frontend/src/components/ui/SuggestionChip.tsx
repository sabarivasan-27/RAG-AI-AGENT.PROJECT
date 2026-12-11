import type { ButtonHTMLAttributes } from "react";

export function SuggestionChip({
  children,
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`inline-flex items-center rounded-[var(--radius-md)] border border-[var(--border)] bg-transparent px-3 py-1.5 text-left text-[13px] font-normal text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
