import type { HTMLAttributes, ReactNode } from "react";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = "", ...props }: CardProps) {
  return (
    <div
      className={`rounded-[var(--radius-lg)] border border-[var(--border)] bg-[rgba(252,251,248,0.88)] backdrop-blur-[2px] p-4 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
