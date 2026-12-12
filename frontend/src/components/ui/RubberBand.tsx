import { useEffect, useRef, useState, type ReactNode } from "react";

interface RubberBandProps {
  children: ReactNode;
  className?: string;
  maxStretch?: number;
}

/**
 * Adds an elastic rubber-banding overscroll effect when scrolling past
 * the end of a section, then smoothly springs back into place.
 */
export function RubberBand({ children, className = "", maxStretch = 68 }: RubberBandProps) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const rawPull = useRef(0);
  const resetTimer = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const damp = (raw: number) => {
    const sign = raw >= 0 ? 1 : -1;
    const abs = Math.abs(raw);
    return sign * maxStretch * (1 - Math.exp(-abs / 220));
  };

  const scheduleSnapBack = () => {
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => {
      rawPull.current = 0;
      setDragging(false);
      setOffset(0);
    }, 110);
  };

  useEffect(() => {
    const isAtBottom = () =>
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 0 && isAtBottom()) {
        setDragging(false);
        rawPull.current = Math.min(rawPull.current + e.deltaY * 0.45, 600);
        setOffset(-damp(rawPull.current));
        scheduleSnapBack();
      } else if (rawPull.current > 0 && e.deltaY < 0) {
        rawPull.current = Math.max(0, rawPull.current + e.deltaY * 0.6);
        setOffset(rawPull.current === 0 ? 0 : -damp(rawPull.current));
        if (rawPull.current === 0 && resetTimer.current) {
          window.clearTimeout(resetTimer.current);
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1 && isAtBottom()) {
        touchStartY.current = e.touches[0].clientY;
      } else {
        touchStartY.current = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartY.current === null || e.touches.length !== 1) return;
      const delta = touchStartY.current - e.touches[0].clientY;
      if (delta > 0 && isAtBottom()) {
        setDragging(true);
        rawPull.current = Math.min(delta, 600);
        setOffset(-damp(rawPull.current));
      }
    };

    const onTouchEnd = () => {
      if (touchStartY.current !== null || rawPull.current > 0) {
        touchStartY.current = null;
        rawPull.current = 0;
        setDragging(false);
        setOffset(0);
      }
    };

    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [maxStretch]);

  return (
    <div
      className={className}
      style={{
        transform: offset !== 0 ? `translate3d(0, ${offset}px, 0)` : undefined,
        transition: dragging ? "none" : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)",
        willChange: offset !== 0 ? "transform" : undefined,
      }}
    >
      {children}
    </div>
  );
}
