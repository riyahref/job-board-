---
version: "1.0"
name: HireLens
description: "HireLens's own design system: a midnight-navy product for reading resumes beside jobs. One night sky runs through the whole product: statements stand on it, and the work is done on glass panels in front of it. Light sections remain on the marketing pages. Electric blue marks what can be acted on, cyan marks what the AI found, and a light, tightly set grotesk gives statements their size."

colors:
  night-950: "#080c15"
  night-900: "#0c1220"
  night-850: "#111a2c"
  night-800: "#16213a"
  night-700: "#1f2d4b"
  night-line: "#2a3a5c"
  night-ink: "#e9eefb"
  night-ink-muted: "#a3b0c9"
  canvas: "#f3f5f9"
  surface: "#ffffff"
  surface-subtle: "#edf1f7"
  surface-tonal: "#e2e9f3"
  ink: "#0c1324"
  ink-muted: "#4b5872"
  ink-subtle: "#8792a8"
  hairline: "#d6dde8"
  hairline-soft: "#e5eaf2"
  primary: "#0f1830"
  on-primary: "#f5f8ff"
  primary-night: "#d4e2ff"
  on-primary-night: "#0b1220"
  accent: "#1f5fe0"
  accent-strong: "#174bb8"
  accent-tint: "#e2ebff"
  electric: "#4f8cff"
  cyan: "#3ad0dc"
  cyan-soft: "#8be6ee"
  positive: "#0d7346"
  positive-tint: "#ddf3e7"
  warning: "#8a5600"
  warning-tint: "#faefd8"
  negative: "#b3243d"
  negative-tint: "#fbe4e8"

typography:
  display-hero:
    fontFamily: Hanken Grotesk
    fontSize: 76px
    fontWeight: 300
    lineHeight: 76px
    letterSpacing: -0.04em
  display-section:
    fontFamily: Hanken Grotesk
    fontSize: 52px
    fontWeight: 300
    lineHeight: 56px
    letterSpacing: -0.035em
  heading-page:
    fontFamily: Hanken Grotesk
    fontSize: 32px
    fontWeight: 350
    lineHeight: 38px
    letterSpacing: -0.025em
  heading-feature:
    fontFamily: Hanken Grotesk
    fontSize: 24px
    fontWeight: 400
    lineHeight: 30px
    letterSpacing: -0.015em
  heading-card:
    fontFamily: Hanken Grotesk
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.005em
  body-lead:
    fontFamily: Hanken Grotesk
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0
  body:
    fontFamily: Hanken Grotesk
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0
  ui:
    fontFamily: Hanken Grotesk
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0
  small:
    fontFamily: Hanken Grotesk
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0
  label:
    fontFamily: Hanken Grotesk
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.06em
  mono:
    fontFamily: ui-monospace
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0

rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  frame: 20px
  full: 9999px

spacing:
  "1": 4px
  "2": 8px
  "3": 12px
  "4": 16px
  "5": 24px
  "6": 32px
  "7": 48px
  "8": 72px
  section: 120px
---

# HireLens design system

HireLens's own system, written for this product. The visual direction came from a reference picture the owner supplied: a dark AI product site with layered panels. Nothing was copied from that site, neither its name, words, pictures nor page order.

## Idea

HireLens reads a resume beside a job and points to the line behind every match. The design says it with one picture: a **night** sky for the reading machine, and **glass** panels in front of it for the person's work. Two slow glows and thin lines of light stay in place behind the page while the panels scroll over them. Light sections remain on the marketing pages, where they separate chapters.

The lens (a ring) is the one symbol. It appears in the logo, around a match score, around the steps of a guide and in the landing-page demonstration. It is never decoration.

## Colour

| Role | Token | Use |
|---|---|---|
| Night | `night-950` to `night-700` | The background of the product. Deeper is further back. |
| Night line | `night-line` | Edges of panels on night. Panels also get a 1px top highlight. |
| Night text | `night-ink`, `night-ink-muted` | Text on night. Muted is 7:1 on `night-900`. |
| Canvas | `canvas` | Light sections of the marketing pages. Inside `.night` the same role is `night-900`. |
| Surface | `surface`, `surface-subtle`, `surface-tonal` | Cards, wells, pale blue-grey tiles on marketing pages. |
| Ink | `ink`, `ink-muted` | Text on light. `ink-subtle` is never used for text people need (3:1). |
| Primary | `primary` on light, `primary-night` on night | The one committed action of a view. Midnight fill on light. On night, the gradient from `electric` to `cyan` with dark text. |
| Accent | `accent` | Links, focus rings, active navigation, score bars. 5:1 on white. |
| Electric and cyan | `electric`, `cyan` | Only on night: gradient words, the lens, glows, beams. Cyan means "found by the AI". |
| Status | `positive`, `warning`, `negative` with their tints | Badges and notes. Status is always a word; colour only supports it. |

Gradient text runs from `electric` to `cyan`, at most one phrase per heading.

### Glass

`.night.glass` on the root of a page turns every shared part into glass. The values are the `--glass-*` variables in `tokens.css`.

| Part | Value |
|---|---|
| Panel | A diagonal gradient of blue, a 1px edge, a highlight along the top |
| Field | Cut into the glass: `--glass-well`, darker than the panel |
| Menu, dialog | `--glass-menu`, not see-through, because it is being read |
| Real blur | Not on cards or lists: with many panels it made scrolling clearly slower on a computer without a graphics card, and the sky is soft already |

## Type

One family: **Hanken Grotesk Variable** (OFL, served by HireLens itself because the Content-Security-Policy allows no other origin). Display sizes use weight 300 and tight tracking, so large statements stay elegant; everything that is operated uses 500 to 600. Record identifiers in the audit log and the product drawings use the system monospace.

- `display-hero` grows from 44px on phones to 76px on wide screens.
- `display-section` is for section statements on marketing pages (34px to 52px).
- `heading-page` is the title of every workspace page.
- `heading-card` is the title inside a card.
- `label` is uppercase with tracking: eyebrows and table headings.

## Space, shape and depth

- Spacing steps 4, 8, 12, 16, 24, 32, 48, 72; sections are 120px apart on wide screens.
- Controls are 36px high, 44px on touch screens. Buttons, inputs and selects share the `md` radius (8px). Badges use `sm` (6px). Cards use `lg` (12px); floating product panels use `xl` (16px); marketing frames `frame` (20px). Nothing else is rounded.
- On glass pages, panels lift with their edge and highlight.
- Light surfaces lift with a hairline and one soft shadow. Night panels lift with a gradient fill, a 1px edge and a top highlight, never with heavy shadows.
- The page behind an open menu or dialog is dimmed and slightly blurred.

## Components

- **Buttons**: primary (one per view), secondary (outlined surface), quiet (text), danger (red text on a plain surface, red tint when pointed at; filled only inside the confirm dialog). Hover lifts colour in 120ms; pressed moves 1px down. On night, the primary button is the gradient with a glow, and a band of light crosses it when pointed at; secondary buttons are glass. The actions that matter carry an icon.
- **Inputs and selects**: surface fill, `hairline`-strong edge, accent focus ring of 3px tint plus 1px accent edge.
- **Bar**: no surface or border of its own, on every page. Over a night opening it is transparent and the page runs on behind it; once the page is scrolled it takes the colour of the canvas, slightly see-through, so that the links stay readable.
- **Workspace bar**: the same bar with the pages of the role in it, in one row at the top. One surface slides to the page you are on. The bell and the account menu (profile, settings, sign out) are at its end. There is no side navigation.
- **Page head**: an icon in a glass tile, the title in light display type, one sentence, and “How this works”.
- **Guide**: under the page head, three numbered steps that say what happens on this page. Open at first, closed on phones, and it stays closed once closed. The texts are in `components/ui/guides.ts`; they may only promise what the product does.
- **Journey**: on a dashboard, four steps with ticks from the person's own records. The next one pulses. It leaves when all are done.
- **Cards**: glass, `lg` radius; white with a hairline on light sections. Card titles in `heading-card`.
- **Rows**: one surface with records divided by hairlines; the admin pages use a denser version with a heading row (`data table`).
- **Badges**: `sm` radius, word first.
- **Segments**: tabs in a track; one surface slides to the chosen one.
- **Score ring**: the lens around a score, filled as far as the score goes.
- **Narrow pages** (settings, notifications, forms) are 760px wide and centred.
- **Spotlight**: the brightest glass panel, at the top of each dashboard holding the figures that are really known. Never invented numbers.
- **Panels** (marketing only): layered night panels that draw the product with example data, always labelled "Example".
- **Toolbar**: search and filters in one glass bar above a list, with the count at its end.
- **Ask panel**: a bright glass panel above the job list for a question in the person's own words, with examples to start from.
- **ATS report**: score ring with its four parts, then what to change by section with what each change is worth, then keywords and file checks. A rewritten line stands under the old one, which is struck through; what the person must fill in is marked in amber.
- **Status track**: five steps from Sent to Decision, filled only as far as the application's own history goes.
- **Action groups**: on an applicant, "Read" (resume, estimate) and "Decide" (interview, status) are separate rows.
- **Job card**: company monogram, title, facts as chips, salary and deadline in a footer. The whole card opens the job.
- **Demo entry**: a hairline, one muted sentence and two secondary buttons, under the main buttons of the home and sign-in pages. Never primary.
- **States**: skeletons shimmer and explain a wait of more than four seconds, empty states are dashed panels with an icon in the lens and one next step, errors are red notes with Retry.

## Motion

Movement explains something: where a thing came from, what was read, how far a score goes. Each effect plays once, except the drift, the floating panels and the beams on night, and the lens demonstration.

| Token | Time | Use |
|---|---|---|
| `--fast` | 120ms | Colour. |
| `--panel` | 200ms | Panels, menus and page entrance in the workspace (fade and 6px rise). |
| `--lens` | 420ms | The lens, the sliding surface of the bar and of segments. |
| `--reveal` | 800ms | A part of a page for visitors, the first time it is scrolled to (fade and 28px rise). Items of a group follow each other by `--step` (80ms). Bars and score rings fill in the same time. |
| `--beam` | 8s | Light running along a thin line. Lines keep to the margins, clear of the text, and are left out on phones. |
| `--drift` | 24s | The slow drift of glows on night. |

- **Opening of the home page**: the statement rises line by line, the three panels are dealt, a line of light goes down the front one, and the answers appear behind it. The panels lean a few pixels towards the mouse.
- **Product window**: stands up as it is scrolled to, in browsers that can tie movement to scrolling.
- **Glass pages**: panels rise one after the other when a page opens (`--reveal`, `--step`). The panel under the mouse catches the light. The sky drifts, and light runs along the lines in the margins.
- **Lens demonstration**: goes through the four answers by itself while it is on the screen. It has a Pause button, and choosing an answer stops it.
- Mark a part with `data-reveal` and give the page `useScrollReveal`. Content is hidden only when the script is there to show it again.
- Everything stops under `prefers-reduced-motion`, and nothing is hidden there.

## Rules for screens

- One primary button per view.
- Scores are shown with their evidence and the words "decision support". A score is never shown when the server says there was not enough data.
- Examples on marketing pages say they are examples. No invented customers, statistics or certifications.
- Breakpoints: 560, 768, 900, 1023, 1100. Below 1024px the pages of the workspace open from a menu button in the bar.
