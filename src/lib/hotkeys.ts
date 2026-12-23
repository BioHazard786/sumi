/** Single source for the cheat sheet; the actual bindings live next to the code they trigger. */
export const HOTKEY_HELP = [
  {
    group: "Everywhere",
    keys: [
      ["Mod+K", "Command menu"],
      ["/", "Search"],
      ["?", "This cheat sheet"],
      ["G H", "Go home"],
      ["G F", "Go to favorites"],
      ["G L", "Go to read later"],
      ["G Y", "Go to history"],
      ["G N", "Go to new from follows"],
      ["G S", "Go to saved pages"],
      ["G B", "Go to shelves"],
      ["Shift+H", "Blur all covers on / off"],
      ["Shift+Esc", "Panic: leave Sumi at once"],
    ],
  },
  {
    group: "Gallery",
    keys: [
      ["R", "Read (or continue)"],
      ["F", "Favorite"],
      ["L", "Read later"],
      ["D", "Save for offline reading"],
    ],
  },
  {
    group: "Reader",
    keys: [
      ["← / →", "Previous / next (flips in RTL)"],
      ["↑ / ↓", "Scroll (paged: turns the page at its edge)"],
      ["Space", "A screen down (Shift+Space: up)"],
      ["Home / End", "First / last page"],
      ["M", "Cycle mode"],
      ["T", "Flip direction"],
      ["Z", "Cycle fit"],
      ["P", "Autoplay"],
      ["O", "All pages"],
      ["S", "Reader settings"],
      ["B", "Favorite"],
      ["Shift+B", "Save this page"],
      ["X", "Shift spreads by one page"],
      ["F", "Fullscreen"],
      ["Esc", "Back to gallery"],
    ],
  },
] as const;
