import { createFileRoute, Link } from "@tanstack/react-router";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { searchQuery } from "@/lib/queries";
import { usePrefs } from "@/lib/settings";
import { GalleryList, InfiniteGalleries } from "@/components/app/gallery-grid";
import { Choice } from "@/components/app/choice";
import { Button } from "@/components/ui/button";
import { ForYou } from "@/components/app/for-you";

export const Route = createFileRoute("/")({ component: Home });

const Heading = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mb-4 font-display text-4xl leading-none">{children}</h2>
);

function Home() {
  const reading = useLiveQuery(
    () => db.progress.orderBy("updatedAt").reverse().limit(6).toArray(),
    [],
    [],
  );
  const fmt = useFormatForDisplay();

  return (
    <div className="flex flex-col gap-12">
      <section>
        <p className="font-comic text-xl text-primary-foreground">
          <span className="bg-primary px-2">墨</span>
        </p>
        <h1 className="font-display text-7xl leading-none md:text-8xl">
          SUMI<span className="text-primary">.</span>
        </h1>
        <p className="mt-3 max-w-prose font-sans text-sm text-muted-foreground">
          A quiet place to read. Press{" "}
          <kbd className="rounded-sm border border-foreground px-1">{fmt("Mod+K")}</kbd> to search
          or open a number.
        </p>
      </section>

      {reading.length > 0 && (
        <section>
          <div className="flex items-baseline justify-between">
            <Heading>Continue reading</Heading>
            <Button variant="link" nativeButton={false} render={<Link to="/history" />}>
              All history
            </Button>
          </div>
          <GalleryList own items={reading.map((r) => r.item)} />
        </section>
      )}

      <ForYou />

      <Browse />
    </div>
  );
}

/** The whole catalog, endlessly: newest, or popular over a window, narrowed by language or kind. */
function Browse() {
  const { browseSort: sort, browseLang: lang, browseCat: cat, hideRead } = usePrefs();
  const q = [lang && `language:"${lang}"`, cat && `category:"${cat}"`].filter(Boolean).join(" ");
  return (
    <section className="flex flex-col gap-4">
      <Heading>Browse</Heading>
      <div className="flex flex-wrap items-center gap-3">
        <Choice
          k="browseSort"
          value={sort}
          options={[
            ["date", "Latest"],
            ["popular-today", "Popular now"],
            ["popular-week", "This week"],
            ["popular-month", "This month"],
            ["popular", "All time"],
          ]}
        />
        <Choice
          k="browseLang"
          value={lang}
          options={[
            ["", "Any language"],
            ["english", "English"],
            ["japanese", "Japanese"],
            ["chinese", "Chinese"],
          ]}
        />
        <Choice
          k="browseCat"
          value={cat}
          options={[
            ["", "Everything"],
            ["doujinshi", "Doujinshi"],
            ["manga", "Manga"],
          ]}
        />
        <Choice
          k="hideRead"
          value={hideRead}
          options={[
            [false, "Show read"],
            [true, "Hide read"],
          ]}
        />
      </div>
      <InfiniteGalleries options={searchQuery({ q, sort })} hideRead={hideRead} />
    </section>
  );
}
