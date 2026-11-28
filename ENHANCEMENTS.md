# SCENEDROME Hub: enhancement pass, 28 Nov 2026

Patched copy of the live hub (hub.scenedrome.com, deployed 28 Nov 13:22 GMT).
`index.live.orig.html` is the untouched live file; `index.html` and `sw.js` have the changes.

## Deploying
The live site changes often, so **don't copy these files over a newer version**.
Instead, run the patch against whatever is current:

```bash
cd scenedrome-hub
curl -s -o index.html https://hub.scenedrome.com/      # or copy from your own source
curl -s -o sw.js https://hub.scenedrome.com/sw.js
python3 tools/apply_enhancements.py
```
Every replacement must match exactly once, or the script stops without writing.
Then publish `index.html` and `sw.js` the way you normally deploy to GitHub Pages.

## What changed
| Area | Change | Why | Verified |
|---|---|---|---|
| Fonts | Brand fonts stored as objects are turned into names | The saved UI font printed as `[object Object]`; Google Fonts answered **400** and no web fonts loaded after sign-in (every screen showed Helvetica/Arial) | Yes, signed in: Inter, Montserrat and Poppins all load |
| Performance | Service worker: page opens from cache if the network hasn't answered in 3.5 s (cache `sd-hub-v10`) | Slow phone signal no longer leaves the splash screen hanging | Parses; the preview browser blocks service workers on localhost (original fails too), so install **not tested** |
| Keyboard | Every `<a data-act>` / `[data-act]` control is now focusable and works with Enter/Space; gold focus ring | 53 controls on the dashboard couldn't be reached by Tab (also P0 in the 20 Nov audit) | Yes, signed in: 72 tab stops on the dashboard (was 0); sidebar tabs in order; Enter switches Team/Mine and survives re-render; dialog opens with Enter, Escape closes it and returns focus, backdrop skipped |
| Dashboard | Team/Mine switch no longer stretches into a 108 px gold block; card headers 28% deeper | Layout bug; six saturated colours competed with the gold accent | Yes, signed in: switch is 41 px (was 108 px) |
| Sidebar | Spacing under the logo's "STUDIOS" | Overlapped the "HUB" label | Yes, signed in: 12 px gap |
| Sign-in | Gold primary button (the "neu" button kit had turned it grey), Show/Hide password, Caps Lock hint, "Signing in…" state, 44 px fields, "Your password" placeholder, phone layout keeps the form above the fold | Usability and accessibility | Yes, desktop + phone |
| Contrast | Sign-in faint text #5f7f75 → #7d9b91 | 4.4:1 → above WCAG AA 4.5:1 | Yes |
| Type | Section labels raised from 10–10.5 px to 11 px | Readability | Sign-in page |
| Motion | Respects "reduce motion" | Accessibility | Code only |
| Tokens | `--sd-*` tokens from Design Revision 02: brand primitives, the five status pairs (Review/Ready/Due/Blocked/Design, light and dark), spacing 4–32, radii 8/12, type scale, target sizes | Base for the next steps below; existing per-person themes and studio branding still control surfaces | Defined; used by the new rules |

Signed-in check (28 Nov): CSS and keyboard layer injected into a live signed-in tab (preview only, nothing saved) on Dashboard, Storage, a project's Edit tab and the phone dashboard at 375 px. No buttons overflow and nothing scrolls sideways on the phone. The 40 px touch-target rule only applies on real touch screens and wasn't exercised.

Sources: `tools/enhance.css`, `tools/enhance.js`, `tools/apply_enhancements.py`.

## Background (28 Nov)
Option B "Arena green" chosen: Arena green #00120E across the app with a soft glow top right, flat sidebar with a gold hairline, cards on Forest #0A231D. Dark theme and sign-in only; the light theme is untouched. Source: `tools/bg-arena.css` (inlined as `<style id="sd-bg-arena">`).

## Phase 1 tidy-up (28 Nov)
One size for buttons (34 px, small 28 px), chips (22 px) and card headers (40 px), tighter card and section spacing. Visual only: no wording changed, no sections hidden. Project page 1,295 px → 1,253 px. Source: `tools/phase1-tidy.css`.

Still to decide before phase 2: which descriptions to remove, whether empty sections collapse, and whether the Settings design page is read-only.

## Phase 2 (28 Nov, in progress)
Settings → Design overview: read-only summary of colours and control sizes, with a pen button (Edit / Done). Edit shows the existing UI Design pickers, which are unchanged and still apply studio-wide. Source: `tools/phase2-design.js`, `tools/phase2-design.css`.

Not yet done: removing plain descriptions and collapsing empty sections (needs a per-screen list before changing wording).

## Font setting collision (28 Nov)
`brand.ui` held both the UI Design style choices and the "Buttons, labels & table heads" font, so saving the font would have overwritten the styles. The font now uses `brand.uiFont`; `brand.ui` is only the style choices. Older text values in `brand.ui` are still read as a font. No re-save needed (this replaces the earlier advice to re-save the font).

## Phone bottom bar (28 Nov)
Staff at 860 px and below, icons only: Home, Projects, Chat (straight to Messages, with unread count), ••• (the former header menu: destinations, Undo, Redo, Style this page, Log out), profile photo. The header keeps Search and Notifications. Clients and partners keep their own bar. Source: `tools/phone-bar.js`, `tools/phone-bar.css`.

## Password reset: what's left
The hub already has the owner's "send reset email" action and the "choose a new password" screen. Still needed: custom email sending (SMTP) in Supabase → Authentication, and https://hub.scenedrome.com/ in the allowed redirect URLs; then a "Forgot password?" link on sign-in can be added.

## Compact pass (28 Nov)
Field titles sit inside the box and move up when filled; tighter form and modal spacing; empty dashboard cards shrink; one chat card style; tighter section spacing; plain descriptions hidden (list in `tools/compact.js`; money, access, visibility and delete text stays). Source: `tools/compact.js`, `tools/compact.css`.

## Duplicates and descriptions (28 Nov)
Descriptions hidden app-wide (list in `tools/compact.js`, taken from the source); warnings about deleting, privacy, passwords, access and money-approval status stay. Repeated page titles, the second status chip, desktop menu page links, the Settings handbook section and the Branding button/badge shape rows are hidden. Everything is hidden, not deleted.

## Project page (28 Nov)
Phones: section tabs are a drop-down; flow shows 10 episodes per line. All sizes: header shows type · genre · episode count, title, company · day and month (no producer name) beside a 96 px image, with Thread, Deal, Add and the menu on one line; tap or click the image to change it (people who can manage the project). Source: `tools/project-page.js`, `tools/project-page.css`.

## Page order and change log (28 Nov)
Notification tip, Quick chat switch and the Finance Cashflow card moved to the end of their pages. Header cards holding only buttons (e.g. + Add service) have no card frame. Services "Recent changes" is a button that opens a pop-up. Source: `tools/compact.js`, `tools/compact.css`.

## Drop-downs and handbook (28 Nov)
Name lists sort A to Z; ordered lists unchanged. Fixed plain-text lists (payment method, delivery, purpose, device/creative kind, channel, department, drive role, cost type, leave type) start with "Type your own…"; database lists don't. Handbook cards show titles only and open on tap. Source: `tools/lists.js`, `tools/lists.css`.

## Thread, text boxes, On hold (28 Nov)
- New project status **On hold**: status menu, header chip, project settings, its own tab on Projects; never counted overdue. The Cashflow still receives it as In Production.
- Phones: the Projects status tabs are a drop-down.
- Timecode-with-frames check box hidden (saved setting unchanged).
- 13px text in boxes; text areas start at one line and grow.
- Thread/chat pages: compact header, calmer background, tighter bubbles, right-to-left text handled, react/delete on hover, single privacy note, floating chat button hidden there.
Source: `tools/chat-forms.css`, `tools/chat-forms.js`, `tools/project-page.js`.

## Header status and Services drop-down (28 Nov)
Project status is one chip, in the normal tag colour for that status, under company and date (tap to change, for people who can manage). Phones: an Overview square plus a "Services" drop-down that shows the chosen section; the list follows the project type.

## Review box (28 Nov)
The Upload video and Add preview buttons are hidden (uploads go through + Add); the Review title sits in the box beside + Add; sort is an icon.

## Project overview (28 Nov)
Review box: title and folder/asset count on the left, sort and Add on the right; contents folded until Add (or the title/count) is tapped. Episodes card without Delivered, Shooting days without Unscheduled; on phones both sit side by side and the four progress tiles share one row.

## Project Details form (28 Nov)
Review List removed from view (its saved entries are kept) and from the Add menu; Cost agreed moved to the Deal page; order is project, client, team, access, services, brief, private. Team and client are added one at a time as tags (client Hub access defaults to "credit only"); extra production companies with +; services have a single + (owners add it to the main Services page; others add it to this project only); prices are set in the quotation. Private is a plain check box. Text box titles disappear once filled. Fixed: filled boxes shown as read-only views were invisible since the compact-forms change. Source: `tools/project-details.js`, `tools/project-details.css`.

## Project Details v2 (28 Nov)
Rows: name / type · genre / count · duration / start · end. Team and client names without frames, role as a frameless drop-down. Access Management shows only roles in use as tap-to-toggle permission tags (All roles for the rest). Drop-down titles are replaced by the chosen option across the hub. "Creative" naming in the form and tab heading.

## Date boxes (28 Nov)
Date and time boxes use the same 44 px box as other fields; iPhone's own large control is reset. Source: `tools/compact.css`. Not tested on a real iPhone.

## Not done yet (recommended next)
1. ~~Re-save the brand UI font~~ not needed: fixed in code (see above).
2. **Slow down the background resync safely.** It re-downloads ~20 whole tables every 55 s (211 requests in 9 min). Realtime already pushes changes, but the Nov 18 schema only publishes 14 tables (not `dms`, `evals`, `rooms`, `bookings`…). Add those to `supabase_realtime`, then resync every 5 min while realtime is connected.
3. **Incremental sync.** Replace the full `select=*` resync with `updated_at > lastSync` queries (needs an `updated_at` column + trigger per table).
4. **Split the 1.2 MB inline script.** Load owner-only modules (Cashflow, publish figures, finance) after sign-in by role; the admin panel markup currently ships to the sign-in page.
5. **Move status chips onto `--sd-status-*`** and replace the 224 hard-coded hex colours screen by screen.
6. **Phone navigation** (audit p.7): Today · Projects · Inbox · More.
7. **Storage screen** showed "Some of that wasn't saved — your account can't change it" just from opening it: a background write is being tried and denied.
8. **Password reset by email** (Supabase built-in), so clients aren't locked out until the owner steps in.
