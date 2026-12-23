import { thumbUrl } from "@/lib/img";
import type { ListItem } from "@/lib/nh-schema";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";

/** For the link around a StackTile. */
export const tileClass =
  "group flex flex-col gap-3 border-2 border-foreground bg-background p-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none";

/** A shelf or collection: up to three covers fanned like a stack, the first on top. */
export function StackTile({ name, items }: { name: string; items: readonly ListItem[] }) {
  const { coverBlur } = usePrefs();
  const covers = items.slice(0, 3).reverse();
  const turn = ["-rotate-6 -translate-x-3", "rotate-3 translate-x-2", "rotate-0"].slice(
    -covers.length,
  );
  return (
    <>
      <div className="relative grid aspect-[250/353] place-items-center overflow-hidden bg-muted">
        {covers.map((i, n) => (
          <img
            key={i.id}
            src={thumbUrl(i.thumbnail)}
            alt=""
            loading="lazy"
            className={cn(
              "absolute h-[82%] w-auto border-2 border-foreground object-cover shadow-[-3px_3px_0_var(--color-foreground)] transition-transform group-hover:scale-[1.03]",
              turn[n],
              blurClass(coverBlur),
            )}
          />
        ))}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-display text-2xl leading-none tracking-wide">{name}</span>
        <span className="shrink-0 font-meta text-xs text-muted-foreground">{items.length}</span>
      </div>
    </>
  );
}
