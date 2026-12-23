import {
  useEffect,
  useRef,
  type DetailedHTMLProps,
  type HTMLAttributes,
  type RefObject,
} from "react";

/** Vendored Sakuga VFX custom elements (public/sakuga-vfx, github.com/finktheartist/sakuga-vfx @7528b25, MIT). */
type SakugaName = "button" | "toggle" | "rating" | "dial" | "progress";

// Canvas FX colours: the engine's "Manga Ink" palette with Sumi pink. CSS colours come from --sk-* in styles.css.
const PALETTE = {
  fill: "#ffffff",
  shade: "#ffb6da",
  shadeDeep: "#ff69b4",
  line: "#000000",
  ink: "#000000",
  accent: "#c71585",
  sfx: ["#000000", "#ffffff"],
};

declare global {
  interface Window {
    SakugaFX?: {
      P: typeof PALETTE;
      at: (el: Element, fx?: number, fy?: number) => { x: number; y: number };
      registerWords: (words: Record<string, readonly [number, number, string]>) => void;
      sfx: (
        word: string,
        x: number,
        y: number,
        opts?: { size?: number; rot?: number; col?: string; edge?: string },
      ) => void;
    };
  }
}

const loaded = new Set<SakugaName>();

/** Loads a Sakuga element's script once per page (client only; SSR renders the bare tag). */
export function useSakuga(name: SakugaName) {
  useEffect(() => {
    if (loaded.has(name)) return;
    loaded.add(name);
    const s = document.createElement("script");
    s.src = `/sakuga-vfx/${name}.js`;
    // Mutate P directly: SakugaFX.applyTune() would write inline --sk-* on <html> and beat ours.
    s.onload = () => window.SakugaFX && Object.assign(window.SakugaFX.P, PALETTE);
    document.head.append(s);
  }, [name]);
}

/** Custom-element events by name (React only wires DOM events it knows); the latest `fn` always runs. */
export function useSakugaEvent<E extends Event = CustomEvent>(
  ref: RefObject<HTMLElement | null>,
  type: string,
  fn: (e: E) => void,
) {
  const cb = useRef(fn);
  cb.current = fn;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const h = (e: Event) => cb.current(e as E);
    el.addEventListener(type, h);
    return () => el.removeEventListener(type, h);
  }, [ref, type]);
}

type El<P = object> = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & P;

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "sakuga-button": El<{ variant?: "secondary" }>;
      "sakuga-toggle": El<{ label: string }>;
      "sakuga-rating": El<{ label?: string; value?: number; disabled?: boolean }>;
      "sakuga-dial": El<{ value?: number }>;
      "sakuga-progress": El<{ label?: string; value?: number; "done-label"?: string }>;
    }
  }
}
