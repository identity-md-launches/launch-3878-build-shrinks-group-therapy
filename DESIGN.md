# SHRINKS site design

How the mint site in `web/` looks and behaves, for anyone adding to it. Source of truth: [`web/src/styles.css`](web/src/styles.css) (tokens and all component styles), [`web/src/ui.tsx`](web/src/ui.tsx) (shared pieces) and [`web/scripts/art.mjs`](web/scripts/art.mjs) (pictures).

## Overview

A comic page for people who collect degen art. Thick near-black ink lines, flat colour, and the edition's own characters. Three ideas from the brief carry it:

- **The couch.** The hero ends in one long purple couch with the group seated on it, running off both edges of the screen.
- **The balloon.** What a character says goes in a white speech balloon with a tail. The mint is the hero's balloon; the collection's tagline is the story's.
- **Orange is a punchline.** On the page it marks one word, "Bitcoin". It is never a control or a status. (Characters may hold orange coins; that is artwork.)

The page is flat. Surfaces have an ink line and no shadow. There is one light theme.

## Colors

Hex, declared on `:root`. Components use the role tokens, never the palette names.

| Role token | Value | Use |
| --- | --- | --- |
| `--color-hero`, `--color-hero-ray` | `#A78BFA`, `#B6A0FC` | Hero sunburst |
| `--color-page` | `#F2ECFF` | Default band, input track, quiet hover |
| `--color-surface` | `#FFFFFF` | Balloons, dialogs, fields, owner band |
| `--color-night`, `--color-text-night` | `#090714`, `#F2ECFF` | Story and footer |
| `--color-outline`, `--color-text`, `--color-focus` | `#090714` | Ink lines, text, focus ring |
| `--color-text-soft` | `#4A3F63` | Hints, roles, disabled labels |
| `--color-divider` | `#DDD0FB` | Row lines, disabled fill |
| `--color-action`, `--color-action-hover`, `--color-on-action` | `#7132F5`, `#5419CF`, `#FFFFFF` | Filled buttons, mint progress |
| `--color-selected` | `#22D3EE` | Chosen quantity or family, the "mint open" dot |
| `--color-punchline` | `#FF911E` | "Bitcoin" in the story quote |
| `--color-error` | `#B3123F` | Failed actions, field errors, permanent actions |

Dark bands set `--color-focus` to cyan. Contrast computed from these values: text on hero 7.33 and on its rays 8.96, text on page 17.32, white on action 6.04, soft text on surface 9.62, on page 8.35 and on the disabled fill 6.64, text on selected 11.04, text on punchline 8.86, error on surface 6.83.

## Typography

- `--display`: **Grandstander** 900, comic lettering. Headings, the quote, the minted count.
- `--body`: **Atkinson Hyperlegible Next**, 400 for reading and 700 for labels, buttons and values.

Both are variable `woff2` files bundled from Fontsource (Latin subset, `font-display: swap`), falling back to Trebuchet MS. Only weights 400, 700 and 900 are used.

| Token | Size | Use |
| --- | --- | --- |
| `--text-small` | 14px | Hints, captions, trait table |
| `--text-body` | 16px | Text, buttons, fields |
| `--text-lead` | 20px | `h3`, dialog and balloon titles, hero line on wide screens |
| `--text-figure` | 28px | Minted count, quote on narrow screens |
| `--text-section` | 32px, 44px from 60rem | `h2`, quote on wide screens |
| `--text-headline` | 38px, 68px from 60rem | The one `h1` |

Headings are balanced with line height 1 to 1.08; body is 1.5. Prose is capped at 26em to 38em. Counts use tabular figures. Copy is sentence case.

## Layout

- `.band` is a full-width section with `--band` (64px, 104px wide) above and below. `.wrap` inside it holds content at 80rem with a `--gutter` of 16px, or 40px wide, and respects safe areas.
- `.section-head` holds the `h2` and one sentence.
- **Below 30rem** the header's "Switch to Ink" is hidden because it cannot fit beside the wordmark and address. The mint button and the wallet sheet both offer it.
- **Below 40rem** the wallet dialog is a bottom sheet; the gallery has two columns.
- **From 40rem** the gallery has three columns, and contract facts and portrait details become two-column.
- **From 48rem** the header shows section links.
- **From 60rem** headline and balloon sit side by side, the family list replaces the select, the gallery has four columns, and story and owner settings are two-column.
- Order on phones is headline, balloon, couch, so the mint is on the first screen. The page was checked at 320, 390, 1280 and 1440.
- `.couch img` is centred and cropped by the hero; its height is `clamp(14rem, 24vw, 30rem)`.

## Elevation & Depth

None by shadow. Order comes from colour bands, ink lines and one `::backdrop` behind dialogs. Never pair a shadow with an ink line.

## Shapes

- `--line`: 3px ink on controls. Balloons, dialogs and the hero edge use 4px.
- `--radius` 12px on controls; `--radius-balloon` 28px on balloons and dialogs.
- Portraits stay square. The gallery is a comic page: a near-black block with 4px gutters.

## Components

| Component | Source | Notes |
| --- | --- | --- |
| Button | `.button`, `.button-quiet`, `.button-danger`, `.button-small`, `.button-wide` | 48px (44px small). Filled for the action, quiet for the rest. Rest, hover, pressed (`scale .96` when motion is allowed), focus, disabled. |
| Text button | `.link-button` | Underlined, 44px tall |
| Balloon | `.balloon` and `.tail` in `Mint.tsx`; `.story-quote` | One speaker each |
| Mint | `Mint.tsx` | One button walks connect, switch, mint. Every blocked state has a label and a sentence saying why. |
| Dialog | `Dialog` in `ui.tsx` | Native `<dialog>`: Escape, backdrop and × close it, and focus returns to the opener |
| Wallet rows | `WalletRows` in `Wallet.tsx` | Mark, name, 48px |
| Transaction status | `useTx` in `tx.ts` with `TxStatus` in `ui.tsx` | A live region. Text comes from the receipt's events, never the simulation. |
| Field | `Field` in `Owner.tsx`, `.field` | Visible label, hint below; an error replaces the hint, marks the input and takes focus |
| Setting row | `Setting` in `Owner.tsx` | Name and current value, then one control |
| Family list | `.roster` and `.family-select` in `Gallery.tsx` | The same filter for wide and narrow screens |
| Facts | `ContractFacts` in `App.tsx` | A `dl`, ruled rows |

## Do's and Don'ts

- Do draw new pictures by adding to `web/scripts/art.mjs` with the generator's own functions.
- Do report a new contract action through `useTx`, with a message read from its event.
- Do keep one filled button per view outside the owner's list.
- Don't use orange for a control, or cyan for anything not selected or live.
- Don't put boxes inside boxes, or labels above headings.
- Don't set the wordmark in type; use `art/wordmark.svg`, which keeps I, N and K cyan.

**To add a section:** a `<section className="band" aria-labelledby>` in `App.tsx`, a `.wrap`, a `.section-head`, then ruled rows or a grid. Link it from the header `nav`.
