# TCG HITZ Shopify theme: session handoff

Last updated: 2026-11-26. Paste the "Message for the new session" section into a new Claude Code session to continue.

## Message for the new session

I'm continuing work on the TCG HITZ Shopify theme (Horizon-based) for client Matt. Repo `ehtishamroy/Pokemon`, branch `claude/funny-rubin-bykpre`. Read `docs/session-handoff.md` first.

**How we work**
- Push only to `claude/funny-rubin-bykpre`. No PRs unless I ask. I pull in GitHub Desktop and run `shopify theme push --store=pokemon-emg5m3ur.myshopify.com`.
- I also commit theme-editor changes straight to the branch. ALWAYS `git fetch` and fast-forward before editing, and preserve editor changes in JSON templates. (A past merge left conflict markers and caused "Invalid JSON".)
- Explain first when I ask "explain / is it possible"; build only when I say so.
- Every page uses the homepage style: dark navy, Titan One headings, blue→purple→pink gradients, `tcg-gb` gradient borders, hover lift, `data-hz-reveal` fade-ins.
- Tailwind v3 (`important: true`, `.tcg-scope`, `hz-*` colours). Component CSS goes into `@layer components` in `assets/tailwind-input.css`, then `npm run build:css` → `assets/tcg.css`. The base rule `:where(.tcg-scope) .grid{grid-template-columns:none!important}` means custom grid CSS needs `!important`. Tailwind needs spaces around class names inside Liquid conditionals.
- Commit trailers: `Co-Authored-By: Claude <noreply@anthropic.com>` and `Claude-Session: <session url>`.
- I send client messages to Matt myself; when I ask for a message for Matt, keep it short and non-technical (no setup steps).

**Where we are now (latest pushed commit `18fb936`)**
- Built and live on the branch: homepage, shop/collections, product page (SortSwift description design, full card image), mystery packs, FAQ, Contact, Sell page, Vending Machines page and single machine page (50% profit calculator, 5–6 week lead time, journey), Locations page (Leaflet map) with a "Live Locations" LIVE badge in the header and a teaser on the vending page.
- Vending machine list: **2 per row** with bigger cards. The product grid section (`sections/tcg-home-products.liquid`) has a "Cards per row on desktop" setting (4 / 3 / 2) and passes `size: 'lg'` to `snippets/tcg-home-card.liquid`.
- Parallax background image (site-wide): Theme settings → "TCG Hitz — background & images" → Parallax background image (image, phone image, movement, dark overlay, colour, blur). `assets/tcg-parallax.js` adds a clipped fixed layer to every section in `#MainContent` and the footer. Every TCG section (and the Horizon search/blog/404 sections) has a "Hide parallax background" checkbox, which prints `[data-hz-px-off]`, and that section then shows the animated live background. **New sections must get the same checkbox and the marker line at the top of the file.** New JS files must be listed in `tailwind.config.js` `content`, or their classes get purged.
- Vending media: the machine page gallery (`sections/tcg_vending_product.liquid` + `assets/tcg.js`) plays product videos (uploaded and YouTube/Vimeo) in the main frame. Section `sections/tcg-vm-media.liquid` ("TCG Vending — Media", Photo / Video blocks, full-screen viewer in `assets/tcg-media.js`) sits on the vending page after the machines. It's hidden from visitors until media is added.
- Logo updated (by me).
- My commit `d877980 "fixes"` removed the "operator program" section (`sections/tcg-vm-program.liquid`). It still exists in commit `7387783`. Ask me before restoring it.
- **SKU / remarks: settled, no code.** SortSwift sends the Remarks (Matt's BIN location) only with **orders**: Shopify → Orders → open the order → click the item → "additional details". I confirmed that SortSwift cannot show remarks on products, so nothing can be shown on the product page. TCGplayer/eBay listings are controlled by SortSwift. The 7-digit numbers in Shopify's SKU field look like TCGplayer SKU IDs, not Matt's location code.
- Hide sold-out products: done with Shopify Flow on my side (unpublish at 0 stock, republish when back; vending machines have "Track quantity" off). No theme code.
- Still open from Matt: "filters don't work very well". Partly answered by the new "Set" filter below; ask Matt what else is wrong if he raises it again.

**CURRENT TASK: Commons section + browse cards by set**

What Matt asked (his words, summarised):
1. "Is there a way to scan in bulk cards but not have them mixed in with all the other cards… make a section for commons under cards like you have slabs."
2. "Is there a way to separate cards by their set, e.g. commons or cards that are 151's or Ascended Heroes or Prismatic… on the scroll down when people see cards/commons, cards done by sets so they can scroll through those cards. Can the system automatically recognise that and categorise them as we put them in?"

What we told Matt: yes. SortSwift already sends the set name (Vendor field + tags), so:
- a **"Set" filter** on the cards and commons pages (automatic for every set);
- a **"Browse by set"** section: one row per featured set that customers scroll through, filled automatically as cards are scanned;
- the only manual step is creating a new set's collection once when a new set comes out.

We asked him: (1) which sets to feature first; (2) should set rows show **all cards** from the set or **only commons**. (Check with me whether he has answered.)

How it works (no SortSwift change needed): each scanned card arrives in Shopify with Type `Pokemon Singles` etc., **Vendor = set name**, and tags incl. game, set and **rarity** (e.g. `Common`, `Uncommon`). Shopify automated collections + the Search & Discovery app do the sorting; the theme only displays it.

**Status (2026-11-27): step 0 checked, step 4 built and pushed.**
- Data check: 499 products; Vendor = exact set name (`SV: Scarlet & Violet 151`, `ME: Ascended Heroes`, `SV: Prismatic Evolutions`); every card's "Rarity:" line has a matching tag (`Common` 31, `Uncommon` 12 Pokémon). Set tags are spelled differently from Vendor (`SV Scarlet Violet 151`), so use Vendor in rules. Only Prismatic has commons so far (6 C + 2 U); 151 and Ascended Heroes have none yet.
- A "Commons" collection already exists (handle `commons`) but with loose "any condition" rules (title contains Common/Commons, type equals Common, tag equals Common/Commons); it also catches the 3 Magic commons and misses `Uncommon`. Suggested: Product tag is equal to `Common` OR `Uncommon` (any condition) — and add Product type = `Pokemon Singles` only if Magic must stay out (that needs "all conditions", so then use two collections or just tags).
- All card collections use the default `templates/collection.json` (`tcg_main_collection`).
- Built: `sections/tcg-set-rows.liquid` + `snippets/tcg-set-row.liquid`. **Automatic mode (default)** groups the page's collection (or a picked one) by Vendor, so every set gets its own row with no per-set collection; optional "Sets to show first" list (one exact name per line, case-insensitive). Reads the first 250 cards; shows only on page 1 and hides while filters are on. "View all" uses `?filter.p.vendor=` when the Search & Discovery Vendor filter exists, else `/collections/vendors?q=`. **Hand-picked mode** = `set_row` blocks (collection each). Reuses the `.hz-rail` scroller + `initHzRail` in `assets/tcg.js` (no new JS); `.hz-set-rail` column CSS in `assets/tailwind-input.css`.
- `templates/collection.commons.json` (hero "BULK COMMONS." → strip → browse-by-set → catalog with real collection tabs → banner/why/community) and "Commons" added to the Cards mega menu.
- Done 2026-11-27 (live, theme 189019947096): files pushed with `--only`; Commons collection uses template `commons`, rules = Tag is `Common` OR Tag is `Uncommon` (46 cards); Search & Discovery filter "Set" (source Vendor) added and moved to the top. The old empty "Set" filter (metafield `custom.set`) was removed; filters are now Set (Vendor), Rarity. Live check: 8 set rows on /collections/commons, "View all" filters correctly.
- Watch out: commit `s` (420668b) was a theme pull taken before these files were on the store and deleted them; restored in 22624a0. Check for unexpected deletions before committing a pull.
- Optional next: add the section to `collection.json` (card pages) from the theme editor; Step 3 (one collection per set) is only needed for Hand-picked mode.

**Update 2026-11-28 (Matt: "highest value first", commons not needed):** all card collections (Pokémon Cards, All Singles, Commons, Graded Slabs, Sealed, Magic) default to **Highest price** in Shopify admin; Cards menu link = `/collections/all?sort_by=price-descending` (the built-in all page has no admin sort); "Commons" removed from the Cards menu (page still exists at /collections/commons). `templates/collection.json` now starts with the set rows ("TOP CARDS BY SET.", `row_order: cards` = most valuable set first, `min_cards: 20` so small collections skip them). Live theme updated with `--only` pushes; note a template push drops settings the live section doesn't know yet — push the section first. Then (Matt: phones scroll too long; Singles vs Pokémon Cards confusing): "Rows on phones" = 3 on card pages / 4 on Commons, a "See all cards" button next to the heading scrolls to the grid (JS in `assets/tcg.js`, `[data-hz-jump]`, because the theme's smooth-scroll blocks #anchor jumps), and "Singles" removed from the Cards menu.

Steps — the ones marked "me" are mine in Shopify admin; Claude walks me through them click by click:
0. **Check data (me):** open one common card per featured set in Shopify admin; note the exact **Vendor** text and whether a `Common` tag exists. Everything depends on the exact spelling. If the rarity tag doesn't exist, find another signal (e.g. the description's "Rarity:" line, which is not usable by collection rules — then consider tags via Shopify Flow, or price).
1. **Commons collection (me):** Collections → Create → Automated → "Commons" → Product tag **is equal to** `Common` (+ `Uncommon` with "any condition" if Matt wants both). Use "is equal to", not "contains" ("Common" is inside "Uncommon"). To keep commons out of the main pages, add Product tag **is not equal to** `Common` (all conditions) to "Pokemon Cards" / "Trading Cards – All Singles"; if that option isn't offered for tags, Claude proposes another way.
2. **Set filter (me):** Apps → Search & Discovery → Filters → Add filter → **Vendor**, rename the label to **Set**, move it near the top. It shows in the existing filter panel (`sections/tcg-shop-catalog.liquid`; long lists already scroll — consider adding a search box inside long filter lists).
3. **Set collections (me):** for each featured set: Collections → Create → Automated → name = set → **Vendor is equal to** `<exact vendor>` (+ Product tag is equal to `Common`, "all conditions", if Matt wants only commons in the rows). Note each collection's handle.
4. **Theme work (Claude):**
   - New section `sections/tcg-set-rows.liquid` ("TCG — Browse by set"): heading/eyebrow/text settings + blocks `set_row` (collection picker, optional title override, number of cards, "View all" label). Each row: set name + count + "View all" link, horizontal scroll-snap row of `snippets/tcg-home-card.liquid` cards with prev/next arrows on desktop and swipe on phones. Rows with an empty collection are hidden from visitors and show a hint in the theme editor. Homepage style; add the "Hide parallax background" checkbox + marker line like the other sections. Reuse existing patterns (`tcg-home-products` for cards, `hz-gallery-arrow` buttons). Small JS for the arrows in `assets/tcg.js`, or a new file added to `tailwind.config.js` `content`.
   - Commons page: create `templates/collection.commons.json` (copy the structure of `templates/collection.figma-template-collection.json`: `tcg-shop-hero` "COMMONS" + browse-by-set rows + `tcg-shop-catalog` + banner/community). I then assign that template to the Commons collection in Shopify admin (Collection → Theme template).
   - Also offer the "Browse by set" section on the main cards collection page (which template do the card collections use in the live store? `collection.json` uses `tcg_main_collection`, `collection.figma-template-collection` uses `tcg-shop-catalog` — check with me).
   - Header: add "Commons" to the cards mega menu in `sections/header-group.json` (`tcg-header` → `mega_item` blocks, like "Graded slabs" → `shopify://collections/graded-slabs`), link `shopify://collections/commons` (or the real handle).
   - Render with a liquidjs harness and check with Playwright at 390 / 768 / 1440 (rows scroll, arrows work, no horizontal page overflow); theme check (baseline 32 offenses); commit + push.
5. **After pushing (me):** pull in GitHub Desktop → `shopify theme push` → assign the Commons template → in the theme editor add one row per set collection.
6. **Test:** Matt scans a few cards of a featured set → they appear in Commons, the set collection, the Set filter and the row.
7. **Later, when a new set comes out:** only step 3 (create its collection) + "Add block" in the theme editor. The Set filter updates by itself.

**Other open items (do not start unless I ask)**
- Locations map shows "API KEY REQUIRED" with the CARTO dark tiles. Quick fix: theme editor → Map style → "Standard (OpenStreetMap)". A code fix (OSM tiles plus a dark filter) was planned but I did not approve it.
- Confirm the Skate Plaza address and coordinates in the Locations page (approximate now) and remove duplicate Skate Plaza cards.
- Add-on prices, real machine products in Shopify, replacing Pokémon IP imagery, homepage mobile spacing, hiding the conditions accordion for slabs, replacing the merchandise sample cards, real-time stock on the locations map (later, bigger job).
- Domain tcghitz.com is connected. Store publish and SortSwift login checks are pending on Matt's side.

**Technical reference**
- SortSwift data: Type is `<Game> Singles/Sealed`; Vendor is the set; tags carry game, set, rarity; variants are Condition / Language / Printing. Card details live in the description as `<ul><li><strong>Label:</strong> <p>value</p></li>`. Slabs have variant titles like "Grade 10 - CGC 6109439086". Collections are automated rules ("contains", and "Variant's title contains Grade/CGC/PSA/BGS/SGC" for slabs). Mystery packs use the tag `mystery`.
- "Sold out" always showing is a Shopify location setting: the location must "Fulfill online orders".
- Test harness lives in the session scratchpad and is wiped on restart. Rebuild: install `liquidjs` in a scratch folder, render a section's Liquid with the settings from a JSON template, screenshot with Playwright (`require('playwright')` works; Chromium is preinstalled). Theme check via `@shopify/theme-check-node`; baseline is 32 offenses, none from my files.
- Known pre-existing test failures: "all images load" (pikachu avif blocked in the sandbox plus the hero image) and mobile spacing on the homepage.
