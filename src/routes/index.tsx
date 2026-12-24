import { createFileRoute, Link } from "@tanstack/react-router";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpenIcon } from "@phosphor-icons/react";
import { db, isFinished, type Progress } from "@/lib/db";
import { thumbUrl } from "@/lib/img";
import { itemTitle } from "@/lib/nh-schema";
import { searchQuery } from "@/lib/queries";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { GalleryList, InfiniteGalleries } from "@/components/app/gallery-grid";
import { Choice } from "@/components/app/choice";
import { Button } from "@/components/ui/button";
import { ForYou } from "@/components/app/for-you";
import { Bubble, MangaPanel } from "@/components/app/manga-panel";
import { Mascot } from "@/components/app/mascot";

export const Route = createFileRoute("/")({ component: Home });

const Heading = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mb-4 font-display text-4xl leading-none">{children}</h2>
);

function Home() {
  const reading = useLiveQuery(
    () => db.progress.orderBy("updatedAt").reverse().limit(6).toArray(),
    [],
  );
  const current = reading?.find((r) => !isFinished(r));
  const others = reading?.filter((r) => r !== current) ?? [];

  return (
    <div className="flex flex-col gap-12">
      <Splash current={current} recent={others} ready={!!reading} />

      {others.length > 0 && (
        <section>
          <div className="flex items-baseline justify-between">
            <Heading>Recently read</Heading>
            <Button variant="link" nativeButton={false} render={<Link to="/history" />}>
              All history
            </Button>
          </div>
          <GalleryList own items={others.map((r) => r.item)} />
        </section>
      )}

      <ForYou />

      <Browse />
    </div>
  );
}

/** The opening spread: the title panel, and across a slanted gutter the gallery you're in. */
function Splash({
  current,
  recent,
  ready,
}: {
  current?: Progress;
  recent: readonly Progress[];
  ready: boolean;
}) {
  const { titleLang, coverBlur } = usePrefs();
  const fmt = useFormatForDisplay();
  const title = current && itemTitle(current.item, titleLang);
  return (
    <section className="relative isolate mb-20 grid grid-cols-1 auto-rows-fr pt-6 md:mb-24 md:pt-10 md:grid-cols-2">
      {/* Peeks out under the panels: what you read last, or stock beats to begin with. */}
      <MangaPanel
        art="beats"
        pictures={
          recent.length > 2 ? recent.slice(0, 4).map((r) => thumbUrl(r.item.thumbnail)) : []
        }
        shape="0 0,100 0,97 100,0 100"
        className="absolute -right-2 -bottom-16 left-[12%] -z-10 h-28 md:-right-6 md:-bottom-20 md:left-[52%] md:h-32"
      />
      <MangaPanel
        shape="0 0,100 0,100 90,0 100"
        wide="0 0,100 0,90 100,0 100"
        className="flex min-h-64 flex-col justify-center p-5 md:min-h-80 md:p-8 md:pr-[14%]"
      >
        <p className="font-comic text-xl text-primary-foreground">
          <span className="bg-primary px-2">墨</span>
        </p>
        <h1 className="font-display text-7xl leading-none md:text-8xl">
          SUMI<span className="text-primary">.</span>
        </h1>
        <p className="mt-3 max-w-[26rem] pb-4 font-sans text-sm text-muted-foreground">
          A quiet place to read.{" "}
          <span className="max-md:hidden">
            Press <kbd className="rounded-sm border border-foreground px-1">{fmt("Mod+K")}</kbd> to
            search or open a number.
          </span>
        </p>
        <Mascot
          pose="hang"
          className="absolute top-0 right-[12%] w-16 origin-top motion-safe:animate-[sway_3s_ease-in-out_infinite_alternate] md:right-[16%] md:w-20"
        />
      </MangaPanel>
      <MangaPanel
        art={ready ? "speed" : undefined}
        shape="0 10,100 0,100 100,0 100"
        wide="9 0,100 0,100 100,0 100"
        className="group -mt-3 flex min-h-64 items-center p-5 md:mt-0 md:-ml-[calc(10%-1rem)] md:min-h-80 md:pl-[14%]"
      >
        {current ? (
          <>
            <div className="mt-4 mr-[42%] min-w-0 border-2 border-foreground bg-background p-3 md:mr-[44%]">
              <h2 className="font-comic text-base tracking-wide">Continue reading</h2>
              <p
                className="line-clamp-3 font-display text-2xl leading-[0.95] wrap-anywhere"
                title={title}
              >
                {title}
              </p>
              <p className="mt-1 mb-3 font-meta text-xs text-muted-foreground">
                Page {current.page} of {current.numPages}
              </p>
              <Button
                variant="comic"
                className="h-11 px-4"
                nativeButton={false}
                render={
                  <Link to="/g/$id/read" params={{ id: current.id }} search={{ p: current.page }} />
                }
              >
                <BookOpenIcon /> Continue
              </Button>
            </div>
            {/* Taller than the panel on purpose. */}
            <Link
              to="/g/$id"
              params={{ id: current.id }}
              aria-label={title}
              className="absolute -top-4 -right-2 -bottom-5 flex w-[40%] rotate-3 items-center md:right-3 md:-top-9"
            >
              <span className="relative block w-full">
                <Mascot
                  pose="peek"
                  className="absolute bottom-[calc(100%-2px)] left-3 w-12 md:w-16"
                />
                <span className="block overflow-hidden border-2 border-foreground bg-muted">
                  <img
                    src={thumbUrl(current.item.thumbnail)}
                    alt=""
                    className={cn("aspect-[250/353] w-full object-cover", blurClass(coverBlur))}
                  />
                </span>
              </span>
            </Link>
          </>
        ) : (
          ready && (
            <>
              <Bubble left className="mx-auto mb-16 -rotate-3 text-2xl">
                What shall we
                <br />
                read tonight?
              </Bubble>
              <Mascot pose="sit" className="absolute -bottom-3 left-[18%] w-24 md:left-[26%]" />
            </>
          )
        )}
      </MangaPanel>
    </section>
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
