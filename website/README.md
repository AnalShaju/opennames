# OpenNames website

The landing page: Next.js (App Router), React, TypeScript, Tailwind CSS and shadcn/ui, exported as static files. It is a package of its own, separate from the MCP server and Cloudflare Worker in the repository root, with its own lockfile.

## Commands

Run these in `website/`, after `npm ci`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Static export into `out/` |
| `npm run typecheck` | Type check |
| `npm test` | Exports the site and tests it in Chrome (set `BROWSER_CHANNEL` for another browser) |

Linting runs from the repository root with `npm run lint`.

The public MCP endpoint the site shows and copies is set in [`lib/site.ts`](lib/site.ts).

The site expects to be served from the root of a domain.

## Layout

| Path | Contents |
| --- | --- |
| `app/` | Root layout, page and global styles |
| `components/` | One file per section, plus the dialogs and copy button |
| `components/ui/` | shadcn/ui button, dialog and tabs, restyled for this site |
| `lib/` | Endpoint, setup prompt and demo data |
| `public/` | Logo, client logos and tool icons with their license notices |
| `tests/` | Browser tests against the static export |

The license dialog reads the repository's `LICENSE` at build time.

## Styling

- Colors are CSS variables in [`app/globals.css`](app/globals.css), exposed to Tailwind as `paper`, `ink`, `body`, `muted-foreground`, `light`, `soft`, `blue`, `line` and `line-strong`.
- The spacing unit is `4px`, so sizes do not scale with the browser's font size.
- Breakpoints are desktop-first and include the boundary: `upto-1140`, `upto-960`, `upto-800`, `upto-690`, `upto-500` and `upto-370`.
- `hover:` applies on touch screens too.
- Custom CSS is kept for what utilities express poorly: the hero dot pattern, the status dot and the marker beside the selected example.

`npx shadcn@latest add <component>` adds more components. They arrive with shadcn's default look and theme names such as `bg-background`, which this site does not define, so restyle them before use. They also import `cn`; the components here join classes with `cx` from `class-variance-authority` instead, which does not merge conflicting classes.

## Behaviour to preserve

**Header.** Below 691px the links move into a menu. It closes on a link or outside click, and on Escape, which returns focus to the menu button.

**Connect box.** "MCP URL" is selected first. Arrow keys, Home and End switch tabs. The hint below follows the tab.

**Copy buttons.** They show "Copied" for 1.8 seconds, or select the text and show "Copy manually" if the clipboard is unavailable. Switching tabs resets the label.

**Demo.** Three tabs, each one example conversation from [`lib/conversations.ts`](lib/conversations.ts). The results come from OpenNames MCP tool calls made on the date in the footnote; to refresh them, run the lookups again and update the date. The question appears, the tool chip shows a short check, the answer streams in word by word, then the result card and closing line. Once the card is 40% visible each example plays for about ten seconds, then the next tab takes over. It stops while off screen or hidden. Pause stops the auto-advance, "Run again" restarts the example and a tab jumps to it. With reduced motion the finished conversation is shown, with no autoplay or pause button.

**Docs.** "Docs" and "Setup guide" open the documentation site in a new tab (`docsUrl` in `lib/site.ts`).

**Analytics.** `<Analytics />` from `@vercel/analytics/next` in `app/layout.tsx` counts page views once Web Analytics is turned on for the project in the Vercel dashboard. It asks for `/_vercel/insights/script.js`, which exists only on Vercel, so running the built site on your own computer shows a harmless 404 for it.

**Share preview.** `public/og.png` (1200 x 630) is the image that shows when the site is shared. The page head in `app/layout.tsx` points to it, using `websiteUrl` from `lib/site.ts`. It shows the "Name check" example from the demo, so make a new one if those results change.

**Dialogs.** The license opens from "MIT License". Opening it does not change the URL. Escape or "Close" dismisses it and returns focus to the trigger. A backdrop click does nothing, and the page still scrolls behind it. Its text is also in the exported HTML, hidden, so search engines can read it.
