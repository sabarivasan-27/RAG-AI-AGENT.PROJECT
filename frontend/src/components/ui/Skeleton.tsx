import { Card } from "./Card";

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-hover)] ${className}`}
    />
  );
}

export function StatCardSkeleton() {
  return (
    <div className="chamfer-card">
      <div className="chamfer-card-inner p-4">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="mt-3 h-7 w-16" />
      </div>
    </div>
  );
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <Card className="space-y-3 p-4">
      <Skeleton className="h-4 w-32" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="space-y-1.5 border-t border-[var(--border)] pt-3 first:border-t-0 first:pt-0">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      ))}
    </Card>
  );
}
