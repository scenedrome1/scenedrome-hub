# Design themes and Publish — design

Status: awaiting owner approval. Nothing built yet.

## Intent
The owner wants to try and keep several complete looks for the Hub, and to
stop design edits from changing what every user sees the moment they are made.
Edits are prepared first, then released with one Publish button.

## Goals
- Themes: the built-in SCENEDROME look plus up to 3 custom themes, shown as
  buttons at the bottom of the Design settings.
- A custom theme is a full, editable copy of the design, desktop and mobile
  overrides included. New theme copies the current look, asks for a name, and
  becomes the active theme. Rename and delete are available. At 3 custom
  themes, New theme is disabled.
- Mobile behaves as today: a change applies to desktop and mobile together,
  unless the control's phone button was used, which creates a mobile-only value.
  A theme keeps those mobile-only values.
- Publish: one main button at the top of the Design tab. Until pressed, design
  changes (including switching theme) are a draft only the owner sees. Publish
  releases the current design and active theme to all users. Discard returns
  the draft to what is published.
- Undo and redo keep working on the draft.

## Non-goals
- Per-user themes, scheduled publishing, version history beyond undo/redo and
  Discard, light/dark variants of a theme.

## Anti-goals
- Any edit reaching other users before Publish.
- A theme that looks different when reopened (images or mobile values lost).

## Constraints found in the code
- All design lives in one object saved to one shared database row
  (settings.id = 'brand'). Every user loads it, the sign-in page reads it
  before login, and changes arrive live to everyone. Today every edit saves
  straight to that row.
- That object also holds non-design settings (reminder timing, who can delete,
  catalog-style settings). Those keep saving instantly; only design keys move
  behind Publish.
- Page background images are embedded in the object, so theme size grows with
  custom images.
- Row-level security: everyone can read settings rows, only owners write.

## Approaches considered
1. Full copy of the design per theme (chosen): simple, exact, undo-friendly.
   Cost: images repeat per theme; show a size warning when large.
2. Store only differences from defaults: lighter, but old themes shift when
   defaults change, and much more logic. Rejected.
3. Store image links only: light, but a theme breaks if an image is replaced.
   Rejected.

## Decisions (owner's)
- Max 3 custom themes, as buttons at the bottom of the Design settings.
- Themes stay editable.
- Changes reach all users only through a main Publish button on the Design tab.
- Desktop changes apply to mobile unless the mobile button is used.

## My calls (to be checked)
- The draft lives in a second settings row ('brand_draft') so the shared row is
  untouched until Publish. A small SQL update hides that row from non-owners.
- Branding colours, fonts and logo count as design and follow draft/Publish.
- The owner sees the draft across the whole Hub, with a clear "Unpublished
  changes" pill, so pages can be checked before publishing.
- Themes and the active theme are saved in both rows, so Discard can restore them.
- Deleting the active theme switches to SCENEDROME in the draft.

## Left to the builder
Exact list of design keys vs operational keys, the SQL file name, visual styling
of the strip (compact, icon-first, one universal button style), and the size
warning threshold.

## Planned third system: Active (owner's words, to be decided later)

A very colourful, glowing mode where every important thing pops and feels active, yet stays cinematic, stylish, powerful and bold. Reference: dark glass cards on a deep green-black field, one electric-green gradient hero card, a glowing dotted-ring focus card with a sparkle icon, soft inner glows, large bold type and arrow buttons.

- Light, Dark and Active are three separate systems; none may leak into another (each stores its own palette, gradients and images).
- Colour controls will gain a third switch position when Active is built; the per-theme key scheme (Light keys end in `L`) extends with `A`.
- Not designed in detail or approved yet; no code until the owner decides.
