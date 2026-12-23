import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FunnelIcon, MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { TAG_TYPES, type TagType } from "@/lib/nh-schema";
import {
  addTokens,
  describe,
  FILTER_PRESETS,
  parse,
  serialize,
  splitInput,
  tokenKey,
  type Token,
} from "@/lib/query";
import { tagSuggestQuery } from "@/lib/queries";
import { usePrefs } from "@/lib/settings";
import { cn, formatCount } from "@/lib/utils";
import {
  Autocomplete,
  AutocompleteCollection,
  AutocompleteContent,
  AutocompleteGroup,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteLabel,
  AutocompleteList,
} from "@/components/ui/autocomplete";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupButton } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";

/** One row in the suggestion popup. `str` is the query text it adds when picked. */
type Opt = {
  key: string;
  str: string;
  label: string;
  type?: TagType;
  neg?: boolean;
  count?: number;
};

/**
 * The search query as chips plus a text box. Picking a suggestion, or pressing Enter, turns
 * what was typed into chips (`a:foo`, `-tag:bar`, `pages:>20` all work); a chip's label flips it
 * to an exclusion. The query string in the URL stays the single source of truth.
 */
export function SearchBox({ q, onChange }: { q: string; onChange: (q: string) => void }) {
  const tokens = parse(q);
  const { recent } = usePrefs();
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState("");
  const anchor = useRef<HTMLDivElement>(null);

  const commit = (next: Token[]) => onChange(serialize(next));
  const add = (text: string) => {
    const t = parse(text);
    if (t.length) commit(addTokens(tokens, t));
    setDraft("");
  };

  useEffect(() => {
    const t = setTimeout(() => setDebounced(draft), 200);
    return () => clearTimeout(t);
  }, [draft]);

  const typed = splitInput(draft);
  const look = splitInput(debounced);
  // A ":" left over means a filter (pages:>20) or unknown field, not a tag name.
  const enabled = !!draft.trim() && look.text.length >= 2 && !look.text.includes(":");
  const tags = useQuery({
    ...tagSuggestQuery(look.text.slice(0, 100), look.type),
    enabled,
    placeholderData: keepPreviousData,
  });

  const have = new Set(tokens.map(tokenKey));
  const options: Opt[] = draft.trim()
    ? ((enabled && tags.data) || [])
        .filter((t) => (TAG_TYPES as readonly string[]).includes(t.type))
        .map((t) => {
          const tok: Token = { kind: "tag", type: t.type as TagType, name: t.name, neg: typed.neg };
          return {
            key: `${t.type}:${t.id}`,
            str: serialize([tok]),
            label: t.name,
            type: tok.type,
            neg: typed.neg,
            count: t.count,
            have: have.has(tokenKey(tok)),
          };
        })
        .filter((o) => !o.have)
    : recent.map((r) => ({
        key: `recent:${r}`,
        str: r,
        label: parse(r)
          .map((t) => (t.kind !== "filter" && t.neg ? "− " : "") + describe(t))
          .join(" · "),
      }));
  const groups = options.length
    ? [{ value: draft.trim() ? "Tags" : "Recent", items: options }]
    : [];

  return (
    <form
      className="flex min-w-64 flex-1 items-start gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        add(draft);
      }}
    >
      <Autocomplete
        items={groups}
        filter={null}
        value={draft}
        open={open && options.length > 0}
        onOpenChange={setOpen}
        openOnInputClick
        itemToStringValue={(o: Opt) => o.str}
        onValueChange={(v, { reason }) => {
          if (reason !== "item-press") return setDraft(v);
          // Recents are only listed while the box is empty: they replace the whole query.
          if (draft.trim()) add(v);
          else onChange(v);
          setDraft("");
          setOpen(false);
        }}
      >
        <InputGroup
          ref={anchor}
          className="h-auto min-h-9 flex-1 flex-wrap gap-1 border-foreground py-1"
        >
          <InputGroupAddon>
            <MagnifyingGlassIcon />
          </InputGroupAddon>
          {tokens.map((t, i) => (
            <Chip
              // Index too: a hand-written URL can hold the same chip twice.
              key={`${i}:${tokenKey(t)}`}
              token={t}
              onFlip={() =>
                commit(
                  tokens.map((x) => (x === t && x.kind !== "filter" ? { ...x, neg: !x.neg } : x)),
                )
              }
              onRemove={() => commit(tokens.filter((x) => x !== t))}
            />
          ))}
          <AutocompleteInput
            className="h-7 min-w-32 basis-32 px-1"
            placeholder={tokens.length ? "" : "Tags, words, a:artist, -exclude, pages:>20"}
            aria-label="Search"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !draft && tokens.length) commit(tokens.slice(0, -1));
            }}
          />
          <InputGroupAddon align="inline-end">
            {tags.isFetching && <Spinner />}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<InputGroupButton size="icon-xs" aria-label="Filters" />}
              >
                <FunnelIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {FILTER_PRESETS.map((p) => (
                  <DropdownMenuItem
                    key={p.label}
                    onClick={() => commit(addTokens(tokens, [p.token]))}
                  >
                    {p.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {tokens.length > 0 && (
              <InputGroupButton
                size="icon-xs"
                aria-label="Clear search"
                onClick={() => onChange("")}
              >
                <XIcon />
              </InputGroupButton>
            )}
          </InputGroupAddon>
        </InputGroup>
        <AutocompleteContent anchor={anchor}>
          <AutocompleteList>
            {(group: { value: string; items: Opt[] }) => (
              <AutocompleteGroup key={group.value} items={group.items}>
                <AutocompleteLabel>{group.value}</AutocompleteLabel>
                <AutocompleteCollection>
                  {(o: Opt) => (
                    <AutocompleteItem key={o.key} value={o}>
                      {o.type && (
                        <span className="w-16 shrink-0 font-meta text-xs text-muted-foreground">
                          {o.type}
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate">
                        {o.neg && "− "}
                        {o.label}
                      </span>
                      {o.count !== undefined && (
                        <span className="font-meta text-xs text-muted-foreground">
                          {formatCount(o.count)}
                        </span>
                      )}
                    </AutocompleteItem>
                  )}
                </AutocompleteCollection>
              </AutocompleteGroup>
            )}
          </AutocompleteList>
        </AutocompleteContent>
      </Autocomplete>
      <button type="submit" hidden />
    </form>
  );
}

function Chip({
  token,
  onFlip,
  onRemove,
}: {
  token: Token;
  onFlip: () => void;
  onRemove: () => void;
}) {
  const neg = token.kind !== "filter" && token.neg;
  const label = describe(token);
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-md border text-xs",
        neg ? "border-destructive/50 bg-destructive/10 text-destructive" : "bg-muted",
      )}
    >
      {token.kind === "filter" ? (
        <span className="px-1.5">{label}</span>
      ) : (
        <button
          type="button"
          aria-pressed={neg}
          title={neg ? "Excluded: click to include" : "Click to exclude"}
          className="h-full rounded-l-md px-1.5 hover:bg-foreground/10"
          onClick={onFlip}
        >
          {neg && "− "}
          {label}
        </button>
      )}
      <button
        type="button"
        aria-label={`Remove ${label}`}
        className="h-full rounded-r-md px-1 opacity-60 hover:bg-foreground/10 hover:opacity-100"
        onClick={onRemove}
      >
        <XIcon className="size-3" />
      </button>
    </span>
  );
}
