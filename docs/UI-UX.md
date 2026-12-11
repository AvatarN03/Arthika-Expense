# UI / UX Specification — ARTHIKA

## 1. Brand

**Name:** ARTHIKA.

The user selected ARTHIKA after comparing generated logo concepts and preferred its logo and colour treatment. The approved logo asset and its actual palette are the source of truth. Do not redraw or replace it without approval.

Brand feel: calm, trustworthy, modern, refined, clear, and useful for everyday money decisions.

Avoid generic fintech clichés, rainbow palettes, excessive gradients, glassmorphism, over-rounded controls, dense report layouts, and decorative motion.

## 2. Design system

Extract/sample actual colours from the approved ARTHIKA logo before defining tokens. Create semantic tokens for:
- Brand primary/supporting green tones.
- Background, surface, text, border.
- Positive, warning, destructive, informational states.
- Typography, spacing, radius, elevation.
- Icon sizing/stroke.
- Light/dark semantic mapping if both themes ship.

Use semantic tokens, not scattered hard-coded colours.

## 3. Navigation

Four primary bottom tabs (`Home`, `Sources`, `Activity`, `EMIs`) flanking a raised circular center **Add Expense** button (`+`), with `Settings` reached from the shared top header (with an explicit Back control in Settings):
1. **Home** — balance hero, Cash Flow timeline, cash tracking, insights, commitments, recent activity.
2. **Sources** — allocation chart, total balance strip, money source rows with per-row action menu, transfers, balance updates.
3. **Activity** — expenses, transfers, adjustments, history, filters.
4. **EMIs** — schedules, due dates, occurrence statuses.
5. **Settings** — privacy, app lock, notifications, categories, payment methods, backup, preferences.

A shared persistent top header (`AppHeader`: ARTHIKA wordmark + unified `[Bell | Privacy Eye | Settings]` button group) sits above the four primary tabs, and users can swipe left or right horizontally to move smoothly between **Home**, **Sources**, **Activity**, and **EMIs**. Bottom navigation icon pills stay fully rounded (`Radii.pill`), displaying only the active tab label with a smooth transition. App lock appears outside normal navigation when authentication is required.

## 4. Home hierarchy

Proposed:
1. ARTHIKA logo and brand name (no time-of-day greeting), paired with a unified button group (`Radii.small`, shared surface/border with vertical dividers) for notification bell, privacy eye toggle, and settings, using theme-aware color in the icon strokes.
2. Minimalist balance hero section with no solid colored banner or title label: oversized regular-weight currency display (`44px`), tappable overlaid money source icons aligned on the right (replacing a separate Money Sources preview on Home), and a subtle bottom underline divider.
3. Cash Flow card (~44–50% viewport height) showing paired horizontal Expense and Income bar charts across the user-selected timeline (`7d`, `month`, `last_month`, `3m`, `6m`, `1y`, `all` via inline dropdown and Settings) with date-only labels, compact right-aligned Expense/Income totals (`K`/`L`/`Cr` for INR, `K`/`M`/`B` for Western currencies), and a bottom Upcoming EMIs (30d) summary row.
4. Cash Tracking summary and quick reconciliation when a cash source exists.
5. Quick actions: Add Expense, Transfer, Update Balance.
6. Upcoming commitments.
7. Recent activity.
8. Insights section with always-visible vertical column bar charts (omitting redundant single-currency codes).

Home should answer: “Where is my money?”, “What needs attention soon?”, and “What can I do now?” It is a numbers-first money expense overview, not a charts or analytics dashboard.

Do not finalise the available-after-commitments figure until its horizon is approved.

## 5. Core screens

- **Sources:** top-right Add Source action, allocation bar chart first followed by total amount, row-based source list with per-row action menu (`Update balance`/`Count cash`, `Edit`, `History`, `Hide`/`Unhide` from overview & expenses, `Archive`), per-source detail/activity sheet, transfer flow, update balance / cash reconciliation with live difference preview.
- **Add expense:** 5/6-height bottom sheet with rounded top corners, drag-to-close handle and backdrop dismiss (no `×` button or header subtitle), horizontal amount + selected source summary with low-balance warning, dropdowns for money source (with live balances), category, and mandatory payment method, Today/Yesterday/Custom calendar date dialog, collapsible `Advanced (optional)` title + description section, clear save feedback, and duplicate-submit protection.
- **Transfer:** from/to/amount/date/note; clear transfer semantics; distinct sources.
- **Activity:** chronological list; distinguish expense/transfer/adjustment; filters; detail explains balance impact.
- **Reconciliation:** previous tracked balance, entered actual amount, difference preview, optional reason, history explanation.
- **EMIs:** active overview, next due date/amount, statuses, detail/history, add/edit/pause/resume/complete, mark paid/link existing expense.
- **Settings:** privacy, lock/PIN/biometrics, timeout, notifications, backup/restore, theme/currency/timeline preferences, custom expense categories and payment methods, about.

## 6. Privacy mode

Eye toggle easy to reach from Home. When enabled, mask all amounts consistently. Keep non-sensitive labels visible where useful. Use shared formatter/component/state rather than screen-by-screen ad hoc masking.

## 7. App lock UX

Focused PIN setup and confirmation; biometric only when supported/enrolled; PIN fallback; clear recovery expectations; auto-lock options: immediately, 30 seconds, 1 minute, 5 minutes; manual lock. Do not reveal dashboard content behind lock.

## 8. Motion and components

Choose one coherent component foundation. Use animation selectively for navigation, sheets/dialogs, small balance transitions, and meaningful confirmations. Respect reduced-motion settings. Do not animate every card/list item.

## 9. Accessibility and layout

Design for common Android phone sizes first. Respect safe areas, system navigation, keyboard behaviour, readable contrast, touch targets, screen readers, and non-colour status cues.

## 10. Design approval

Build a small design-system foundation and one representative screen/flow for user review before expanding all screens. User reviews product UI and behaviour, not routine tests or internal documentation maintenance.
