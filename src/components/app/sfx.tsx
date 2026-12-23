import { useEffect, useRef } from "react";
import { WORDS, type SfxWord } from "@/lib/sfx-words";
import { cn } from "@/lib/utils";

/**
 * Static katakana lettering, inline SVG (renders on the server, no script). Height follows the
 * font size (1em). `pink` is the comic-badge look: pink fill, black outline.
 */
export function Sfx({
  word,
  tone = "ink",
  className,
}: {
  word: SfxWord;
  tone?: "ink" | "pink";
  className?: string;
}) {
  const [w, h, d] = WORDS[word];
  const e = w * 0.036; // outline half-width, as the engine paints it
  return (
    <svg
      aria-hidden
      viewBox={`${-e} ${-e} ${w + 2 * e} ${h + 2 * e}`}
      className={cn(
        "inline-block h-[1em] w-auto",
        tone === "pink" ? "fill-primary stroke-foreground" : "fill-foreground stroke-background",
        className,
      )}
    >
      <path d={d} strokeWidth={2 * e} strokeLinejoin="round" paintOrder="stroke" />
    </svg>
  );
}

/** Pops a word over `el` on the Sakuga canvas. No-op until a Sakuga script has loaded, and under reduced motion. */
export function pop(word: SfxWord, el: Element, pink = false) {
  const fx = window.SakugaFX;
  if (!fx) return;
  fx.registerWords({ [word]: WORDS[word] });
  const { x, y } = fx.at(el, 1, 0); // top-right corner, in the engine's page coordinates
  fx.sfx(word, x, y, pink ? { col: "#ff69b4", edge: "#000000" } : {});
}

/**
 * Red hanko seal, 読了 ("finished") by default: the READ badge on cards, and with `slam` it stamps
 * in once (motion-safe) with a pink ドン!. One character makes a language seal (英, 日, 中).
 */
export function Stamp({
  slam,
  label = "Finished",
  children = "読了",
  className,
}: {
  slam?: boolean;
  label?: string;
  children?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (slam && ref.current) pop("don", ref.current, true);
  }, [slam]);
  return (
    <span
      ref={ref}
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "inline-grid aspect-square -rotate-12 place-items-center rounded-full border-[0.1em] border-current bg-background/80 p-[0.2em] leading-none font-bold text-[#d7263d]",
        slam && "motion-safe:animate-[stamp_420ms_cubic-bezier(.2,1.6,.4,1)_both]",
        className,
      )}
    >
      {children}
    </span>
  );
}

// 12-point starburst, alternating outer and inner radius.
const STAR = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * 2 * Math.PI;
  const r = i % 2 ? 36 : 50;
  return `${(50 + r * Math.cos(a)).toFixed(1)}% ${(50 + r * Math.sin(a)).toFixed(1)}%`;
}).join(",");

/** Comic starburst badge: NEW on the follow feed, the unread count in the rail. */
export function Burst({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      style={{ clipPath: `polygon(${STAR})` }}
      className={cn(
        "inline-grid min-w-[2.6em] aspect-square place-items-center bg-primary p-[0.5em] font-comic leading-none text-primary-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}
