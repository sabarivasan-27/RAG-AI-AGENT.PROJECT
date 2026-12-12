import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  size?: "sm" | "md";
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent)] text-[var(--accent-text)] border border-transparent hover:opacity-90",
  secondary:
    "bg-transparent text-[var(--text)] border border-[var(--border)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)]",
  ghost:
    "bg-transparent text-[var(--text-muted)] border border-transparent hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]",
  danger:
    "bg-transparent text-[var(--danger)] border border-[var(--border)] hover:bg-[var(--surface-hover)] hover:border-[var(--danger)]",
};

export function Button({
  variant = "primary",
  loading = false,
  size = "md",
  children,
  className = "",
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  const heightClass = size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-3.5 text-[14px]";
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${heightClass} ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
      {children}
    </button>
  );
}
