import { thumbUrl } from "@/lib/img";
import type { ListItem } from "@/lib/nh-schema";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { Mascot } from "./mascot";

/** For the link around a StackTile. */
export const tileClass =
  "group flex flex-col gap-3 border-2 border-foreground bg-background p-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none";

// Back to front. Hover opens the stack a little.
const FAN = [
  "-rotate-6 -translate-x-[7%] motion-safe:group-hover:-rotate-[9deg]",
  "rotate-[4deg] translate-x-[6%] motion-safe:group-hover:rotate-[7deg]",
  "motion-safe:group-hover:-translate-y-1",
];

/** A shelf or collection: up to three covers fanned like a stack, the first on top. */
export function StackTile({ name, items }: { name: string; items: readonly ListItem[] }) {
  const { coverBlur } = usePrefs();
  const covers = items.slice(0, 3).reverse();
  return (
    <>
      <div className="relative grid aspect-[250/353] place-items-center overflow-hidden bg-muted">
        <div className="halftone absolute inset-0 text-foreground/10" aria-hidden />
        {covers.map((i, n) => (
          <span
            key={i.id}
            className={cn(
              "absolute aspect-[250/353] w-[74%] overflow-hidden border-2 border-foreground bg-muted shadow-[-3px_3px_0_var(--color-foreground)] transition-[rotate,translate] duration-200",
              FAN[n + 3 - covers.length],
            )}
          >
            <img
              src={thumbUrl(i.thumbnail)}
              alt=""
              loading="lazy"
              className={cn("size-full object-cover object-top", blurClass(coverBlur))}
            />
          </span>
        ))}
        {!covers.length && <Mascot pose="sleep" className="relative w-1/2" />}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-display text-2xl leading-none tracking-wide">{name}</span>
        <span className="shrink-0 font-meta text-xs text-muted-foreground">{items.length}</span>
      </div>
    </>
  );
}
