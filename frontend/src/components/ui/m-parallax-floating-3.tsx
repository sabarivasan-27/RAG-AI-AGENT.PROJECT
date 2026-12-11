import {
  FloatingElement,
  ParallaxFloating,
} from "@/components/ui/parallax-floating";

const symbols = [
  { id: "s1", char: "◈", cls: "left-[5%] top-[8%]", depth: 0.7, size: "text-4xl", opacity: "opacity-20" },
  { id: "s2", char: "⬡", cls: "left-[22%] top-[14%]", depth: 1.5, size: "text-2xl", opacity: "opacity-15" },
  { id: "s3", char: "◎", cls: "right-[16%] top-[10%]", depth: 2.4, size: "text-4xl", opacity: "opacity-20" },
  { id: "s4", char: "✦", cls: "right-[5%] top-[20%]", depth: 1.8, size: "text-3xl", opacity: "opacity-20" },
  { id: "s5", char: "◇", cls: "left-[10%] top-[36%]", depth: 2.0, size: "text-3xl", opacity: "opacity-15" },
  { id: "s6", char: "⬟", cls: "right-[8%] top-[42%]", depth: 1.9, size: "text-3xl", opacity: "opacity-20" },
  { id: "s7", char: "□", cls: "right-[34%] top-[24%]", depth: 2.8, size: "text-2xl", opacity: "opacity-15" },
  { id: "s8", char: "△", cls: "right-[6%] bottom-[16%]", depth: 1.2, size: "text-4xl", opacity: "opacity-20" },
  { id: "s9", char: "❖", cls: "left-[14%] bottom-[18%]", depth: 2.2, size: "text-3xl", opacity: "opacity-20" },
  { id: "s10", char: "⬢", cls: "left-[36%] bottom-[12%]", depth: 1.6, size: "text-2xl", opacity: "opacity-15" },
  { id: "s11", char: "✧", cls: "right-[24%] bottom-[26%]", depth: 2.6, size: "text-3xl", opacity: "opacity-20" },
  { id: "s12", char: "◯", cls: "left-[48%] top-[6%]", depth: 1.3, size: "text-2xl", opacity: "opacity-15" },
  { id: "s13", char: "▲", cls: "left-[3%] bottom-[8%]", depth: 1.1, size: "text-3xl", opacity: "opacity-15" },
  { id: "s14", char: "◆", cls: "right-[44%] bottom-[8%]", depth: 2.1, size: "text-2xl", opacity: "opacity-15" },
  { id: "s15", char: "⟐", cls: "left-[62%] top-[16%]", depth: 2.5, size: "text-3xl", opacity: "opacity-15" },
  { id: "s16", char: "⊕", cls: "left-[28%] top-[56%]", depth: 1.7, size: "text-2xl", opacity: "opacity-15" },
  { id: "s17", char: "⋆", cls: "right-[14%] bottom-[44%]", depth: 3.0, size: "text-4xl", opacity: "opacity-20" },
  { id: "s18", char: "⬣", cls: "left-[54%] bottom-[34%]", depth: 1.4, size: "text-2xl", opacity: "opacity-15" },
  { id: "s19", char: "◇", cls: "left-[2%] top-[24%]", depth: 1.6, size: "text-2xl", opacity: "opacity-20" },
  { id: "s20", char: "◈", cls: "left-[9%] top-[64%]", depth: 2.3, size: "text-3xl", opacity: "opacity-20" },
  { id: "s21", char: "⬡", cls: "left-[4%] bottom-[20%]", depth: 1.9, size: "text-2xl", opacity: "opacity-20" },
];

export default function ParallaxFloatingSymbols({
  backgroundOnly = false,
}: {
  backgroundOnly?: boolean;
}) {
  if (backgroundOnly) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <ParallaxFloating sensitivity={2.2}>
          {symbols.map(({ id, char, cls, depth, size, opacity }) => (
            <FloatingElement className={cls} depth={depth} key={id}>
              <span className={`${size} ${opacity} select-none text-[var(--text)]`}>
                {char}
              </span>
            </FloatingElement>
          ))}
        </ParallaxFloating>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-50 items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <ParallaxFloating sensitivity={2.2}>
        {symbols.map(({ id, char, cls, depth, size, opacity }) => (
          <FloatingElement className={cls} depth={depth} key={id}>
            <span className={`${size} ${opacity} select-none text-[var(--text)]`}>
              {char}
            </span>
          </FloatingElement>
        ))}
      </ParallaxFloating>
      <p className="relative z-10 text-center text-sm font-medium text-[var(--text-muted)]">
        Cursor drives each symbol at a unique depth
      </p>
    </div>
  );
}
