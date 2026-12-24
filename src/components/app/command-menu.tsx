import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useFormatForDisplay, useHotkey } from "@tanstack/react-hotkeys";
import {
  BookmarkSimpleIcon,
  BookmarksIcon,
  BookOpenIcon,
  BooksIcon,
  StackIcon,
  EyeSlashIcon,
  RssIcon,
  DiceFiveIcon,
  HashIcon,
  HeartIcon,
  ClockCounterClockwiseIcon,
  HouseIcon,
  ListMagnifyingGlassIcon,
  TranslateIcon,
  MagnifyingGlassIcon,
  GearSixIcon,
} from "@phosphor-icons/react";
import { randomId, searchQuery } from "@/lib/queries";
import { itemTitle, TITLE_LANGS, TITLE_LANG_LABELS } from "@/lib/nh-schema";
import { panic, setPref, usePrefs } from "@/lib/settings";
import { thumbUrl } from "@/lib/img";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

type Cmd = { label: string; icon: typeof MagnifyingGlassIcon; run: () => void; checked?: boolean };

/** ⌘K / Ctrl+K (or "/") palette: jump to pages, open a gallery by id, or search nhentai. */
export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const navigate = useNavigate();
  const prefs = usePrefs();
  const fmt = useFormatForDisplay();

  useHotkey("Mod+K", () => setOpen((o) => !o), { ignoreInputs: false });
  useHotkey("/", () => setOpen(true));
  // Sequences, so "G then F" jumps to favorites without opening anything.
  useHotkey(["G", "H"], () => navigate({ to: "/" }));
  useHotkey(["G", "A"], () => navigate({ to: "/library" }));
  useHotkey(["G", "F"], () => navigate({ to: "/favorites" }));
  useHotkey(["G", "L"], () => navigate({ to: "/later" }));
  useHotkey(["G", "Y"], () => navigate({ to: "/history" }));
  useHotkey(["G", "N"], () => navigate({ to: "/new" }));
  useHotkey(["G", "S"], () => navigate({ to: "/saved" }));
  useHotkey(["G", "B"], () => navigate({ to: "/shelves" }));
  useHotkey(["G", "C"], () => navigate({ to: "/collections" }));
  // Panic works everywhere, typing included, and before anything else.
  useHotkey("Shift+Escape", () => void panic(), { ignoreInputs: false });
  useHotkey("Shift+H", () => setPref("coverBlur", prefs.coverBlur === "always" ? "off" : "always"));

  // Debounce the network search; the typed text itself updates instantly.
  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const q = useInfiniteQuery({
    ...searchQuery({ q: term, sort: "popular" }),
    enabled: open && term.length > 1 && !/^\d+$/.test(term),
  });
  const results = (q.data?.pages[0]?.result ?? []).slice(0, 6);
  const idJump = /^\d{1,7}$/.test(term) ? Number(term) : null;

  const go = (fn: () => void) => {
    fn();
    setOpen(false);
    setSearch("");
  };

  const pages: Cmd[] = [
    { label: "Home", icon: HouseIcon, run: () => navigate({ to: "/" }) },
    { label: "Search", icon: MagnifyingGlassIcon, run: () => navigate({ to: "/search" }) },
    {
      label: "Search your library",
      icon: ListMagnifyingGlassIcon,
      run: () => navigate({ to: "/library" }),
    },
    { label: "Favorites", icon: HeartIcon, run: () => navigate({ to: "/favorites" }) },
    { label: "Read later", icon: BookmarkSimpleIcon, run: () => navigate({ to: "/later" }) },
    { label: "History", icon: ClockCounterClockwiseIcon, run: () => navigate({ to: "/history" }) },
    { label: "New from follows", icon: RssIcon, run: () => navigate({ to: "/new" }) },
    { label: "Saved pages", icon: BookmarksIcon, run: () => navigate({ to: "/saved" }) },
    { label: "Shelves", icon: BooksIcon, run: () => navigate({ to: "/shelves" }) },
    { label: "Collections", icon: StackIcon, run: () => navigate({ to: "/collections" }) },
    {
      label: prefs.coverBlur === "always" ? "Unblur covers" : "Blur all covers",
      icon: EyeSlashIcon,
      run: () => setPref("coverBlur", prefs.coverBlur === "always" ? "off" : "always"),
      checked: prefs.coverBlur === "always",
    },
    {
      label: prefs.incognito ? "Turn incognito off" : "Turn incognito on",
      icon: EyeSlashIcon,
      run: () => setPref("incognito", !prefs.incognito),
      checked: prefs.incognito,
    },
    { label: "Settings", icon: GearSixIcon, run: () => navigate({ to: "/settings" }) },
    {
      label: "Random gallery",
      icon: DiceFiveIcon,
      run: () =>
        randomId().then(
          (id) => navigate({ to: "/g/$id", params: { id } }),
          () => toast.add({ type: "error", title: "Could not pick a random gallery" }),
        ),
    },
  ];
  const modes: Cmd[] = (["vertical", "single", "double", "guided"] as const).map((m) => ({
    label: `Default reader mode: ${m}`,
    icon: BookOpenIcon,
    checked: prefs.mode === m,
    run: () => setPref("mode", m),
  }));
  const langs: Cmd[] = TITLE_LANGS.map((l) => ({
    label: `Titles: ${TITLE_LANG_LABELS[l]}`,
    icon: TranslateIcon,
    checked: prefs.titleLang === l,
    run: () => setPref("titleLang", l),
  }));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full max-w-72 items-center gap-2 rounded-sm border border-foreground bg-background px-3 text-sm text-muted-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <MagnifyingGlassIcon className="size-4" />
        <span className="flex-1 text-left">Search…</span>
        <kbd className="hidden rounded-sm border border-foreground bg-muted px-1.5 font-meta text-[0.625rem] text-foreground sm:inline">
          {fmt("Mod+K")}
        </kbd>
      </button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Sumi"
        description="Jump to a page, open an id, or search"
      >
        {/* nhentai ranks results itself, so cmdk must not re-filter them. */}
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search, or type a gallery id…"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {q.isFetching ? <Spinner className="mx-auto" /> : "No results."}
            </CommandEmpty>

            {idJump && (
              <CommandGroup heading="Open">
                <CommandItem
                  value={`id-${idJump}`}
                  onSelect={() => go(() => navigate({ to: "/g/$id", params: { id: idJump } }))}
                >
                  <HashIcon /> Open gallery {idJump}
                </CommandItem>
              </CommandGroup>
            )}

            {term.length > 1 && results.length > 0 && (
              <CommandGroup heading="Results">
                {results.map((r) => (
                  <CommandItem
                    key={r.id}
                    value={`g-${r.id}`}
                    onSelect={() => go(() => navigate({ to: "/g/$id", params: { id: r.id } }))}
                  >
                    <img
                      src={thumbUrl(r.thumbnail)}
                      alt=""
                      className="h-10 w-7 shrink-0 border border-foreground object-cover"
                    />
                    <span className="truncate">{itemTitle(r, prefs.titleLang)}</span>
                    <CommandShortcut>{r.num_pages}p</CommandShortcut>
                  </CommandItem>
                ))}
                <CommandItem
                  value="search-all"
                  onSelect={() => go(() => navigate({ to: "/search", search: { q: term } }))}
                >
                  <MagnifyingGlassIcon /> All results for “{term}”
                </CommandItem>
              </CommandGroup>
            )}

            <Commands heading="Go to" items={pages} filter={search} go={go} />
            <CommandSeparator />
            <Commands heading="Reader" items={modes} filter={search} go={go} keep />
            <Commands heading="Title language" items={langs} filter={search} go={go} keep />
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

/** Static commands, filtered by plain substring since cmdk filtering is off. `keep` leaves the menu open. */
function Commands({
  heading,
  items,
  filter,
  go,
  keep,
}: {
  heading: string;
  items: Cmd[];
  filter: string;
  go: (fn: () => void) => void;
  keep?: boolean;
}) {
  const shown = items.filter((i) => i.label.toLowerCase().includes(filter.trim().toLowerCase()));
  if (!shown.length) return null;
  return (
    <CommandGroup heading={heading}>
      {shown.map((i) => (
        <CommandItem
          key={i.label}
          value={i.label}
          data-checked={i.checked}
          onSelect={() => (keep ? i.run() : go(i.run))}
        >
          <i.icon /> {i.label}
        </CommandItem>
      ))}
    </CommandGroup>
  );
}
