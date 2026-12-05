import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { SourceType } from "../api";

export function PageHeader({
  title,
  subtitle,
  action,
  hero = false,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  hero?: boolean;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1
          className={`font-serif-heading font-semibold text-[var(--color-text)] ${
            hero ? "text-3xl sm:text-[34px] leading-tight" : "text-2xl sm:text-[28px] leading-snug"
          }`}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--color-text-muted)]">
            {subtitle}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function Card({
  children,
  className = "",
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 ${className}`}
    >
      {children}
    </div>
  );
}

type Variant = "primary" | "secondary" | "danger" | "ghost";
const variants: Record<Variant, string> = {
  primary:
    "bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] border border-transparent",
  secondary:
    "bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)]",
  danger:
    "bg-[var(--color-danger-soft)] text-[var(--color-danger)] border border-[var(--color-danger-border)] hover:bg-[#fae4e4]",
  ghost:
    "text-[var(--color-text-muted)] border border-transparent hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text)]",
};

export function Button({
  variant = "primary",
  loading = false,
  children,
  className = "",
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-[8px] px-4 py-2 text-sm font-medium transition-colors
        disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
      {children}
    </button>
  );
}

type BadgeTone = "neutral" | "accent" | "success" | "danger";
const badgeTones: Record<BadgeTone, string> = {
  neutral: "bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)] border-[var(--color-border)]",
  accent: "bg-[var(--color-accent-soft)] text-[var(--color-accent-text)] border-[#E9C9BA]",
  success: "bg-[var(--color-success-soft)] text-[var(--color-success)] border-[#C7DFD2]",
  danger: "bg-[var(--color-danger-soft)] text-[var(--color-danger)] border-[var(--color-danger-border)]",
};

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeTones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function SourceBadge({ type }: { type: SourceType }) {
  return <Badge className="capitalize">{type}</Badge>;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
      <Loader2 className="h-4 w-4 animate-spin text-[var(--color-accent)]" strokeWidth={1.5} />
      {label}
    </div>
  );
}

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return <div className={`animate-pulse rounded-[6px] bg-[#ECE6DC] ${className}`} aria-hidden="true" />;
}

export function ErrorBanner({
  error,
  onRetry,
  fallbackNote,
}: {
  error: string | null | undefined;
  onRetry?: () => void;
  fallbackNote?: string;
}) {
  if (!error) return null;
  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm text-[var(--color-text)]"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0 text-[var(--color-accent)]" strokeWidth={1.5} />
        <div>
          <p className="font-medium">Can&apos;t reach memory right now.</p>
          {fallbackNote && <p className="text-xs text-[var(--color-text-muted)]">{fallbackNote}</p>}
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" type="button" onClick={onRetry} className="px-3 py-1.5 text-xs">
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} /> Retry
        </Button>
      )}
    </div>
  );
}

export function ErrorBox({
  error,
  onRetry,
}: {
  error: string | null | undefined;
  onRetry?: () => void;
}) {
  return <ErrorBanner error={error} onRetry={onRetry} />;
}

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
    <div className="flex flex-col items-center justify-center gap-3 rounded-[10px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-10 text-center">
      <p className="font-serif-heading text-lg font-medium text-[var(--color-text)]">{title}</p>
      {hint && <p className="max-w-md text-sm text-[var(--color-text-muted)]">{hint}</p>}
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  loading = false,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  loading?: boolean;
}) {
  return (
    <Card>
      <p className="text-xs font-medium text-[var(--color-text-muted)]">{label}</p>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-20" />
      ) : (
        <p className="mt-2 font-serif-heading text-3xl font-semibold text-[var(--color-text)]">{value}</p>
      )}
      {hint && <p className="mt-1 text-xs text-[var(--color-text-muted)]">{hint}</p>}
    </Card>
  );
}

export const Stat = StatCard;

export const inputClass =
  "w-full rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:border-[var(--color-accent)] focus:outline-none";
