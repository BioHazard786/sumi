import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PlusIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import type { Tag } from "@/lib/nh-schema";
import { tagSuggestQuery } from "@/lib/queries";
import { formatCount } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

export const tagLabel = (t: { type: string; name: string }) =>
  t.type === "tag" ? t.name : `${t.type}: ${t.name}`;

/** Finds any artist, group or tag by name; picking one hands it over and clears the box. */
export function TagPicker({
  label,
  have,
  onPick,
}: {
  label: string;
  /** Ids already picked, left out of the matches. */
  have: ReadonlySet<number>;
  onPick: (t: Tag) => void;
}) {
  const [draft, setDraft] = useState("");
  const [look, setLook] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setLook(draft.trim()), 200);
    return () => clearTimeout(t);
  }, [draft]);
  const found = useQuery({
    ...tagSuggestQuery(look.slice(0, 100)),
    enabled: look.length >= 2,
    placeholderData: keepPreviousData,
  });
  const options = look.length >= 2 ? (found.data ?? []).filter((t) => !have.has(t.id)) : [];
  return (
    <>
      <div className="flex items-center gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={label}
          aria-label={label}
          className="border-foreground"
        />
        {found.isFetching && <Spinner />}
      </div>
      {options.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Matching tags">
          {options.map((t) => (
            <li key={t.id}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onPick(t);
                  setDraft("");
                }}
              >
                <PlusIcon /> {tagLabel(t)}
                <span className="text-muted-foreground">{formatCount(t.count)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
