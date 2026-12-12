import { AlertCircle, RotateCw } from "lucide-react";
import { Button } from "./Button";

function friendlyMessage(raw: string): string {
  const lower = raw.toLowerCase();
  if (
    lower.includes("500") ||
    lower.includes("internal server error") ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("502") ||
    lower.includes("503") ||
    lower.includes("504")
  ) {
    return "Can't reach memory right now.";
  }
  return raw;
}

export function ErrorBox({
  error,
  onRetry,
}: {
  error: string | null | undefined;
  onRetry?: () => void;
}) {
  if (!error) return null;
  const message = friendlyMessage(error);
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--tag-decision-border)] bg-[var(--tag-decision-bg)] px-4 py-3 text-[13px] text-[var(--text)]"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0 text-[var(--danger)]" strokeWidth={1.5} />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} />
          Retry
        </Button>
      )}
    </div>
  );
}
