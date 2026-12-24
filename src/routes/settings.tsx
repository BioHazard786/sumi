import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useRef } from "react";
import { exportAll, importAll } from "@/lib/db";
import { configQuery } from "@/lib/queries";
import { TITLE_LANGS, TITLE_LANG_LABELS } from "@/lib/nh-schema";
import { setPref, usePrefs } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Choice } from "@/components/app/choice";
import { BlacklistEditor } from "@/components/app/blacklist-editor";
import { SyncDevices } from "@/components/app/sync-devices";
import { toast } from "@/components/ui/toast";

export const Route = createFileRoute("/settings")({ component: Settings });

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2 border-b border-border py-4 sm:grid-cols-[14rem_1fr]">
      <div>
        <p className="font-comic text-lg tracking-wide">{label}</p>
        {hint && <p className="font-meta text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Settings() {
  const prefs = usePrefs();
  const config = useQuery(configQuery);
  const serverKey = config.data?.hasServerKey ?? false;
  const file = useRef<HTMLInputElement>(null);
  const counts = useLiveQuery(async () => {
    const { db } = await import("@/lib/db");
    return {
      favorites: await db.favorites.count(),
      later: await db.later.count(),
      offline: await db.later.where("offline").equals(1).count(),
    };
  }, []);

  const backup = async () => {
    const url = URL.createObjectURL(new Blob([await exportAll()], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "sumi-backup.json" }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex max-w-3xl flex-col gap-2">
      <h1 className="mb-4 font-display text-6xl leading-none">Settings</h1>

      <Row
        label="nhentai API key"
        hint={
          serverKey
            ? "Set by the server, so this field is locked."
            : "Optional. Stored in this browser only."
        }
      >
        <Input
          type="password"
          autoComplete="off"
          disabled={serverKey}
          placeholder={serverKey ? "Set by server" : "nhk_…"}
          value={serverKey ? "" : prefs.apiKey}
          onChange={(e) => setPref("apiKey", e.target.value.trim())}
          className="border-foreground disabled:bg-muted"
        />
      </Row>

      <Row label="Titles" hint="English shows the translated title, or romaji when there is none.">
        <Choice
          k="titleLang"
          value={prefs.titleLang}
          options={TITLE_LANGS.map((l) => [l, TITLE_LANG_LABELS[l]] as const)}
        />
      </Row>
      <Row
        label="Preferred language"
        hint="Which version to show when a gallery exists in several, and what For you looks for."
      >
        <Choice
          k="preferLang"
          value={prefs.preferLang}
          options={[
            ["english", "English"],
            ["japanese", "Japanese"],
            ["chinese", "Chinese"],
            ["", "Any"],
          ]}
        />
      </Row>
      <Row
        label="Reader mode"
        hint="Where a new gallery starts. Changes made in the reader stay with that gallery."
      >
        <Choice
          k="mode"
          value={prefs.mode}
          options={[
            ["vertical", "Vertical"],
            ["single", "Single page"],
            ["double", "Double page"],
            ["guided", "Guided panels"],
          ]}
        />
      </Row>
      <Row label="Direction" hint="Single and double page.">
        <Choice
          k="dir"
          value={prefs.dir}
          options={[
            ["ltr", "Left to right"],
            ["rtl", "Right to left"],
          ]}
        />
      </Row>
      <Row label="Guided direction" hint="The order panels are read in. Manga is right to left.">
        <Choice
          k="guidedDir"
          value={prefs.guidedDir}
          options={[
            ["ltr", "Left to right"],
            ["rtl", "Right to left"],
          ]}
        />
      </Row>
      <Row label="Trim margins" hint="Cuts blank edges off pages, so the art is larger.">
        <Choice
          k="trim"
          value={prefs.trim}
          options={[
            [true, "On"],
            [false, "Off"],
          ]}
        />
      </Row>
      <Row label="Fit">
        <Choice
          k="fit"
          value={prefs.fit}
          options={[
            ["height", "Fit screen"],
            ["width", "Width"],
            ["original", "Original"],
          ]}
        />
      </Row>
      <Row label="Cover on its own" hint="Double page: keep page 1 alone, like a printed book.">
        <Choice
          k="coverAlone"
          value={prefs.coverAlone}
          options={[
            [true, "On"],
            [false, "Off"],
          ]}
        />
      </Row>

      <Row
        label="Blacklist"
        hint="Hidden or blurred on home, search, related and New. Your own lists still show them."
      >
        <BlacklistEditor />
      </Row>

      <h2 className="mt-6 font-display text-3xl leading-none">Privacy</h2>
      <Row
        label="Blur covers"
        hint="Covers and page thumbnails, everywhere but the reader. Shift+H or the eye in the header toggles Always."
      >
        <Choice
          k="coverBlur"
          value={prefs.coverBlur}
          options={[
            ["off", "Off"],
            ["hover", "Until hover"],
            ["always", "Always"],
          ]}
        />
      </Row>
      <Row label="Incognito" hint="Nothing you read or search is recorded while on.">
        <Choice
          k="incognito"
          value={prefs.incognito}
          options={[
            [true, "On"],
            [false, "Off"],
          ]}
        />
      </Row>
      <Row label="Panic key" hint="Shift+Esc (or the eye in the reader) jumps here at once.">
        <Input
          type="url"
          placeholder="https://www.google.com"
          value={prefs.panicUrl}
          onChange={(e) => setPref("panicUrl", e.target.value.trim())}
          className="border-foreground"
        />
      </Row>

      {config.data?.locked && (
        <Row
          label="Password"
          hint="This Sumi asks for one. Logging out keeps the library in this browser."
        >
          <form method="post" action="/logout">
            <Button type="submit" variant="outline">
              Log out
            </Button>
          </form>
        </Row>
      )}

      <Row
        label="Sync devices"
        hint="Your lists, progress, blacklist and languages. Encrypted before they leave this browser."
      >
        <SyncDevices />
      </Row>

      <Row label="Storage" hint="Downloads stay until you remove them from Read later.">
        {/* No byte count: offline images are opaque copies, which browsers count as several MB each. */}
        <p className="font-meta text-sm">
          {counts
            ? `${counts.favorites} favorites · ${counts.later} saved · ${counts.offline} offline`
            : "…"}
        </p>
      </Row>

      <Row label="Backup" hint="Browsers can evict site data. Export now and then.">
        <div className="flex gap-2">
          <Button variant="outline" onClick={backup}>
            Export JSON
          </Button>
          <Button variant="outline" onClick={() => file.current?.click()}>
            Import JSON
          </Button>
          <input
            ref={file}
            type="file"
            accept="application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                await importAll(await f.text());
                toast.add({ type: "success", title: "Backup imported" });
              } catch (err) {
                toast.add({
                  type: "error",
                  title: "Import failed",
                  description: err instanceof Error ? err.message : String(err),
                });
              }
            }}
          />
        </div>
      </Row>
    </div>
  );
}
