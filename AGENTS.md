<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Giggly Gadget - project context

A household meal-planning PWA for Johnny, Lydia and their live-in helper (from 2026-08-23). Recipes are authored in Notion (or added in-app via Claude), mirrored to Supabase, and served by a Next.js frontend on Vercel. Notion is the recipe source of truth; the weekly plan and grocery list live in Supabase only.

## Stack

- **Next.js 16.2.6** (App Router) + **React 19** - see the warning above; `cookies()` is async and writable only in route handlers; `params`/`searchParams` are Promises.
- **Supabase** (Postgres + Realtime) - read model, parsed ingredients, planned meals, grocery list. Project ref `gmmnitdrczsiqqaupxed`.
- **Notion** - master recipe store. Database `🍳 .Recipes`.
- **Vercel** - hosting + cron. Project `giggly-gadget`, https://giggly-gadget.vercel.app. Functions run in **UTC** - never use `new Date().getDay()`/`toISOString().slice(0,10)` for "today"; use `lib/week.ts`.
- **Pexels** - stock food photos at sync time.
- **Anthropic SDK** - `/api/recipes/extract` (add-a-meal). Model `claude-sonnet-5` via `messages.parse` + `zodOutputFormat`.
- **Tailwind v4**. The brand is a fried egg on a blue enamel plate: tokens in `app/globals.css` `@theme`, used as utilities (`bg-brand`, `text-ink`, `bg-yolk-tint`, `text-chilli`). `brand` = press this, and "tried"; `yolk` = liked or chosen, and anything written for the cook; `leaf` = done; `chilli` = wrong or about to be deleted. Fonts Bagel Fat One (`font-display`, titles) + Onest. Shared classes sit in `@layer components` (`.btn .btn-primary|yolk|quiet|ghost|danger|glass|sm`, `.icon-btn`, `.field`, `.chip-toggle[data-on]`, `.card`, `.plate[data-status]`, `.enamel`), so a utility on the element always wins. Build from `components/ui/*` (PageHead, Sheet, Segmented, Plate, Yolk/EmptyState, Toast) before writing new chrome.

## Data flow

```
Notion (🍳 .Recipes) ──sync──▶ Supabase recipes + ingredients_parsed ──▶ UI
        ▲   ▲                          planned_meals ◀── /plan, /api/plan/*   (Realtime)
        │   └── /api/recipes/create    grocery_list  ◀── /api/grocery/build  (Realtime)
        └── write-back (Want to Try, Rating)            pantry_staples, cook_log
```

- **Sync** (`lib/notion-sync.ts`): `syncRecipesFromNotion({force})` walks every page; `syncRecipePage(id)` does one (used right after in-app create, retried by `POST /api/recipes/[id]/sync`). Body → `instructions_md` + `ingredients_parsed`; image = external page cover (set by video/web imports) > existing `image_url` > Pexels; `Source=Reference` rows are deleted; every upserted page runs through `lib/tag-lint.ts` and the findings come back as `lint: [...]` in the sync JSON; recipes that vanished from Notion are removed after a complete walk (capped at 20% of the set); an ingredients insert failure nulls `notion_updated_at` so the next sync retries.
- **Triggers:** `POST/GET /api/sync-now?force=0|1` (unauthenticated) and `GET /api/cron/notion-sync` (daily 16:00 UTC, `CRON_SECRET`). Maintenance routes (`clear-images`, `clear-want-to-try`, `enrich-images`, `recategorize`, `debug-parse`, `peek-md`) need `?secret=<CRON_SECRET>` (`secretGate`).
- **Travelling** (`lib/plan/travel.ts`, pure + tested; table `trips`, 0009): a trip is an inclusive run of meals `(from_date, from_slot)` to `(to_date, to_slot)`, snack ordered between lunch and dinner. Nothing in planned_meals is rewritten: every reader calls `mealTravel(meal, trips, hasLeftovers)` → `{eaters, away, cook}` and takes the traveller out at read time, so deleting a trip restores the week. `cook` is what the grocery builder and the recipe links scale to: a meal with leftovers planned from it keeps its stored eaters (the traveller's share becomes the leftovers), everything else cooks for whoever is home, and `eaters: null` (nobody home) buys nothing. Trip routes rebuild the grocery list for every week the trip touches (`tripWeeks`).
- **Grocery follows the plan automatically:** every plan mutation (`/api/plan/meals*`, `copy`, `randomize`, `clear`, `trips`) calls `scheduleGroceryRebuild(week)` (`lib/grocery/auto-build.ts`, Next `after()`), which runs `buildWeekGroceries` once the response is out. "Rebuild from plan" on `/grocery` is only a manual refresh.
- **Randomizer** (`lib/plan/randomize.ts`, pure + tested): `POST /api/plan/randomize` fills empty day+slot cells from a themed pool (`filters`: source / healthy / cuisines / quick / wantToTry / status, where status is the library's `new` or `goto`), one main per cell (`ROLL_SLOT_MEAL_TYPES` - no Sides/Desserts), never repeats a recipe in the week while alternatives exist, keeps chicken ≤ 1 and prawn/seafood ≤ 2, boosts oily fish until ≥ 3, nudges away from `last_made` ≤ 10 days. `mode:"replace"` clears un-cooked meals in scope first; `replace_ids` deletes exactly those rows and refills their cells (powers "Roll again" / "Pick another"). Cooked meals are never touched. `POST /api/plan/clear` blanks the week (cooked kept). Both `plannerGate`d.
- **Write-back:** `want_to_try` / `rating` go to Supabase *and* Notion (`Promise.allSettled`). Ratings are 1-5 in HALF-star steps (0005: `recipes.rating numeric(3,1)`); Notion's Rating select names carry a trailing half symbol for halves - `lib/rating.ts` owns the conversions and the sync round-trips them. RatingStars taps cycle full > half > clear; the Kitchen and the last screen of cook mode ask for a rating once a dish is cooked.
- **Pairing** (`lib/plan/pairing.ts`, pure + tested): sides and soups suggest themselves next to mains by cuisine family (same cuisine > east-asian/western family > adjacent > universal), driven by Cuisine + Meal Type + the "Side Dish" tag (a main that can also sit beside another main, e.g. Mapo Tofu) so new recipes pair automatically; soups (incl. minestrone / chowder) are detected by title whatever their meal type. The picker opens on a "Pairs with {main}" chip when the slot already holds a main.
- **Library** (`lib/library/*`, pure parts tested): each recipe's **status** is derived from plan history, never stored. `status.ts`: `new` = never eaten, never cooked, never rated; `goto` = rated 4 or more, or unrated and planned 3 times or more; the rest is `tried`. **Times planned** is every planned meal of the dish, this week's upcoming ones included (leftovers do not count); `eaten` is the ones whose day is over or that were marked cooked, and status reads that. `search.ts` ranks titles, then tags, then ingredients, and forgives typos; `shelves.ts` builds the Browse shelves; `filter.ts` owns filters and the page's address (`?show=try|goto|all&q=&meal=&cuisine=&time=&tag=&by=&sort=`). `cook-view.ts` strips ratings, pins, source (the Lydia tag too) and history before anything reaches the helper's phone; every page that sends a recipe goes through it.
- **Caching** (`lib/cache-tags.ts`): library and plan-history reads sit in `unstable_cache` under the tags `recipes` and `plan`. Any route that writes a recipe calls `bustRecipes()`, any route that writes planned_meals calls `bustPlan()`; a script that writes Supabase directly shows up within 15 minutes, or at once after `POST /api/recipes/<id>/sync`. Tabs are prefetched and kept in the router for 2 minutes (`staleTimes`); `useStale(fetchedAt, refetch)` refetches quietly when a page comes out of that memory, and must cover everything live on the page (rows and money on `/grocery`). Back restores a page as it was first opened, so state worth keeping lives in the address. Pins, ratings and removals made on this phone are "facts" (`components/library/facts.ts`): they beat a page fetched before them and lose to a newer one. `router.refresh()` empties the whole memory, so it is for new recipes and new days only.
- **Cooked:** `POST /api/cook-log` stamps the planned meal only if nobody has, and whoever stamps it writes the one `cook_log` row; `undo` removes that meal's own row and is a no-op on a meal that is not cooked.
- **Removing a recipe:** `DELETE /api/recipes/<id>` (planners) moves the Notion page to the trash, then deletes the row; `PUT` on the same path is its Undo. A recipe that has ever been planned or cooked is refused, because planned_meals and cook_log cascade.

## Recipe tagging rules (every recipe, whichever door it comes in)

The taxonomy is small on purpose. `lib/tag-lint.ts` is the executable version; this is the readable one. Enforcement: (1) `/add` → `lib/extract/prompt.ts` words the same rules for Claude, (2) the Notion route → the `recipe-ingest` skill's tagging checklist, (3) every sync returns `lint: [...]` for the pages it upserted (a sync is clean only when `errors` AND `lint` are empty), (4) `node --env-file=.env.local scripts/tag-lint.mjs [--fix] [--only <code>] [--add-tag T --titles f]` audits the whole database and applies the mechanical fixes.

- **Meal Type** is single-select by design (the sync, the picker defaults, the randomizer and pairing all read one value). It is the ONE primary occasion: Breakfast / Lunch / Dinner for anything that can headline a meal; **Side** only for an accompaniment that is not a meal on its own (greens, salads, dips, breads, banchan); Snack; Dessert. The picker's lunch and dinner defaults include Sides; the randomizer rolls mains only.
- **"Side Dish" tag** = "can sit beside a main". Every Side carries it (lint adds it mechanically), and so do mains that double as sides: vegetable-, tofu- or egg-led dishes, dal-type curries, salads, breads and dips. `pairRole` treats the tag like Meal Type = Side, so a Dinner main tagged Side Dish still rolls as a dinner but also shows under "Pairs with". Soups never need it (title detection, incl. minestrone and chowder).
- **Heart Healthy** only when plant- or fish-forward, low in saturated fat, not deep-fried. **Quick** only when prep + cook ≤ 30 (lint flags Quick over 30). **Vegan / Vegetarian** strictly true; Vegan implies Vegetarian (lint flags the gap). **Lydia** tag marks her saved-video picks (Source stays whoever imported it). Tag cap: 5.
- **Cuisine** always set (Other when nothing fits). **Source** = who added it (Johnny / Lydia / Claude); Reference rows are not recipes and the sync drops them.

## Roles (who is on this phone)

Open URL, no login. A `?as=helper` query on any page auto-picks the helper role for a browser with NO role cookie yet (shared-link onboarding, e.g. WhatsApp's in-app browser; never overrides an existing pick). `POST /api/role {role}` sets an httpOnly cookie `gg_role` = `johnny | lydia | helper` (400 days). `lib/role.ts` (client-safe) + `lib/role.server.ts` (`getRole()` via `await cookies()`). The root layout reads it and mounts `RoleProvider` + `TabBar` + `RolePicker`. Planners (johnny/lydia) see Kitchen, Plan, Grocery, Recipes and Add; the helper sees Kitchen, Week, Grocery and Recipes: `/plan` sends the helper to `/week`, `/spend` to `/grocery`, and ratings, pins, status and source never leave the server for that role. Every note on a planned meal is for the cook, and every place a planner writes or reads one says so ("Note for Shallaine", "Note for you" on the helper's phone). The role stamps `added_by` / `checked_by` / `cooked_by`. It is hidden-not-locked by design, except for routes that spend money or write Notion / wipe data, which check `plannerGate(req)` (`/api/recipes/{extract,create}`, `[id]/{rating,want-to-try,sync}`, `/api/plan/{fill,copy,randomize,clear,trips}`, `/api/grocery/{build,clear}`, `/api/spend/{reimburse,export}`). Spend is the helper's own surface: `GET/POST /api/spend`, `PATCH|DELETE /api/spend/:id` (her own rows, or any row for a planner) and `POST /api/spend/read-receipt` (the second helper-callable Claude route, after `/api/grocery/substitute`) take any role cookie. The cookie is mintable, so this stops accidents, not attackers; the URL is unlisted.

## Pages

| Route | What |
|---|---|
| `/` | **Kitchen**: today's meals, one card per mealtime, each dish with Start cooking and an egg to fill when it is cooked (Undo in the toast); a row of eggs in the header counts what is left; the cook's note in yellow. Then tomorrow (with night-before jobs under "Do this tonight"), a rating ask for planners, and a door to the week (`/plan` or `/week`). Refreshes itself when the SG date rolls over. `/kitchen` redirects here. |
| `/plan?week=YYYY-MM-DD` | **Week planner** (planners), Mon to Sat with Sunday as a folded rest day; past days of this week fold away. Under the header: the dietitian's three numbers and one line, "Shallaine sees this, notes included", which opens `/week` and carries the send button (`share-week.ts` + `lib/plan/digest.ts`: menu, notes and a `?as=helper` link). **Roll** (header, day card or empty mealtime) opens RandomizeSheet: Go-tos / Never tried / Pinned / Heart healthy / 30 minutes / Lydia's picks, cuisines, empty meals only or start over. **+** opens RecipePickerSheet (search, "Goes with it" when the mealtime holds a main, leftovers, free text). The dots on a meal open **MealSheet**: the note with its reader named, who eats, where lunch is eaten, open, swap, take off. The header dots open WeekSheet: copy last week, travelling, print, clear. **Drag and drop** (`@dnd-kit/core`; rules in `lib/plan/move.ts`): press and hold 250 ms (a mouse drags after 6 px); `checkMove` refuses the same recipe twice in a mealtime and leftovers landing at or before their meal, and the PATCH route runs the same check (409 `{error, reason}`). The held chip is a `DragOverlay` portalled to `<body>`; the row highlight is paint only, so the rects measured at pickup stay true; a click right after a drop is swallowed on the chip. Slot changes rebuild the grocery list too, because a trip starts and ends on a meal. From Friday (isoDow ≥ 4) the default week moves forward. **Travelling** (hidden until 0009) opens TripSheet; affected days get a yellow strip and the traveller drops out of who eats. |
| `/week?week=` | **What the helper cooks from**: each day's meals with the full note, who eats when it is not both, packed lunches and trips. No planner controls. A planner opening it sees the same page with a way back. |
| `/plan/print?week=` | One A4: week table + shopping list by shop. |
| `/grocery?week=` | Shopping list. By shop (wet market / supermarket / either) or by aisle; progress bar + all-bought state; pantry staples hidden; free-text add (anyone); rebuild / clear / staple edits (planners). Refetches on reconnect and when the phone wakes. From Friday (isoDow ≥ 4) the current week shows a banner to next week's list with item/meal counts (Shallaine shops Saturday for the coming week); a future week shows its own dates in the arrows' bar. |
| `/recipes`, `/recipes/sort`, `/recipes/[id]`, `/recipes/[id]/cook` | **Library**: Browse (shelves: pinned, go-tos, liked but not lately, new and quick, not rated yet, by cuisine), Never tried, Go-tos (plates) and All (rows, because rows put a dish twice as close as plates: 7.7 against 13 screens of scrolling, measured 2026-12-22). One search box, one Filters sheet, a surprise die. The helper gets the All list. **Sort**: untried, unpinned dishes one at a time: Not for us (removes it, with Undo), Try soon (pins it), Keep (remembered on that phone). **Detail**: the plate, times planned, `?pm=` brings the meal's note and who eats; household or by-servings scaling; Plan it; `?new=1` opens Plan it after an import. **Cook mode**: step 0 "Get these out" with the amounts already scaled and the note, then one step a screen, timers on wall-clock time, and a last screen that marks it cooked and asks planners for a rating. State in sessionStorage `gg-cook-v2-…`. |
| `/cards` | **Membership cards** - loyalty codes for the till. Tap a card -> full-screen dark "present" panel: generated QR (`qrcode-generator`; a card's optional `qr` overrides the payload, e.g. yuu's member link decoded from the yuu app) + Code 128 barcode (`jsbarcode`; skipped when the QR carries a link, see `isLink`) + the number, screen wake lock, Copy. Optional **photo override** per card (IndexedDB via `idb-keyval`) for a code a generated one cannot reproduce. Built-ins (yuu, Little Farms, and Return Right: Johnny's PayLah! QR for the bottle and can machines) live in `lib/cards/catalog.ts`; cards added on a phone are that phone's localStorage. Edit reveals hide/delete; hidden built-ins can be brought back. **No network** - it works in a basement carpark. Reached from the card button on Grocery and the PWA shortcut. |
| `/spend?week=` | **What the week's shop cost** (planners; the helper is sent to the list). Week nav, week total, by-shop cards (wet market / supermarket / other, with how each was paid), **Owed to Shallaine** with one-tap **Mark paid back** (one PayNow, 8 s Undo), a card per receipt expanding to its lines (`✓ <list name>` or "not on the list"), six-week bars, and **Export for the ledger** (CSV). Reached from "What we spent" under the dots on `/grocery`. |
| `/add` | Claude-assisted add-a-meal: link (recipe site, **YouTube, TikTok**, short links), pasted text, or photo → draft → edit → create in Notion → sync → recipe page (+ Plan-this nudge). Planners only. `/add?url=` auto-runs (Android share sheet via `manifest.json` `share_target`; iOS = copy link → Paste button). Videos: oEmbed + description/caption (+ the recipe page the description links to, when it has schema.org data; YouTube captions are gated by YouTube and rarely available); the thumbnail becomes the Notion cover → `image_url`. Instagram/Facebook cannot be read: the UI says to paste the caption or screenshot it. |

## Tables (see `supabase/migrations/`)

- `recipes`, `ingredients_parsed` (unchanged) - `ingredients_parsed.category ∈ produce|protein|dairy|pantry|spice|grain|other`.
- `planned_meals`: `recipe_id` (nullable since 0004) OR `custom_text` (one-off items like "White rice" - XOR check constraint), `planned_for date`, `slot` (breakfast|lunch|dinner|snack), `eaters` (both|johnny|lydia), `position`, `note`, `cooked_at/by`, `leftover_of` (self FK, no shopping; forbidden on one-offs), **`week_of` generated** = Monday of `planned_for` (never insert it). Unique `(planned_for, slot, recipe_id)` (NULLs distinct). Realtime filter `week_of=eq.<monday>`. One-offs: no grocery contribution, no protein/constraint counting, no cook_log/last_made (cooked stamp only), randomizer treats their cells as occupied; `mealTitle()` in `lib/plan/types.ts` is the display helper.
- `grocery_list`: + `source` (`plan` only written by the builder; default `manual`), `shop` (wet_market|supermarket|either), `staple`, `added_by`. Unique `(week_of, name, unit)` - NULL units are distinct, so the builder reconciles in JS (upsert would mis-match them).
- `pantry_staples(name pk)` - seeded from the kitchen manual; `/api/staples` edits it.
- `trips` (0009): `id`, `person johnny|lydia`, `from_date`/`from_slot`, `to_date`/`to_slot` (inclusive, slots breakfast|lunch|dinner|snack), `created_by`, `created_at`, `updated_at`. **Anon gets SELECT only** (Realtime); writes go through `POST /api/plan/trips` and `PATCH|DELETE /api/plan/trips/:id` (plannerGate, validated by `parseTripInput`). `GET /api/plan/meals` returns the week's trips as `trips`. Reads tolerate the table missing and `tripsReady()` hides the Travelling button until the migration runs. Realtime-published, replica identity full.
- `lunch_locations` (0007): pk `(planned_for, person johnny|lydia)`, `location home|office`, `updated_by/at`. No row = home. `PUT /api/plan/lunch` upserts (planners); `GET /api/plan/meals` returns the week's rows as `lunch`; realtime-published, replica identity full. Server reads tolerate the table missing (returns []) so the app deploys before the migration runs.
- `expenses` + `expense_items` + `receipt_reads` (0008): what the shop cost. `expenses`: `week_of` (the grocery week the trip was FOR) + `spent_on` (the receipt date), `shop` (wet_market|supermarket|other), `total_sgd numeric(8,2)`, `paid_with` (cash|card), `reimbursable` (only the helper's own cash), `reimbursed_at/by` (paired, one timestamp per payback so the ledger can key the PayNow), `added_by`, `receipt_read`. `expense_items`: the receipt's lines, `grocery_list_id` linking a line to the list row (`on delete set null`), `kind` item|discount|fee. `receipt_reads` caps Claude reads at 12/24 h across instances. **Anon gets SELECT only** (Realtime); every write goes through `/api/spend/*` with the service role. Realtime publishes `expenses` (replica identity full); the client refetches the week on any event, and the create route bumps `updated_at` after the items land so the event arrives on a complete row.
- `REPLICA IDENTITY FULL` on planned_meals + grocery_list (needed for filtered DELETE events).
- Migrations are applied by hand in the Supabase SQL editor; verify the live schema before DDL (`recipes.source` existed in prod before any migration).

## Video / web import (lib/extract/)

`detectVideo(url)` → youtube | tiktok | instagram | facebook | null. `fetchYouTube(id)` (oEmbed → watch-page `ytInitialPlayerResponse` description → innertube fallback → captions best effort), `fetchTikTok(url)` (resolve vm./vt. short links → oEmbed caption → page JSON), `enrichWithLinkedRecipe(info)` fetches "Get the recipe: …" links for JSON-LD. `fetchPageText` refuses private hosts (`isPrivateHost`), follows redirects by hand, checks content-type / size, returns `image_url` (schema.org image / og:image). `buildVideoText` is the video prompt (estimates go in `notes`). Right-sized thumbnails via `lib/images.ts#thumb` (Pexels params, YouTube sizes).

**A YouTube description often does not survive the trip from Vercel** (verified 2026-09-08 on `PO4JvLrhWhw`). The watch page and innertube serve datacentre IPs differently, so `fetchYouTube` falls back to oEmbed alone and the draft is built from the title. When the title is a date - Shorts are routinely titled "July 8, 2026" - the model has nothing to work from and invents a plausible unrelated recipe (that one produced a spaghetti draft for a chicken salad). The UI does say **"Only the video title was readable, so this recipe is a guess"**; treat that banner as *discard this draft*, not *check the quantities*. Captions are gated the same way, so there is usually no second source.

The way through: fetch the description from a normal machine (`curl` the watch page, regex `"shortDescription":"(.*?)","`, JSON-decode it - it works locally), author the draft, and `POST /api/recipes/create` `{draft, source, want_to_try, cover_url}` directly. It is planner-gated, so `-H "Cookie: gg_role=johnny"` is enough; it creates the Notion page and syncs that one page. Set `source_url` on the draft and `cover_url` to `https://i.ytimg.com/vi/<id>/maxresdefault.jpg` - together they give you the same video hero and "Learn how to make it" CTA the form would have produced.

## Portions (lib/portions.ts)

Recipes are written for Johnny + Lydia together (`Servings = 2`). Plate split 3:2 on protein and grains, equal otherwise. `eatersFactor(eaters, category)`: both→1; johnny→0.6 protein/grain, 0.5 else; lydia→0.4 / 0.5. Never divide by servings. The heart-healthy recipes carry the split per line in the modifier (`J 250 / L 165`) and `Protein 42 g / 28 g` in Notes (read by `lib/plan/hints.ts`).

## Ingredient line grammar (the sync parser is strict)

`<qty>[-<qty>] [<unit>] <name>[, <modifier>]` - qty first; units only from `lib/ingredients/parse.ts` UNIT_MAP; name = everything before the first comma; **parentheticals are stripped** (put notes after a comma); `, to taste` marks unscalable; a line with no leading number is kept for display but never shopped for. `lib/extract/prompt.ts` teaches Claude this grammar; `lib/notion-writer.ts` round-trips it (tested).

## Grocery builder (lib/grocery/build.ts)

planned_meals (week, non-leftover) × ingredients_parsed × `eatersFactor(mealTravel(...).cook)` (travellers out; a leftover source keeps its usual amount; nobody home buys nothing) → `buildGroceryList()` (unit-converting merge, `lib/ingredients/normalize.ts`) → `isStaple` + `shopFor` → `reconcileGrocery()` (keeps ids, checked state, manual rows; un-checks when qty rises) → apply. Reports `recipes_without_ingredients` so a thin list is never silent.

## Commands

```bash
npm run dev                # http://localhost:3000 (dev server for the Browser pane: .claude/launch.json "giggly-gadget" → :3010)
npm run check              # tsc --noEmit + eslint + jest - run before every commit
npm run test               # jest alone (local binary; a stray global jest cannot find @swc/jest)
npm run build              # production build
vercel --prod --yes        # deploy - Vercel's build command is `npm run lint && npm run test && next build` (vercel.json), so red lint or tests FAIL the deploy; next build type-checks, which is why tsc is local-only
```
`evals/recipe-ingest-golden.test.ts` is skipped unless `GOLDEN_ACTUAL` is set (the recipe-ingest skill's golden run; see the skill's `evals/README.md`).
`WebFetch`/curl `https://giggly-gadget.vercel.app/api/sync-now?force=0&cb=<n>` - WebFetch caches a URL for 15 min, cache-bust when re-running.

## Verification (after any UI change) - see FEATURES.md

Green `npm run check` proves the code; it does not prove the page. Before reporting a UI change done: start the dev server in the Browser pane, set the role through `/api/role`, size to 390 px, and walk the affected route per [FEATURES.md](FEATURES.md) (what must show, which labels to find, what writes to prod). Use the sandbox week for anything that plans, rolls or clears; never mark real meals cooked or rate/pin as a test. Report what you looked for and whether it was there, with one screenshot as proof - not a request for Johnny to check on his phone. When a page, tab, chip or role rule changes, update its FEATURES.md row in the same commit.

## Release gate (fix-until-clean)
- Repo: `C:\Users\johnn\code\giggly-gadget`
- Base: `origin/main` (what `vercel --prod` last shipped; `git fetch` first)
- Candidate: the working branch, committed before round 1
- Tests: `npm run check`, plus `node scripts/e2e/screens.mjs` on a production build, and `scripts/e2e/plan-dnd.mjs` when the planner changed; reviewers may run `npm run check` and must not start the app, call its routes or run scripts that read `.env.local` (dev is production data)
- Ships by: `git push origin <branch>:main`, then `npx --no-install vercel --prod --yes` from the clone
- On a hold: open findings go in `wiki/personal/giggly-gadget.md` in the home workspace; Johnny hears the same day

## Working across machines

**This file is UTF-8**: write it with an explicit UTF-8 encoding (PowerShell `Set-Content`/`Out-File` default to ANSI on Windows and double-encode every arrow and star; the whole file was garbled that way in 38a02a9 and repaired 2026-09-05). **Git is the source of truth.** Remote `github.com/swole/giggly-gadget`. The working clone lives at **`C:\Users\johnn\code\giggly-gadget`** (outside OneDrive, which churns `node_modules`). New machine: clone → `npm install` → `vercel env pull .env.local` → copy `.vercel/` if missing.

## Env vars (names only - values via `vercel env pull`)

`NOTION_TOKEN`, `NOTION_RECIPES_DATA_SOURCE_ID`, `NOTION_RECIPES_DB_ID`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PEXELS_API_KEY`, `CRON_SECRET`, **`ANTHROPIC_API_KEY`** (required by `/api/recipes/extract`, `/api/grocery/substitute` and `/api/spend/read-receipt`; optional `CLAUDE_MODEL`, `CLAUDE_SUBSTITUTE_MODEL`, `CLAUDE_RECEIPT_MODEL`). `APP_SECRET` / `NEXT_PUBLIC_APP_SECRET` are unused.

## Key files

| Path | Purpose |
|------|---------|
| `lib/week.ts` | APP_TZ date helpers - every "today"/"this week" decision |
| `lib/role.ts`, `lib/role.server.ts`, `app/api/role/route.ts` | Role cookie |
| `lib/plan/{types,queries,usePlannedMeals,analysis,constraints,hints,copy,digest}.ts` | Planner data, realtime hook, per-recipe analysis, night-before jobs, copy a week, the message for the cook |
| `app/api/plan/meals/…`, `app/api/plan/copy/route.ts` | Plan mutations |
| `lib/grocery/{build,reconcile,shop,staples,labels}.ts`, `app/api/grocery/{build,manual,add,clear}/route.ts`, `app/api/staples/route.ts` | Grocery |
| `lib/portions.ts`, `lib/scale.ts` | Household scaling |
| `lib/recipe-draft.ts`, `lib/extract/{fetch-page,video,prompt}.ts`, `lib/notion-writer.ts`, `app/api/recipes/{extract,create}/route.ts`, `app/api/recipes/[id]/sync/route.ts`, `components/add/AddMealFlow.tsx` | Add-a-meal (web + video) |
| `lib/cards/{types,catalog,store}.ts`, `components/cards/{CardsScreen,ScanPanel,CodeArt}.tsx` | Membership cards. `store.ts` is a `useSyncExternalStore` over localStorage (server snapshot = the built-ins, so SSR paints them). `ScanPanel` **portals to `<body>`** - a fixed panel inside `<main>` renders under the tab bar. Codes carry real quiet zones: Code 128 needs >=10 narrow bars each side or the scanner never locks on. |
| `lib/grocery/auto-build.ts` | Grocery list follows the plan (after()) |
| `lib/grocery/display.ts` | Buyable-units display layer: vulgar fractions, discrete round-ups, cloves→heads, bunches, grated-produce notes, either-or names. Used by GroceryList and the print sheet |
| `lib/cook/annotate.ts` | Inline ingredient amounts in cook-mode steps (overlap-safe, skips author-quantified spots) |
| `components/icons.tsx` | The house stroke-icon family (skillet, basket, fish, leaf, jar…) — tab bar, grocery sections, empty states. No platform emoji in UI chrome |
| `components/plan/PlanThisSheet.tsx`, `components/kitchen/CookedEgg.tsx`, `app/api/cook-log/route.ts` | Plan-this from a recipe; cook / un-cook |
| `app/loading.tsx`, `app/error.tsx` | Route skeleton + error screen (note: content reveals on requestAnimationFrame - a hidden/background tab shows the skeleton until visible) |
| `components/plan/*`, `components/kitchen/*`, `components/nav/TabBar.tsx`, `components/role/*` | UI |
| `lib/nav/hotkeys.ts` (pure + tested), `components/nav/{tabs,useNavHotkeys,ShortcutsSheet}.tsx` | Tab-bar number keys. `tabs.ts` is the one source of the bar's order, so the digits and the bar can't drift; the digit is the item's position (planner 1-5 + 6 for the person button, helper 1-4 + 5), `?` opens the shortcuts card |
| `lib/notion-sync.ts`, `lib/notion.ts`, `lib/recipes.ts`, `lib/ingredients/*` | Sync + parsing |
| `lib/tag-lint.ts`, `scripts/tag-lint.mjs` | Tagging rules (shared by the sync) + Notion audit / fix script |
| `lib/money.ts` | Every amount in integer cents (`toCents / parseSgd / formatSgd / amount2dp / sumCents`); the DB keeps `numeric(8,2)` |
| `lib/spend/{types,summary,match,csv,queries,useExpenses,receipt-schema}.ts` | Spend model, totals and owed, receipt-line → list-row matcher (pure + tested), ledger CSV, server reads (tolerate 0008 missing), Realtime hook, the receipt reader's schema and prompt |
| `components/spend/{MoneyChip,SpendSheet,ReceiptReview,SpendPage}.tsx`, `app/spend/page.tsx`, `app/api/spend/*` | The money chip on each shop heading, the cash / receipt sheet (portals to `<body>`), the review screen, the planners' page |
| `lib/recipe-tips.ts` | Quote/callout lines inside a recipe's Ingredients section become tip cards on the recipe page and in cook mode (the sodium pass writes the fish-buying and lower-salt notes there) |
| `lib/grocery/fresh.ts` | "Buy fresh" line under a seafood row on the shopping list (shop-frozen fish and prawns are usually brined or phosphate-treated) |
| `lib/library/{status,search,filter,shelves,queries,types}.ts`, `components/library/*` | The recipe library: derived status and counts, search, filters, shelves, the sorting deck. `facts.ts` keeps a pin or rating made on one screen true on the others until the server catches up; `kept.ts` is this phone's memory of sorted dishes |
| `lib/images.ts` | Right-sized photos per host; `expiringImage()` refuses signed links that stop working (TikTok covers) |
| `lib/plan/lunch.ts`, `app/api/plan/lunch/route.ts` | Lunch at home vs packed for the office (never packed for someone travelling) |
| `lib/plan/move.ts` (pure + tested), `scripts/e2e/plan-dnd.mjs` | Drag and drop on /plan: the move rules the planner and `PATCH /api/plan/meals/:id` share; the touch + mouse end-to-end harness (puppeteer-core, `npm i --no-save`), which seeds and clears its own sandbox week |
| `lib/plan/travel.ts` (pure + tested), `components/plan/TripSheet.tsx`, `app/api/plan/trips/*` | Travelling: trip coverage, who eats once travellers are out, how much to cook, the kitchen's sentences, validation. TripSheet portals to `<body>` |
| `supabase/migrations/0001…0009` | Schema |

