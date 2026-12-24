import { useIsOffline } from "@/components/app/action-buttons";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef } from "react";
import { Choice } from "@/components/app/choice";
import { Versions } from "@/components/app/versions";
import { useSakuga, useSakugaEvent } from "@/components/app/sakuga";
import { db } from "@/lib/db";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { imgUrl, thumbUrl } from "@/lib/img";
import type { Gallery } from "@/lib/nh-schema";
import { setPref, type Prefs } from "@/lib/settings";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { SetLayout } from "./toolbar";

export type Panel = "settings" | "pages" | null;

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1.5">
    <p className="font-comic text-base tracking-wide">{label}</p>
    {children}
  </div>
);

const ON_OFF: [boolean, string][] = [
  [true, "On"],
  [false, "Off"],
];

/** Every reader option in one place; the toolbar keeps only the ones changed mid-read. */
export function SettingsPanel({
  prefs,
  versions,
  page,
  total,
  open,
  onClose,
  onLayout,
  onUseForAll,
}: {
  prefs: Prefs;
  onLayout: SetLayout;
  /** Makes this gallery's layout the default; absent when it already is. */
  onUseForAll?: () => void;
  /** This gallery in other languages or uploads. */
  versions: React.ComponentProps<typeof Versions>["items"];
  page: number;
  total: number;
  open: boolean;
  onClose: () => void;
}) {
  const paged = prefs.mode !== "vertical";
  const mobile = useIsMobile();
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={mobile ? "bottom" : "right"} className="gap-0 max-md:max-h-[85dvh]">
        <SheetHeader>
          <SheetTitle className="font-display text-3xl">Reader</SheetTitle>
        </SheetHeader>
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]",
            // Every row fills the width in equal parts, so none can be wider than the screen.
            "[&_[data-slot=toggle-group-item]]:min-w-0 [&_[data-slot=toggle-group-item]]:flex-1 max-md:[&_[data-slot=toggle-group-item]]:h-11 [&_[data-slot=toggle-group]]:w-full",
          )}
        >
          <Versions items={versions} reading={{ page, total }} />
          <Field label="Mode">
            <Choice
              k="mode"
              onChange={(v) => onLayout("mode", v)}
              value={prefs.mode}
              options={[
                ["vertical", "Vertical"],
                ["single", "Single"],
                ["double", "Double"],
              ]}
            />
          </Field>
          <Field label="Fit">
            <Choice
              k="fit"
              onChange={(v) => onLayout("fit", v)}
              value={prefs.fit}
              options={[
                ["height", "Screen"],
                ["width", "Width"],
                ["original", "1:1"],
              ]}
            />
          </Field>
          {paged && (
            <Field label="Direction">
              <Choice
                k="dir"
                onChange={(v) => onLayout("dir", v)}
                value={prefs.dir}
                options={[
                  ["ltr", "Left to right"],
                  ["rtl", "Right to left"],
                ]}
              />
            </Field>
          )}
          {prefs.mode === "double" && (
            <Field label="Cover on its own">
              <Choice
                k="coverAlone"
                onChange={(v) => onLayout("coverAlone", v)}
                value={prefs.coverAlone}
                options={ON_OFF}
              />
            </Field>
          )}
          {onUseForAll && (
            <Button variant="outline" onClick={onUseForAll}>
              Use this layout for all galleries
            </Button>
          )}
          <Field label="Trim margins">
            <Choice k="trim" value={prefs.trim} options={ON_OFF} />
          </Field>
          {paged ? (
            <Field label="Tap edges to turn pages">
              <Choice k="tapZones" value={prefs.tapZones} options={ON_OFF} />
            </Field>
          ) : (
            <Field label="Gap between pages">
              <Choice k="gap" value={prefs.gap} options={ON_OFF} />
            </Field>
          )}
          <Field label="Background">
            <Choice
              k="bg"
              value={prefs.bg}
              options={[
                ["black", "Black"],
                ["gray", "Gray"],
                ["white", "White"],
              ]}
            />
          </Field>
          <Field
            label={
              paged ? `Autoplay: ${prefs.autoSeconds}s a page` : `Autoplay: ${prefs.autoSpeed} px/s`
            }
          >
            <SpeedDial paged={paged} prefs={prefs} />
          </Field>
          <Field label="Dim pages">
            <Choice
              k="dim"
              value={prefs.dim}
              options={[
                [0, "Off"],
                [0.25, "25%"],
                [0.5, "50%"],
                [0.75, "75%"],
              ]}
            />
          </Field>
          <Field label="Sepia">
            <Choice k="sepia" value={prefs.sepia} options={ON_OFF} />
          </Field>
        </div>
      </SheetContent>
    </Sheet>
  );
}

type DialEl = HTMLElement & { value: number; setValue(v: number, fx: boolean): void };

// The Overdrive dial runs 0 to 2 in tenths; redline is the fastest autoplay.
const toDial = (paged: boolean, p: Prefs) =>
  paged ? (30 - p.autoSeconds) / 14 : (p.autoSpeed - 20) / 190;
const fromDial = (paged: boolean, v: number) =>
  paged ? Math.round(30 - v * 14) : Math.round((20 + v * 190) / 10) * 10;

/** Autoplay speed on the Sakuga tachometer: seconds a page when paged, px/s when vertical. */
function SpeedDial({ paged, prefs }: { paged: boolean; prefs: Prefs }) {
  useSakuga("dial");
  const ref = useRef<DialEl>(null);
  // setValue emits `change` too; this keeps our own sync from writing the pref back rounded.
  const quiet = useRef(false);
  useSakugaEvent<CustomEvent<{ value: number }>>(ref, "change", (e) => {
    if (!quiet.current)
      setPref(paged ? "autoSeconds" : "autoSpeed", fromDial(paged, e.detail.value));
  });
  const target = toDial(paged, prefs);
  useEffect(() => {
    let live = true;
    // It has no value attribute, and `.value` set before the script loads would shadow the setter.
    customElements.whenDefined("sakuga-dial").then(() => {
      const el = ref.current;
      // It ships Calm / Turbo / Overdrive demo buttons; here it's driven by dragging the needle only.
      const root = el?.shadowRoot;
      if (root && !root.querySelector("style[data-sumi]")) {
        const css = Object.assign(document.createElement("style"), {
          textContent: ".presets{display:none}",
        });
        css.dataset.sumi = "";
        root.append(css);
      }
      if (!live || !el || Math.abs(el.value - target) < 0.05) return;
      quiet.current = true;
      el.setValue(target, false);
      quiet.current = false;
    });
    return () => {
      live = false;
    };
  }, [target]);
  return <sakuga-dial ref={ref} />;
}

/** Every page at a glance; picking one jumps there. */
export function PagesPanel({
  g,
  page,
  open,
  onClose,
  onGo,
}: {
  g: Gallery;
  page: number;
  open: boolean;
  onClose: () => void;
  onGo: (page: number) => void;
}) {
  // Offline copies skip page thumbnails; the saved pages stand in for them.
  const offline = useIsOffline(g.id);
  const saved = useLiveQuery(() => db.bookmarks.where("id").equals(g.id).toArray(), [g.id], []);
  const marked = new Set(saved.map((b) => b.page));
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="max-h-[80svh]">
        <SheetHeader>
          <SheetTitle className="font-display text-3xl">
            Pages{" "}
            <span className="font-meta text-sm text-muted-foreground">
              {page} / {g.num_pages}
            </span>
          </SheetTitle>
        </SheetHeader>
        <ul className="grid grid-cols-4 gap-2 overflow-y-auto px-4 pb-6 sm:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]">
          {g.pages.map((p) => (
            <li key={p.number}>
              <button
                type="button"
                // Opens scrolled to where the reader is.
                ref={
                  p.number === page ? (el) => el?.scrollIntoView({ block: "center" }) : undefined
                }
                aria-current={p.number === page ? "page" : undefined}
                onClick={() => {
                  onGo(p.number);
                  onClose();
                }}
                className="group relative block w-full"
              >
                <img
                  src={offline ? imgUrl(p.path) : thumbUrl(p.thumbnail)}
                  alt={`Page ${p.number}`}
                  loading="lazy"
                  width={p.width}
                  height={p.height}
                  style={{ aspectRatio: `${p.width} / ${p.height}` }}
                  className={cn(
                    "w-full border border-foreground bg-muted object-cover group-hover:ring-2 group-hover:ring-primary",
                    p.number === page && "ring-4 ring-primary",
                  )}
                />
                <span className="absolute right-1 bottom-1 bg-background px-1 font-meta text-[0.625rem]">
                  {p.number}
                </span>
                {marked.has(p.number) && (
                  <span
                    aria-label="Saved page"
                    className="absolute top-0 left-0 size-0 border-t-[1.25rem] border-r-[1.25rem] border-t-primary border-r-transparent"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
