import { useLiveQuery } from "dexie-react-hooks";
import { CloudArrowDownIcon, XIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { canSync, toggleBlacklist } from "@/lib/lists";
import { getApiKey, setPref, usePrefs } from "@/lib/settings";
import { blacklistIdsFn, tagsByIdsFn } from "@/server/nh";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { Choice } from "./choice";
import { TagPicker } from "./tag-picker";

/** Settings row: add tags by name, remove them, pick hide or blur, or pull the account's list. */
export function BlacklistEditor() {
  const { blacklist, blacklistMode } = usePrefs();
  const [busy, setBusy] = useState(false);
  const sync = useLiveQuery(canSync, [], false);
  const have = new Set(blacklist.map((t) => t.id));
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
      <TagPicker label="Find a tag to blacklist" have={have} onPick={toggleBlacklist} />
      {sync && (
        <Button variant="outline" className="self-start" disabled={busy} onClick={importAccount}>
          {busy ? <Spinner /> : <CloudArrowDownIcon />} Import from nhentai account
        </Button>
      )}
    </div>
  );
}
