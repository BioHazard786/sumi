import { useId } from "react";
import { blurClass, usePrefs } from "@/lib/settings";
import { WORDS, type SfxWord } from "@/lib/sfx-words";
import { cn } from "@/lib/utils";

type Quad = [number, number][];
const poly = (q: Quad) => `M${q.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}Z`;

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

/** One lettered sound effect, centred on (x, y) and `w` wide. */
function Word({
  word,
  x,
  y,
  w,
  className,
}: {
  word: SfxWord;
  x: number;
  y: number;
  w: number;
  className: string;
}) {
  const [width, height, d] = WORDS[word];
  const k = w / width;
  return (
    <path
      d={d}
      transform={`translate(${x - w / 2} ${y - (height * k) / 2}) scale(${k})`}
      strokeWidth={5 / k}
      strokeLinejoin="round"
      paintOrder="stroke"
      className={className}
    />
  );
}

const BURST = Array.from({ length: 28 }, (_, i) => {
  const a = (i / 28) * 2 * Math.PI;
  const r = i % 2 ? 40 : 62;
  return `${(420 + r * 1.2 * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`;
}).join(" ");

/** Six stock doujin beats in a row, 120x100 each: R-18 mark, shock, menace, impact, silence, sparkle. */
function Beats() {
  const tone = useId();
  const dots = `url(#${tone})`;
  const eye = (x: number) => (
    <g key={x} transform={`translate(${x} 52)`}>
      <path
        d="M-19 -6Q0 -26 19 -6L22 -12M-13 14Q0 20 13 14"
        fill="none"
        stroke="#000"
        strokeWidth="5"
      />
      <ellipse rx="10" ry="15" />
      <circle cx="-3" cy="-6" r="4.5" fill="#fff" />
      <circle cx="4" cy="7" r="2" fill="#fff" />
      <path d="M-20 -26L14 -31" stroke="#000" strokeWidth="4" />
    </g>
  );
  return (
    <>
      <pattern id={tone} width="5" height="5" patternUnits="userSpaceOnUse">
        <circle cx="1.2" cy="1.2" r="1" />
        <circle cx="3.7" cy="3.7" r="1" />
      </pattern>
      <rect width="120" height="100" fill={dots} />
      <circle cx="62" cy="50" r="34" className="fill-primary" stroke="#000" strokeWidth="4" />
      <text x="62" y="62" textAnchor="middle" className="font-display" fontSize="34">
        R-18
      </text>

      <path
        d="M120 0L150 24M160 0L172 16M208 0L200 16M240 6L218 24M120 100L146 82M240 100L216 82M176 100L179 88"
        stroke="#000"
        strokeWidth="3"
      />
      {[152, 206].map(eye)}
      <path
        d="M228 36C222 46 222 52 228 52S234 46 228 36Z"
        className="fill-secondary"
        stroke="#000"
        strokeWidth="2"
      />

      <rect x="240" width="120" height="100" />
      <Word word="gogo" x={300} y={50} w={100} className="fill-primary stroke-background" />

      <rect x="360" width="120" height="100" fill={dots} />
      <polygon points={BURST} fill="#fff" stroke="#000" strokeWidth="3" />
      <Word word="don" x={420} y={50} w={70} className="fill-primary stroke-foreground" />

      <path d="M480 62H600V100H480Z" fill={dots} />
      <ellipse cx="540" cy="46" rx="40" ry="24" fill="#fff" stroke="#000" strokeWidth="3" />
      {[522, 540, 558].map((x) => (
        <circle key={x} cx={x} cy="46" r="4" />
      ))}

      <rect x="600" width="120" height="100" className="fill-secondary" />
      {[
        [630, 22, 14],
        [694, 78, 16],
        [700, 24, 9],
        [622, 80, 8],
      ].map(([x, y, r]) => (
        <path
          key={x}
          d={`M${x} ${y! - r!}Q${x} ${y} ${x! + r!} ${y}Q${x} ${y} ${x} ${y! + r!}Q${x} ${y} ${x! - r!} ${y}Q${x} ${y} ${x} ${y! - r!}`}
          fill="#fff"
          stroke="#000"
          strokeWidth="2"
        />
      ))}
      <Word word="kira" x={660} y={50} w={74} className="fill-foreground stroke-background" />

      {[120, 240, 360, 480, 600].map((x) => (
        <g key={x}>
          <path d={`M${x + 7} -5L${x - 7} 105`} stroke="#000" strokeWidth="9" />
          <path d={`M${x + 7} -5L${x - 7} 105`} stroke="#fff" strokeWidth="5" />
        </g>
      ))}
    </>
  );
}

type Art = "beats" | "speed";

function Drawing({ art }: { art: Art }) {
  return (
    <svg
      aria-hidden
      viewBox={art === "beats" ? "0 0 720 100" : "0 0 300 300"}
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 size-full bg-background"
    >
      {art === "speed" ? <path d={SPEED} /> : <Beats />}
    </svg>
  );
}

/** Real pages or covers as the art, side by side (or stacked), under the cover blur setting. */
function Pictures({ srcs, stacked }: { srcs: readonly string[]; stacked?: boolean }) {
  const { coverBlur } = usePrefs();
  return (
    <div className={cn("absolute inset-0 flex gap-1 bg-background", stacked && "flex-col")}>
      {srcs.map((src) => (
        <span
          key={src}
          className="min-h-0 min-w-0 flex-1 overflow-hidden border-2 border-foreground bg-muted"
        >
          <img
            src={src}
            alt=""
            loading="lazy"
            className={cn("size-full object-cover", blurClass(coverBlur))}
          />
        </span>
      ))}
    </div>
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
  pictures,
  stacked,
  className,
  children,
}: {
  shape?: Shape;
  wide?: Shape;
  art?: Art;
  /** Image URLs to use as the art; an empty list falls back to `art`. */
  pictures?: readonly string[];
  /** Pictures on top of each other instead of side by side. */
  stacked?: boolean;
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
          {(art || !!pictures?.length) && (
            <div
              className="absolute inset-0"
              style={{ clipPath: `polygon(${points!.replace(/[\d.]+/g, "$&%")})` }}
            >
              {pictures?.length ? (
                <Pictures srcs={pictures} stacked={stacked} />
              ) : (
                art && <Drawing art={art} />
              )}
            </div>
          )}
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            <polygon
              points={points}
              className={cn(
                "stroke-foreground",
                art || pictures?.length ? "fill-none" : "fill-background",
              )}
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
