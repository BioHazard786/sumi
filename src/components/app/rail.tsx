import { Link, useRouterState } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BookmarkSimpleIcon,
  BookmarksIcon,
  BooksIcon,
  StackIcon,
  RssIcon,
  ClockIcon,
  HeartIcon,
  ClockCounterClockwiseIcon,
  HouseIcon,
  ListMagnifyingGlassIcon,
  MagnifyingGlassIcon,
  GearSixIcon,
} from "@phosphor-icons/react";
import { db } from "@/lib/db";
import { useFeed } from "@/lib/feed";
import { usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { groupWorks } from "@/lib/works";
import { Burst } from "./sfx";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

export function AnnouncementStrip() {
  const { incognito } = usePrefs();
  return (
    // Shortcuts are no use on a phone.
    <div
      className={cn(
        "halftone relative bg-primary px-4 py-1.5 text-center font-meta text-xs text-primary-foreground",
        !incognito && "max-md:hidden",
      )}
    >
      <span className="relative bg-primary px-2">
        {incognito ? (
          <>
            <b>Incognito</b>: nothing you read or search is recorded
          </>
        ) : (
          <>
            Press <kbd className="font-bold">?</kbd> for keyboard shortcuts
          </>
        )}
      </span>
    </div>
  );
}

export function Rail() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { setOpenMobile } = useSidebar();
  const favs = useLiveQuery(() => db.favorites.count(), [], 0);
  const later = useLiveQuery(() => db.later.count(), [], 0);
  const feed = useFeed();
  const unread = feed.done ? groupWorks(feed.fresh, "").length : 0;

  const nav = [
    { to: "/", label: "Home", icon: HouseIcon },
    { to: "/search", label: "Search", icon: MagnifyingGlassIcon },
    { to: "/new", label: "New", icon: RssIcon, burst: unread },
  ] as const;
  const library = [
    { to: "/library", label: "All & search", icon: ListMagnifyingGlassIcon, count: 0 },
    { to: "/favorites", label: "Favorites", icon: HeartIcon, count: favs },
    { to: "/later", label: "Read later", icon: BookmarkSimpleIcon, count: later },
    { to: "/history", label: "History", icon: ClockCounterClockwiseIcon, count: 0 },
    { to: "/saved", label: "Saved pages", icon: BookmarksIcon, count: 0 },
    { to: "/shelves", label: "Shelves", icon: BooksIcon, count: 0 },
    { to: "/collections", label: "Collections", icon: StackIcon, count: 0 },
  ] as const;

  const group = (
    label: string,
    items: readonly {
      to: string;
      label: string;
      icon: typeof ClockIcon;
      count?: number;
      /** Unread count, drawn as a comic burst. */
      burst?: number;
    }[],
  ) => (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((n) => (
            <SidebarMenuItem key={n.to}>
              <SidebarMenuButton
                isActive={path === n.to}
                render={<Link to={n.to} onClick={() => setOpenMobile(false)} />}
              >
                <n.icon /> {n.label}
              </SidebarMenuButton>
              {!!n.count && <SidebarMenuBadge>{n.count}</SidebarMenuBadge>}
              {!!n.burst && (
                <SidebarMenuBadge className="bg-transparent">
                  <Burst className="text-[0.7rem]">
                    {n.burst > 99 ? "99+" : n.burst}
                    <span className="sr-only"> new</span>
                  </Burst>
                </SidebarMenuBadge>
              )}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="relative overflow-hidden p-4">
        <div className="halftone pointer-events-none absolute inset-0 text-white/15" aria-hidden />
        <Link
          to="/"
          className="relative rounded-sm font-display text-6xl leading-none tracking-tight focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
        >
          SUMI<span className="text-sidebar-primary">.</span>
          <span className="block font-comic text-sm tracking-wide text-sidebar-primary">
            墨 · reader
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {group("Browse", nav)}
        {group("Library", library)}
      </SidebarContent>
      <SidebarFooter className="p-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={path === "/settings"}
              render={<Link to="/settings" onClick={() => setOpenMobile(false)} />}
            >
              <GearSixIcon /> Settings
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
