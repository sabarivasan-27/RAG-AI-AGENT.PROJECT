import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";

export const inputClass =
  "h-10 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-[14px] text-[var(--text)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--focus)] focus:outline-none focus:ring-1 focus:ring-[var(--focus)]";

export const textareaClass =
  "w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[14px] text-[var(--text)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--focus)] focus:outline-none focus:ring-1 focus:ring-[var(--focus)]";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${inputClass} ${className}`} {...props} />;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function toIsoDate(year: number, month: number, day: number) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function parseIsoDate(value?: string): { year: number; month: number; day: number } | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatDisplayDate(value?: string) {
  const parsed = parseIsoDate(value);
  if (!parsed) return "";
  return `${pad2(parsed.day)}-${pad2(parsed.month + 1)}-${parsed.year}`;
}

export interface DateInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> {
  value?: string;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
}

export function DateInput({ className = "", value = "", onChange, "aria-label": ariaLabel }: DateInputProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const parsed = parseIsoDate(value);
  const today = new Date();
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsed?.year ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed?.month ?? today.getMonth());
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const popoverWidth = 296;
      const left = Math.max(8, Math.min(rect.right - popoverWidth, window.innerWidth - popoverWidth - 8));
      setCoords({ top: rect.bottom + 8, left });
    };

    updatePosition();

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const cells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const list: { day: number; month: number; year: number; currentMonth: boolean }[] = [];

    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const m = viewMonth === 0 ? 11 : viewMonth - 1;
      const y = viewMonth === 0 ? viewYear - 1 : viewYear;
      list.push({ day: daysInPrevMonth - i, month: m, year: y, currentMonth: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ day: d, month: viewMonth, year: viewYear, currentMonth: true });
    }

    const remaining = 42 - list.length;
    for (let d = 1; d <= remaining; d++) {
      const m = viewMonth === 11 ? 0 : viewMonth + 1;
      const y = viewMonth === 11 ? viewYear + 1 : viewYear;
      list.push({ day: d, month: m, year: y, currentMonth: false });
    }

    return list;
  }, [viewYear, viewMonth]);

  const emitChange = (nextValue: string) => {
    onChange?.({ target: { value: nextValue } } as ChangeEvent<HTMLInputElement>);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const display = formatDisplayDate(value);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel ?? "Document date"}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`${inputClass} flex items-center justify-between gap-2 px-3 text-left ${className}`}
      >
        <span className={`truncate tabular-nums ${display ? "text-[var(--text)]" : "text-[var(--text-muted)]"}`}>
          {display || "dd-mm-yyyy"}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
            open ? "rotate-180 text-[var(--text)]" : ""
          }`}
          strokeWidth={1.5}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Choose date"
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-[9999] w-[296px] rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_12px_32px_rgba(24,24,27,0.12)]"
          >
          {/* Month / Year Header */}
          <div className="mb-4 flex items-center justify-between">
            <span className="text-[15px] font-semibold text-[var(--text)]">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={prevMonth}
                className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text)] transition-colors hover:bg-[var(--surface-hover)]"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={nextMonth}
                className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text)] transition-colors hover:bg-[var(--surface-hover)]"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="mb-2 grid grid-cols-7 border-b border-[var(--border)] pb-2.5 text-center">
            {WEEKDAYS.map((day) => (
              <span key={day} className="text-[12px] font-semibold text-[var(--text)]">
                {day}
              </span>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {cells.map((cell) => {
              const iso = toIsoDate(cell.year, cell.month, cell.day);
              const isSelected = value === iso;
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    emitChange(iso);
                    setOpen(false);
                  }}
                  className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[13px] tabular-nums transition-colors ${
                    isSelected
                      ? "bg-[var(--accent)] font-semibold text-[var(--accent-text)]"
                      : cell.currentMonth
                        ? `font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] ${
                            isToday ? "ring-1 ring-[var(--border-strong)]" : ""
                          }`
                        : "font-normal text-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-muted)]"
                  }`}
                >
                  {cell.currentMonth && cell.day < 10 ? `0${cell.day}` : cell.day}
                </button>
              );
            })}
          </div>

          {/* Footer Actions */}
          <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-[12px]">
            <button
              type="button"
              onClick={() => {
                emitChange(todayIso);
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
                setOpen(false);
              }}
              className="font-medium text-[var(--text)] hover:underline"
            >
              Today
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  emitChange("");
                  setOpen(false);
                }}
                className="font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                Clear
              </button>
            )}
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}

export function Select({ className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${inputClass} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${textareaClass} ${className}`} {...props} />;
}
