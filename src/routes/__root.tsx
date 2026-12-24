import { Suspense, use, useEffect } from "react";
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { HotkeysProvider, detectPlatform } from "@tanstack/react-hotkeys";

import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
import { CommandMenu } from "../components/app/command-menu";
import { HotkeyHelp } from "../components/app/hotkey-help";
import { PwaUpdater } from "../components/app/pwa";
import { AnnouncementStrip, Rail } from "../components/app/rail";
import { Bubble, MangaPanel } from "../components/app/manga-panel";
import { Mascot, ScrollMascot } from "../components/app/mascot";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "../components/ui/sidebar";
import { TooltipProvider } from "../components/ui/tooltip";
import { BlurToggle } from "../components/app/blur-toggle";
import { Toaster } from "../components/ui/toast";
import { ensureServers, retryImages } from "../lib/img";
import { startSync } from "../lib/sync";
import { cdnFn } from "../server/nh";

import appCss from "../styles.css?url";

import type { QueryClient } from "@tanstack/react-query";

interface MyRouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Sumi" },
      { name: "theme-color", content: "#000000" },
      { name: "apple-mobile-web-app-title", content: "Sumi" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootDocument,
  component: Shell,
  // The reader and gallery routes show their own errors; this is the fallback for the rest.
  notFoundComponent: () => (
    <div className="relative isolate mx-auto mt-10 mb-40 max-w-2xl">
      <MangaPanel
        art="speed"
        className="absolute -top-6 -right-2 left-1/3 -z-10 h-40 md:-right-10"
      />
      <MangaPanel shape="0 0,100 0,100 82,0 100" className="px-6 pt-10 pb-24">
        <p className="font-comic text-xl text-primary-foreground">
          <span className="bg-primary px-2">404!</span>
        </p>
        <h1 className="font-display text-7xl leading-none">Page not found</h1>
        <Mascot pose="crash" className="absolute right-6 -bottom-16 w-36" />
        <Bubble className="absolute right-36 bottom-2 -rotate-3">Wrong page!</Bubble>
      </MangaPanel>
    </div>
  ),
});

/**
 * Pages build image URLs from the CDN server list, so they wait for it on a first visit (later
 * visits render at once from the saved list). Not beforeLoad: in SPA mode the root match is
 * hydrated from the prerendered shell, so its beforeLoad never runs in the browser.
 */
function CdnReady({ children }: { children: React.ReactNode }) {
  const pending = typeof window === "undefined" ? undefined : ensureServers(() => cdnFn());
  if (pending) use(pending);
  return children;
}

function Shell() {
  useEffect(retryImages, []);
  useEffect(startSync, []);
  return (
    <HotkeysProvider defaultOptions={{ platform: detectPlatform() }}>
      <Toaster>
        {/* delay 0 (the house default): tooltips show the moment you point at a control. */}
        <TooltipProvider>
          <SidebarProvider>
            <Rail />
            {/* min-w-0: without it long rows stretch the canvas past the viewport. */}
            {/* Sakuga effect layers reach past their element by design; clip them, not the page. */}
            <SidebarInset className="min-w-0 overflow-x-clip">
              <AnnouncementStrip />
              <header className="sticky top-0 z-20 flex items-center gap-3 border-b-2 border-foreground bg-background px-4 py-2 md:px-8">
                <SidebarTrigger className="md:hidden" />
                <span className="font-display text-3xl leading-none md:hidden">
                  SUMI<span className="text-primary">.</span>
                </span>
                <div className="ml-auto flex w-full max-w-80 items-center justify-end gap-2">
                  <BlurToggle />
                  <CommandMenu />
                </div>
              </header>
              <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-10">
                <Suspense>
                  <CdnReady>
                    <Outlet />
                  </CdnReady>
                </Suspense>
              </div>
              <footer className="relative mt-6 border-t-2 border-foreground px-4 py-4 font-meta text-xs text-muted-foreground md:px-8">
                <Mascot pose="sleep" className="absolute right-10 bottom-full w-16" />
                Favorites, read later and progress are stored in this browser, and on your other
                devices if you sync them. Self-hosted; not affiliated with nhentai.
              </footer>
            </SidebarInset>
            <ScrollMascot />
            <HotkeyHelp />
            <PwaUpdater />
          </SidebarProvider>
        </TooltipProvider>
      </Toaster>
    </HotkeysProvider>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <TanStackDevtools
          config={{ position: "bottom-right" }}
          plugins={[
            { name: "Tanstack Router", render: <TanStackRouterDevtoolsPanel /> },
            TanStackQueryDevtools,
          ]}
        />
        <Scripts />
      </body>
    </html>
  );
}
