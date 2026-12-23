import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { CloudArrowDownIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { canSync, toggleBlacklist } from "@/lib/lists";
import { tagSuggestQuery } from "@/lib/queries";
import { getApiKey, setPref, usePrefs } from "@/lib/settings";
import { formatCount } from "@/lib/utils";
import { blacklistIdsFn, tagsByIdsFn } from "@/server/nh";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { Choice } from "./choice";

/** Settings row: add tags by name, remove them, pick hide or blur, or pull the account's list. */
export function BlacklistEditor() {
  const { blacklist, blacklistMode } = usePrefs();
  const [draft, setDraft] = useState("");
  const [look, setLook] = useState("");
  const [busy, setBusy] = useState(false);
  const sync = useLiveQuery(canSync, [], false);
  useEffect(() => {
    const t = setTimeout(() => setLook(draft.trim()), 200);
    return () => clearTimeout(t);
  }, [draft]);
  const have = new Set(blacklist.map((t) => t.id));
  const found = useQuery({
    ...tagSuggestQuery(look.slice(0, 100)),
    enabled: look.length >= 2,
    placeholderData: keepPreviousData,
  });
  const options = look.length >= 2 ? (found.data ?? []).filter((t) => !have.has(t.id)) : [];

  const importAccount = async () => {
    setBusy(true);
    try {
      const ids = (await blacklistIdsFn({ data: { key: await getApiKey() } })).filter(
        (id) => !have.has(id),
      );
      const tags = [];
      for (let i = 0; i < ids.length; i += 100)
        tags.push(...(await tagsByIdsFn({ data: { ids: ids.slice(i, i + 100) } })));
      await setPref("blacklist", [...blacklist, ...tags]);
      toast.add({
        type: "success",
        title: "Blacklist imported",
        description: `${tags.length} new tags.`,
      });
    } catch (e) {
      toast.add({
        type: "error",
        title: "Import failed",
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Choice
        k="blacklistMode"
        value={blacklistMode}
        options={[
          ["hide", "Hide"],
          ["blur", "Blur"],
        ]}
      />
      {blacklist.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {blacklist.map((t) => (
            <Badge key={t.id} variant="outline" className="pr-0.5">
              {t.type === "tag" ? t.name : `${t.type}: ${t.name}`}
              <button
                type="button"
                aria-label={`Remove ${t.name} from blacklist`}
                onClick={() => toggleBlacklist(t)}
                className="rounded-sm p-0.5 hover:bg-muted"
              >
                <XIcon className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Find a tag to blacklist"
          aria-label="Find a tag to blacklist"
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
                  toggleBlacklist(t);
                  setDraft("");
                }}
              >
                <PlusIcon /> {t.type === "tag" ? t.name : `${t.type}: ${t.name}`}
                <span className="text-muted-foreground">{formatCount(t.count)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {sync && (
        <Button variant="outline" className="self-start" disabled={busy} onClick={importAccount}>
          {busy ? <Spinner /> : <CloudArrowDownIcon />} Import from nhentai account
        </Button>
      )}
    </div>
  );
}
