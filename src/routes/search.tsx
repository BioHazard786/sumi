import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { searchQuery } from "@/lib/queries";
import { SORTS } from "@/lib/nh-schema";
import { pushRecent, setPref, usePrefs } from "@/lib/settings";
import { InfiniteGalleries } from "@/components/app/gallery-grid";
import { SearchBox } from "@/components/app/search-box";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const searchSchema = z.object({
  q: z.string().catch("").default(""),
  sort: z.enum(SORTS).catch("date").default("date"),
});

const SORT_LABELS = {
  date: "Newest",
  popular: "All time",
  "popular-today": "Today",
  "popular-week": "Week",
  "popular-month": "Month",
} as const;

export const Route = createFileRoute("/search")({
  validateSearch: searchSchema,
  component: Search,
});

function Search() {
  const { q, sort } = Route.useSearch();
  const navigate = useNavigate({ from: "/search" });
  const { hideRead } = usePrefs();
  const set = (patch: Partial<{ q: string; sort: (typeof SORTS)[number] }>) => {
    if (patch.q) pushRecent(patch.q);
    navigate({ search: (s) => ({ ...s, ...patch }), replace: true });
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-6xl leading-none">Search</h1>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox q={q} onChange={(q) => set({ q })} />
        <ToggleGroup
          variant="outline"
          spacing={0}
          aria-label="Sort"
          value={[sort]}
          onValueChange={([s]) => s && set({ sort: s as (typeof SORTS)[number] })}
        >
          {SORTS.map((s) => (
            <ToggleGroupItem key={s} value={s}>
              {SORT_LABELS[s]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Toggle
          variant="outline"
          pressed={hideRead}
          onPressedChange={(v) => setPref("hideRead", v)}
        >
          Hide read
        </Toggle>
      </div>
      <InfiniteGalleries options={searchQuery({ q, sort })} hideRead={hideRead} />
    </div>
  );
}
