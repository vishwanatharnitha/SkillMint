# Design

## Direction

The background is white, with one red for main buttons, the current page, links and progress. The red is `#ce2130`, the red of the Student Tribe logo as shown on studenttribe.in. There is no dark theme, and tints are kept very faint. The rule for every screen is less information and more clarity: one main action, plain cards and detail on demand.

The palette was chosen to sit comfortably beside a student brand. It does not use Student Tribe's logo or claim to be official.

## Brand

The name is SkillMint, written as one word. The tagline is "Discover. Prove. Earn."

The mark is a coin above two new leaves. Together they also read as a person with raised arms: skill in the student, growth in the leaves, earning in the coin. It is in `SkillMint-Frontend/public/icon.svg`. The mark is white leaves on a red tile.

## Design system

Tokens are in `SkillMint-Frontend/src/index.css`; components are in `SkillMint-Frontend/src/components/ui.jsx`.

| Token | Value | Use |
| --- | --- | --- |
| `page`, `panel` | `#ffffff` | Background, cards, fields |
| `brand` | `#ce2130` | Main buttons, current page, progress |
| `brand-dark` | `#a81a26` | Links, hover |
| `brand-soft` | `#fcf5f3` | Mission section, selected items |
| `ink` | `#1f2937` | Main text |
| `mute` | `#6b7280` | Secondary text |
| `line` | `#e9e6e4` | Borders |
| `win` | `#15803d` | Proof, received money, success |
| `warn` | `#a34a07` | Caution, changes needed |
| `risk` | `#b42318` | High risk, errors |

- **Type:** Manrope, bundled with the app.
- **Shape:** 12 px cards, 8 px controls, thin borders and a faint shadow. No gradients.
- **Icons:** Lucide.
- **Motion:** headings are revealed from left to right, text and cards rise into place one after another, and the homepage title arrives word by word. Each takes about a second and plays once. People who ask their device for reduced motion see none of it.

## Navigation

One top bar with four links. On phones they move into a menu.

| Role | Links |
| --- | --- |
| Student | Home, Explore Gigs, My Workspace, Profile |
| Employer | Home, Manage Gigs, Applicants, Profile |

- **My Workspace** has tabs for applications, Skill Passport, Skill DNA, First ₹500 Mission, earnings, Campus Mode, Skill Bridge, Team-Up Gigs and messages.
- **Applicants** also holds Find talent and messages.
- **Profile** also holds notifications, privacy settings and log out.
- **Trust Radar** stays inside each gig.
- The bell opens notifications. In the demo workspace, a small Demo button opens the guide.

## States

| State | Treatment |
| --- | --- |
| Loading | Skeleton blocks in the shape of the content |
| Empty | One sentence on why, and a button to the next useful action |
| Error | What happened, and Try again |
| Success | A short message, plus the changed status on the page |
| Blocked | The reason, and how to get past it |

## Accessibility

- Text contrast was measured on 36 pages, and every item met WCAG AA.
- Risk, status and skill labels always use words or icons as well as colour.
- Trust Radar and the week planner have full text equivalents.
- Forms have visible labels. Keyboard focus is visible. There is a skip link.
- Dialogs use the native element, which keeps focus inside and closes with Escape.
- Each page has one main heading, and buttons are at least 24 px in both directions.

A screen reader has not been used to test the app.
