import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { imgServerCount, imgUrl } from "@/lib/img";
import type { Page } from "@/lib/nh-schema";
import { WHOLE, type Rect } from "@/lib/scan";
import { cn } from "@/lib/utils";

/** A page image that tries every image server before giving up, then offers a retry in its place. */
export function PageImg({
  page,
  crop,
  className,
  style,
  draggable,
}: {
  page: Page;
  /** The part to show. Undefined never trims; null is whole for now, and may still get a crop. */
  crop?: Rect | null;
  className?: string;
  style?: React.CSSProperties;
  draggable?: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  if (attempt >= imgServerCount())
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation(); // not a tap on the page: that would turn it
          setAttempt(0);
        }}
        style={{ aspectRatio: `${page.width} / ${page.height}`, ...style }}
        className={cn(
          className,
          "grid w-full place-content-center justify-items-center gap-2 bg-neutral-800 font-meta text-sm text-white",
        )}
      >
        <ArrowClockwiseIcon className="size-8" />
        Page {page.number} didn't load. Tap to retry
      </button>
    );
  const src = imgUrl(page.path, attempt);
  const onError = () => setAttempt((a) => a + 1);
  if (crop !== undefined) {
    const { x, y, w, h } = crop ?? WHOLE;
    const [pw, ph] = [page.width, page.height];
    // An SVG is sized like an image, by its own ratio, and a crop only changes what it looks at.
    // Where the box is roomier than the crop, the page's own margin shows instead of a bar.
    return (
      <svg
        role="img"
        aria-label={`Page ${page.number}`}
        viewBox={`${x * pw} ${y * ph} ${w * pw} ${h * ph}`}
        width={w * pw}
        height={h * ph}
        style={style}
        className={cn("h-auto max-w-full", className)}
      >
        <image href={src} width={pw} height={ph} onError={onError} />
      </svg>
    );
  }
  return (
    <img
      data-own-retry
      src={src}
      onError={onError}
      alt={`Page ${page.number}`}
      width={page.width}
      height={page.height}
      draggable={draggable}
      style={style}
      className={className}
    />
  );
}
