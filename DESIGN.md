---
name: مواسم (Mawasem)
description: Seasonal-occasions planner for Kuwait businesses, set like a calm preparation desk.
colors:
  agenda-paper: "#fbfaf7"
  night-ink: "#1f2a36"
  margin-gray: "#6e7681"
  ruled-line: "#dcd8cf"
  desk-blotter: "#f3f1ec"
  seal-red: "#9b3d2e"
  gulf-blue: "#3f5f7a"
  sidr-green: "#6f8a72"
  desert-sand: "#b8925a"
  dusk-plum: "#7a5a72"
  coral-stone: "#8a8f96"
  agenda-paper-dark: "#17191c"
  night-ink-dark: "#e6e3dc"
typography:
  display:
    fontFamily: "Mada, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.15
  headline:
    fontFamily: "Mada, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 300
    lineHeight: 1
    fontFeature: "tnum"
  title:
    fontFamily: "Mada, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.6
  body:
    fontFamily: "Mada, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Mada, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  none: "0px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "14px"
  lg: "18px"
  xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.gulf-blue}"
    textColor: "{colors.agenda-paper}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "44px"
  button-outline:
    backgroundColor: "{colors.agenda-paper}"
    textColor: "{colors.sidr-green}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "44px"
  button-outline-hover:
    backgroundColor: "{colors.desk-blotter}"
  button-quiet:
    backgroundColor: "{colors.agenda-paper}"
    textColor: "{colors.coral-stone}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "44px"
  button-soft:
    backgroundColor: "{colors.agenda-paper}"
    textColor: "{colors.desert-sand}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.agenda-paper}"
    textColor: "{colors.seal-red}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "44px"
  input-underline:
    backgroundColor: "{colors.agenda-paper}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.none}"
    padding: "8px 2px"
    height: "44px"
  nav-tab-current:
    backgroundColor: "{colors.gulf-blue}"
    textColor: "{colors.agenda-paper}"
    rounded: "{rounded.none}"
    height: "44px"
  hint-card:
    backgroundColor: "{colors.desk-blotter}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.none}"
    padding: "10px 12px 12px"
---

# Design System: مواسم (Mawasem)

## Overview

**Creative North Star: "The Preparation Desk" (مكتب التجهيز)**

Mawasem looks like a quiet work desk the week before a season: a ruled agenda open on warm paper, a pen in dark ink, a short checklist, and a message to a supplier ready to go. It is calm and orderly, a little warmer than an official form, but never decorative. Everything on screen is something you write, check, or send.

The system is flat paper. Structure comes from ruled lines (hairlines between rows, a solid ink rule under each section title, a double rule under the page header), not from boxes, shadows or color fields. Color is ink: a small set of muted inks taken from the Kuwaiti landscape (gulf water, sidr leaves, desert sand, dusk, coral stone), each kept for one kind of action. Density is moderate, like a well-kept agenda page: one column, generous row height, 44px touch targets everywhere.

Arabic is the first language and the page reads right-to-left. Mada carries everything in one family, from the 30px light day numerals to the 13px margin notes.

**Key Characteristics:**
- Warm paper background, dark blue-black ink, hairline rules for structure.
- Square corners on every control; outlined buttons, underlined inputs.
- One column, max 760px, the same layout on phone and desk.
- Five landscape inks, each with a fixed job; solid fill only for the primary action and the current tab.
- No shadows, no gradients, no rounded cards.

## Colors

A warm paper-and-ink neutral base with five muted landscape inks used sparingly as outline color.

### Primary
- **Gulf Blue** (gulf-blue): the deep, slightly grey blue of the Gulf on a hazy day. The only solid fill in the system: the primary action on a screen (copy the message, send the code, create) and the current tab in the navigation. Also the checkbox accent.

### Secondary
- **Sidr Green** (sidr-green): the dusty green of a sidr tree. The default outline button (add item, add supplier, open WhatsApp, "add" on a hint) and the pressed state of segmented choices. It means "do this, it moves things forward".

### Tertiary
- **Desert Sand** (desert-sand): a soft, warm ochre. Gentle secondary actions (resend code, an occasion already prepared) and the frame of hint cards; a light tint of it colors text selection.
- **Dusk Plum** (dusk-plum): the muted purple of the sky after sunset. Rare: currently used for sharing an invite on WhatsApp and for deleting a campaign (see Do's and Don'ts on that drift).
- **Coral Stone** (coral-stone): the grey of old coral-stone walls. Quiet, reversible choices: "don't need", cancel, back, restore the automatic text.

### Neutral
- **Agenda Paper** (agenda-paper; dark: agenda-paper-dark): the page and every control background.
- **Night Ink** (night-ink; dark: night-ink-dark): body text, section rules, header double rule, focus outline.
- **Margin Gray** (margin-gray): labels, notes, dates under a day, secondary row text.
- **Ruled Line** (ruled-line): hairlines between rows, input underlines inside lists, textarea ruling, tags.
- **Desk Blotter** (desk-blotter): the only tinted surface: hint cards and button hover.
- **Seal Red** (seal-red): errors, late steps, leave or remove actions. Never decorative.

Every color is declared with `light-dark()` in `app/globals.css`; dark mode keeps the same roles with lighter inks on `#17191c`.

### Named Rules
**The One Solid Rule.** Only Gulf Blue is ever a filled background, and only for the single primary action of a view or the current tab. Every other button is an outline on paper.

**The Ink-Per-Job Rule.** Each ink keeps its job across screens: green moves forward, stone steps back, sand suggests, red warns. A new screen picks the ink by the action, never by taste.

## Typography

**Display Font:** Mada (with system-ui, sans-serif)
**Body Font:** Mada
**Label/Mono Font:** Mada; monospace (ui-monospace) only for invite codes and links.

**Character:** One humanist Arabic-Latin family across a wide weight range: light and large for the dates, bold for the campaign title, regular for reading. It reads like neat handwriting set in type.

### Hierarchy
- **Display** (700, 28px, 1.15): the campaign or page title under the header.
- **Headline** (300, 30px, 1): the day numeral in agenda rows; tabular figures.
- **Title** (600, 15px): section and month headings, with the count in Margin Gray at 400 on the opposite side.
- **Body** (400, 16px, 1.6): rows, inputs (always 16px so iOS never zooms), messages. Row names step up to 600 at 17px in the agenda.
- **Label** (400, 13px, Margin Gray): field labels, notes, secondary row lines, saving status.

### Named Rules
**The Tabular Dates Rule.** Every date, quantity and count uses tabular numerals so columns of days line up like a printed agenda.

## Layout

A single centered column (max 760px, 18px side padding) on every screen size; the desk view is the phone view with more air, not a different layout. Sections are separated by 28px, rows by their own 12–14px padding and a hairline. Field pairs sit in a two-column grid (12px × 16px gaps) that collapses to one column under 520px. Item rows use a named-area grid: name, quantity, unit, category and remove on one line on desk; under 560px they regroup into name + remove, then quantity + unit + category, then the rest. Agenda rows put a 64px date column before the content, separated by a vertical hairline.

Spacing steps observed: 4, 8, 14, 18, 28px.

## Elevation & Depth

Flat. There are no shadows anywhere. Depth is expressed the way paper does it: a 3px double ink rule closes the header, a 1px ink rule opens each section, hairlines in Ruled Line divide rows, and a single tinted surface (Desk Blotter) lifts hint cards off the page.

### Named Rules
**The Paper-Flat Rule.** If something needs to stand apart, give it a rule or the blotter tint, never a shadow or a floating card.

## Shapes

Square everywhere (0 radius): buttons, inputs, tabs, tags, cards, the toast-free status boxes. Borders are 1px. Inputs drop the box entirely and keep only a bottom rule, like a line to write on. The quote message textarea is the one boxed field, ruled with faint lines spaced to its 1.8 line height so the text sits on them.

## Components

### Buttons
Restrained outlined tags of ink, sized for a thumb.
- **Shape:** square (0), 1px outline, min height 44px, 8px × 14px padding, weight 600, no wrapping.
- **Primary:** Gulf Blue fill, paper text. One per view.
- **Default / outline:** Sidr Green outline and text on paper.
- **Variants:** Desert Sand (soft, weight 400), Coral Stone (quiet), Dusk Plum (rare), Seal Red (danger).
- **Hover / Focus:** outline buttons fill with Desk Blotter; primary drops to 90% opacity; focus is a 2px Night Ink outline offset 2px. Disabled is 40% opacity.
- **Icons:** authored 1.75-stroke SVGs (`components/icons.tsx`) at 16–18px, 6px before the label.
- **Destructive confirm:** a second press confirms ("اضغط مرة ثانية للتأكيد"); no modal.

### Inputs / Fields
- **Style:** no box, bottom rule only (Night Ink on forms, Ruled Line inside lists), paper background, 16px, 44px tall. Label above in 13px Margin Gray.
- **Focus:** 2px Night Ink outline.
- **Free text:** `dir="auto"` so Latin names render in their own direction; phone fields are LTR.

### Navigation
- **Style:** a full-width segmented strip with a 1px Night Ink frame and dividers; each tab 44px, weight 600. The current tab is filled Gulf Blue with paper text. Sign out and the organization name sit in a small Margin Gray line under it.

### Segmented choice
- Same strip language at 44px; the pressed option fills Sidr Green with paper text.

### Agenda row (signature)
- 64px date column (light 30px numeral, 13px weekday below, hairline on the inline end), then the occasion name at 17px/600 and a 13px gray line with the countdown. Late items switch the line to Seal Red. Optional action button at the end.

### Schedule checklist (signature)
- Three columns: 22px checkbox, 92px date (600 with a gray weekday), then the step. Done steps strike through in Margin Gray.

### Hint card
- Desk Blotter fill with a hairline frame tinted toward Desert Sand, question in 600, then "add" (Sidr Green) and "don't need" (Coral Stone).

### Quote message
- Ruled textarea (min 240px) followed by the primary copy button and an outline WhatsApp button; several suppliers stack as separate messages divided by a dashed hairline.

## Do's and Don'ts

### Do:
- **Do** keep every control square, outlined, and at least 44px tall.
- **Do** pick button ink by action: Gulf Blue fill for the one primary action, Sidr Green to move forward, Coral Stone to step back, Seal Red to remove.
- **Do** separate content with rules (hairline rows, ink rule under titles) instead of boxes.
- **Do** use tabular numerals for dates, counts and quantities.
- **Do** keep inputs at 16px and labels at 13px Margin Gray above them.
- **Do** use the logo from `public/logo/svg/` as is: ink version on light, paper version on dark, at least 110px wide.

### Don't:
- **Don't** add shadows, gradients, glass, or rounded corners.
- **Don't** fill a button with any color other than Gulf Blue.
- **Don't** add a thick colored stripe on the side of cards or alerts; frame with a hairline instead.
- **Don't** use emoji or text glyphs (×, +, →) as icons; use the authored SVG set.
- **Don't** recolor, rotate or stretch the logo.
- **Don't** introduce a second typeface; Mada covers every role.
- **Don't** extend the current drift where deleting a campaign uses Dusk Plum while other removals use Seal Red; new destructive actions use Seal Red.
