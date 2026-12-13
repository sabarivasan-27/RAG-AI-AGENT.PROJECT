import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";

interface RegisteredElement {
  el: HTMLDivElement;
  depth: number;
  currentX: number;
  currentY: number;
  phase: number;
  speed: number;
}

interface ParallaxContextValue {
  register: (el: HTMLDivElement, depth: number) => () => void;
}

const ParallaxContext = createContext<ParallaxContextValue | null>(null);

export interface ParallaxFloatingProps {
  children: ReactNode;
  sensitivity?: number;
  easingFactor?: number;
  className?: string;
}

export function ParallaxFloating({
  children,
  sensitivity = 2.2,
  easingFactor = 0.08,
  className = "",
}: ParallaxFloatingProps) {
  const elementsRef = useRef<Set<RegisteredElement>>(new Set());
  const targetRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);

  const register = useCallback((el: HTMLDivElement, depth: number) => {
    const idx = elementsRef.current.size;
    const item: RegisteredElement = {
      el,
      depth,
      currentX: 0,
      currentY: 0,
      phase: idx * 1.15,
      speed: 0.0012 + (idx % 5) * 0.00025,
    };
    elementsRef.current.add(item);
    return () => {
      elementsRef.current.delete(item);
    };
  }, []);

  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;

    const updateTarget = (clientX: number, clientY: number) => {
      const nx = clientX / window.innerWidth - 0.5;
      const ny = clientY / window.innerHeight - 0.5;
      targetRef.current.x = nx * 90 * sensitivity;
      targetRef.current.y = ny * 90 * sensitivity;
    };

    const onMouseMove = (e: MouseEvent) => {
      updateTarget(e.clientX, e.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (touch) updateTarget(touch.clientX, touch.clientY);
    };

    const tick = (now: number) => {
      if (!document.hidden) {
        const { x: tx, y: ty } = targetRef.current;
        elementsRef.current.forEach((item) => {
          const driftX = Math.cos(now * item.speed + item.phase) * (8 + item.depth * 3);
          const driftY = Math.sin(now * item.speed * 1.2 + item.phase) * (10 + item.depth * 4);
          const rot = Math.sin(now * item.speed * 0.8 + item.phase) * (6 + item.depth * 2);
          const goalX = tx * item.depth + driftX;
          const goalY = ty * item.depth + driftY;
          item.currentX += (goalX - item.currentX) * easingFactor;
          item.currentY += (goalY - item.currentY) * easingFactor;
          item.el.style.transform = `translate3d(${item.currentX.toFixed(2)}px, ${item.currentY.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
        });
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    const startTimer = window.setTimeout(() => {
      window.addEventListener("mousemove", onMouseMove, { passive: true });
      window.addEventListener("touchmove", onTouchMove, { passive: true });
      rafRef.current = window.requestAnimationFrame(tick);
    }, 150);

    return () => {
      window.clearTimeout(startTimer);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("touchmove", onTouchMove);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [sensitivity, easingFactor]);

  return (
    <ParallaxContext.Provider value={{ register }}>
      <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
        {children}
      </div>
    </ParallaxContext.Provider>
  );
}

export interface FloatingElementProps {
  children: ReactNode;
  depth?: number;
  className?: string;
}

export function FloatingElement({
  children,
  depth = 1,
  className = "",
}: FloatingElementProps) {
  const ctx = useContext(ParallaxContext);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ctx || !ref.current) return;
    return ctx.register(ref.current, depth);
  }, [ctx, depth]);

  return (
    <div ref={ref} className={`absolute will-change-transform ${className}`}>
      {children}
    </div>
  );
}
