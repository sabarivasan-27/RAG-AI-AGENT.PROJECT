import type { ReactNode } from "react";
import type { SourceType } from "../../api";

export type TagTone = SourceType | "neutral" | "success" | "warning" | "danger";

const toneStyles: Record<TagTone, { bg: string; border: string; color: string }> = {
  chat: {
    bg: "var(--tag-chat-bg)",
    border: "var(--tag-chat-border)",
    color: "var(--tag-chat-text)",
  },
  decision: {
    bg: "var(--tag-decision-bg)",
    border: "var(--tag-decision-border)",
    color: "var(--tag-decision-text)",
  },
  document: {
    bg: "var(--tag-document-bg)",
    border: "var(--tag-document-border)",
    color: "var(--tag-document-text)",
  },
  email: {
    bg: "var(--tag-email-bg)",
    border: "var(--tag-email-border)",
    color: "var(--tag-email-text)",
  },
  meeting: {
    bg: "var(--tag-meeting-bg)",
    border: "var(--tag-meeting-border)",
    color: "var(--tag-meeting-text)",
  },
  report: {
    bg: "var(--tag-report-bg)",
    border: "var(--tag-report-border)",
    color: "var(--tag-report-text)",
  },
  neutral: {
    bg: "var(--tag-document-bg)",
    border: "var(--tag-document-border)",
    color: "var(--tag-document-text)",
  },
  success: {
    bg: "var(--tag-chat-bg)",
    border: "var(--tag-chat-border)",
    color: "var(--tag-chat-text)",
  },
  warning: {
    bg: "var(--tag-email-bg)",
    border: "var(--tag-email-border)",
    color: "var(--tag-email-text)",
  },
  danger: {
    bg: "var(--tag-decision-bg)",
    border: "var(--tag-decision-border)",
    color: "var(--tag-decision-text)",
  },
};

const labels: Record<SourceType, string> = {
  chat: "Chat",
  decision: "Decision",
  document: "Document",
  email: "Email",
  meeting: "Meeting",
  report: "Report",
};

export function Tag({
  type = "neutral",
  children,
  className = "",
}: {
  type?: TagTone;
  children?: ReactNode;
  className?: string;
}) {
  const s = toneStyles[type] ?? toneStyles.neutral;
  const label = children ?? (type in labels ? labels[type as SourceType] : type);
  return (
    <span
      style={{ backgroundColor: s.bg, borderColor: s.border, color: s.color }}
      className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-[2px] text-[12px] font-normal leading-[1.3] ${className}`}
    >
      {label}
    </span>
  );
}

export function SourceBadge({ type }: { type: SourceType }) {
  return <Tag type={type} />;
}
