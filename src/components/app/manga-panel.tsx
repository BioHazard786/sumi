import { useId } from "react";
import { cn } from "@/lib/utils";

type Quad = [number, number][];
const poly = (q: Quad) => `M${q.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}Z`;

/** A tower block seen from below: rows of windows on a wall that narrows into the distance. */
const CITY = (() => {
  // Wall coordinates (0 to 1) to the 600x300 drawing.
  const at = (u: number, v: number): [number, number] => {
    const x = 600 * u ** 0.8;
    const top = -90 + 0.22 * x;
    return [x, top + v * (420 - 0.3 * x)];
  };
  const rect = (u: number, v: number, w: number, h: number): Quad => [
    at(u, v),
    at(u + w, v),
    at(u + w, v + h),
    at(u, v + h),
  ];
  let frames = "";
  let glass = "";
  let shade = "";
  let floors = "";
  for (let row = 0; row < 7; row++) {
    const v = row / 7;
    floors += `M${at(0, v)}L${at(1, v)}`;
    for (let col = 0; col < 10; col++) {
      const u = col / 10 + 0.025;
      frames += poly(rect(u, v + 0.035, 0.05, 0.085));
      shade += poly(rect(u, v + 0.035, 0.05, 0.018)) + poly(rect(u, v + 0.035, 0.009, 0.085));
      if ((row * 3 + col * 5) % 4) glass += poly(rect(u + 0.009, v + 0.053, 0.041, 0.067));
    }
  }
  const pillars = Array.from({ length: 10 }, (_, c) =>
    poly(rect(c / 10 + 0.082, 0, 0.018, 1)),
  ).join("");
  return { frames, glass, shade, floors, pillars };
})();

/** Focus lines: ink wedges racing in from the edge towards the middle. */
const SPEED = Array.from({ length: 72 }, (_, i) => {
  const a = ((i + ((i * 7) % 5) / 6) / 72) * 2 * Math.PI;
  const w = 0.008 + ((i * 11) % 7) * 0.004;
  const r = 62 + ((i * 37) % 53);
  const p = (ang: number, d: number): [number, number] => [
    150 + Math.cos(ang) * d,
    150 + Math.sin(ang) * d,
  ];
  return poly([p(a - w, 260), p(a + w, 260), p(a, r)]);
}).join("");

type Art = "city" | "speed";

function Drawing({ art, ...props }: { art: Art } & React.ComponentProps<"svg">) {
  const tone = useId();
  return (
    <svg
      aria-hidden
      viewBox={art === "city" ? "0 0 600 300" : "0 0 300 300"}
      preserveAspectRatio="xMidYMid slice"
      {...props}
    >
      <rect width="600" height="300" className="fill-background" />
      {art === "speed" ? (
        <path d={SPEED} />
      ) : (
        <>
          <pattern id={tone} width="4" height="4" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.8" />
            <circle cx="3" cy="3" r="0.8" />
          </pattern>
          <path d={CITY.pillars} fill={`url(#${tone})`} />
          <path d={CITY.pillars + CITY.floors} fill="none" stroke="currentColor" />
          <path d={CITY.glass} fill={`url(#${tone})`} />
          <path d={CITY.shade} />
          <path d={CITY.frames} fill="none" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
}

/** Corners as percentages, clockwise from the top left: "0 0,100 0,90 100,0 100". */
type Shape = string;
const RECT: Shape = "0 0,100 0,100 100,0 100";

/**
 * A manga panel with any straight-sided outline. Only the art is cut to the outline: children may
 * stick out of it, which is the point. Without children it's a slab to put behind something else.
 * `wide` is the outline from `md` up.
 */
export function MangaPanel({
  shape = RECT,
  wide = shape,
  art,
  className,
  children,
}: {
  shape?: Shape;
  wide?: Shape;
  art?: Art;
  className?: string;
  children?: React.ReactNode;
}) {
  const sizes =
    wide === shape
      ? [[shape, ""]]
      : [
          [shape, "md:hidden"],
          [wide, "max-md:hidden"],
        ];
  return (
    <div className={cn("relative isolate", className)} aria-hidden={children ? undefined : true}>
      {sizes.map(([points, at]) => (
        <div key={at} className={cn("pointer-events-none absolute inset-0 -z-10", at)}>
          {art && (
            <Drawing
              art={art}
              className="absolute inset-0 size-full"
              style={{
                clipPath: `polygon(${points!.replace(/[\d.]+/g, "$&%")})`,
              }}
            />
          )}
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            <polygon
              points={points}
              className={cn("stroke-foreground", art ? "fill-none" : "fill-background")}
              strokeWidth="2"
              strokeLinejoin="miter"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      ))}
      {children}
    </div>
  );
}

/** Speech bubble; the tail points down, or down-left with `left`. */
export function Bubble({
  left,
  className,
  children,
}: {
  left?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "relative inline-block rounded-[50%] border-2 border-foreground bg-background px-6 py-3 text-center font-comic text-lg leading-tight tracking-wide",
        className,
      )}
    >
      {children}
      <svg
        aria-hidden
        viewBox="0 0 20 18"
        className={cn(
          "absolute top-[calc(100%-5px)] h-4.5 w-5",
          left ? "left-1/4" : "right-1/4 -scale-x-100",
        )}
      >
        <path
          d="M3 0C5 8 4 13 1 17C9 14 14 9 16 0"
          className="fill-background stroke-foreground"
          strokeWidth="2"
        />
      </svg>
    </span>
  );
}
