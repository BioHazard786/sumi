import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { imgServerCount, imgUrl } from "@/lib/img";
import type { Page } from "@/lib/nh-schema";
import { cn } from "@/lib/utils";

/** A page image that tries every image server before giving up, then offers a retry in its place. */
export function PageImg({
  page,
  className,
  style,
  draggable,
}: {
  page: Page;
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
  return (
    <img
      src={imgUrl(page.path, attempt)}
      onError={() => setAttempt((a) => a + 1)}
      alt={`Page ${page.number}`}
      width={page.width}
      height={page.height}
      draggable={draggable}
      style={style}
      className={className}
    />
  );
}
