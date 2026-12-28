# ARTHIKA — Project Memory

Quick reference for future sessions so agents don't need to re-analyze the codebase from scratch.

## Overview
- **App:** **ARTHIKA** — offline-first, local-only personal expense tracker.
- **Version:** `1.3.2` (`app.json` & `package.json`, `android.versionCode: 5`)
- **Android Package / iOS Bundle ID:** `com.arthika.expense`
- **Stack:** Expo SDK 58 · React Native 0.88 · React 19 · TypeScript · Expo Router (`src/app/`) · `expo-sqlite` · `expo-secure-store` · `expo-notifications` · `expo-local-authentication`
- **SQLite Schema Version:** **`12`** (`SUPPORTED_BACKUP_SCHEMA_VERSION = 12`)
- **Core Goal:** Calm, fast, auditable offline-first expense tracking. Do **not** add cloud sync, bank/SMS scraping, crypto/investments, or shared wallets.

## Key Commands & Notes
```bash
npm run typecheck          # tsc --noEmit
npx eslint <files>         # ALWAYS prefer this in Windows sandbox (expo lint can hit EPERM on ~/.expo/state.json)
npm test                   # runs database + domain tests (node --test)
npx expo install <pkg>     # always use for SDK-compatible packages
```

## Directory Map
- `src/app/_layout.tsx` — Root stack, React Navigation `ThemeProvider`, `ToastProvider`, `freezeOnBlur` on `(tabs)`, `settings` slide-from-right card transition.
- `src/app/(tabs)/` — 4 primary tabs inside `AppTabs`: `index.tsx` (Home), `sources.tsx` (Sources), `activity.tsx` (Activity), `due.tsx` (Due — EMIs & personal reminders).
- `src/app/settings.tsx` — 6-item hub (`Privacy & Security`, `Notifications`, `Data`, `Appearance`, `Budget & Expenses`, `About`) with animated sub-pages and Android `BackHandler`.
- `src/components/app-tabs.tsx` — Custom bottom tab bar with raised `FloatingCenterAddButton` (opens `AddExpenseForm` directly at `64%` height — no Expense/Income/Transfer switcher, no wave backdrop).
- `src/components/app-header.tsx` — Always-mounted header (prevents tab jump glitch when opening Settings), logo, bell with top-right overlay count badge, privacy eye, settings gear.
- `src/components/ui/` — Shared primitives: `BottomDrawerSheet` (swipe-down dismissible), `SelectDropdown` (no gap when label is blank), `ConfirmDialog`, `ToastProvider` / `useToast()`, `DonutChart`, `AppIcon` (`colorKey` prop), `Button` (`primary | secondary | ghost | destructive`), `Input` (plain `TextInput`, no `label` prop), `StatusBadge`.
- `src/database/migrations/` — Migrations v1–v12 (`010-income-transactions.ts`, `011-card-money-source.ts`, `012-reminders.ts`). Table rebuilds use `disableForeignKeys: true` and `PRAGMA legacy_alter_table = ON`.
- `src/database/repositories/` — SQLite repositories (`money-sources.ts`, `transactions.ts`, `emi-schedules.ts`, `backup.ts`, `app-settings.ts`, `budget-preferences.ts`, `category-preferences.ts`, `income-category-preferences.ts`, `payment-method-preferences.ts`, `reminder-preferences.ts`, `display-preferences.ts`, `dismissed-notifications.ts`, `source-visibility.ts`).
- `src/domain/` — Pure, testable business logic (balance, money, expense, correction, transfer, reconciliation, EMI occurrences/status/commitments, chart data, activity filter, CSV export, notification centre, app update).
- `src/services/` — Side effects (`notifications.ts`, `emi-reminders.ts`, `reminder-sync.ts`, `backup-export.ts`, `backup-import.ts`, `csv-export.ts`, `app-update.ts`).
- `src/lib/` — Pure helpers: `money.ts` (`CURRENCY_DIRECTORY`, `formatLiveAmountInput`, `parseMajorToMinor`, `formatMinor`), `date.ts` (`formatIsoDateTime` → `"20 Dec, '26 · 14:30"`, `formatYyyyMmDdCompact` → `"20 Dec, '26"`).

## Important Domain & UI Rules
1. **Exact Integer Arithmetic:** All money values are stored as integer minor units (`amount_minor`). Never use floating-point math for stored balances.
2. **Void-and-Reverse Ledger:** Financial fields on transactions are immutable (amount, source, date, type); `ExpenseDetailModal` allows editing metadata (note, category, payment method). Voiding marks `is_voided = 1` and inserts an equal-and-opposite `adjustment` reversal (for transfers, both paired legs void/reverse atomically; for EMI payments, the `emi_payments` link is removed). Reversal entries cannot be voided again.
3. **Offline-First Currency Rule:** Changing **Default currency** sets the default for new sources and prioritizes which existing currency Home displays first — it never relabels existing `INR` balances as another currency.
4. **Money Source Types vs. Payment Methods:** Source types (`bank | cash | wallet | card`) are intentionally separate from Settings → Payment methods (`UPI`, `Card`, `Cash`, `Bank transfer`, etc.) because `cash` triggers denomination counting.
5. **Confirmations & Toasts:** Always show `ConfirmDialog` for state-changing actions (`Mark paid`, `Mark unpaid`, `Pause`, `Resume`, `Mark completed`, `Reopen`, `Void`, `Archive`) and use `useToast()` for transient feedback.
6. **Bottom Drawers:** Use `BottomDrawerSheet` for forms/details/pickers (and include `paddingHorizontal: Spacing.three` inside its scroll content, since the sheet itself does not pad children).
7. **EMI Payments:** Stored as `expense` rows with `category: 'EMI'` and `description: 'EMI: <name>'`. Completed schedules keep their paid occurrences in **Recent payments**.
8. **Activity Pagination & Filtering:** Loads `25` rows per page via `onEndReached` (plus `Load older entries` fallback). Title row hosts a green date-range filter pill (`All time`, `Today`, `Last 7d`, `This month`, `Last month`, `Custom range`) wired straight to SQLite `listByDateRange`.
9. **Income Flow:** Recorded from **Sources → Income** (opens `AddIncomeForm` drawer). Income categories live in Settings → Budget & Expenses (6 defaults + max 2 custom = 8 total).
10. **Dismissed Notifications:** Tapped notification IDs persist in `app_settings` (`notifications.dismissed_ids`) — zero impact on underlying EMI/balance data.

## GitHub Releases APK Self-Update Notes
- For sideloaded Android APKs, **always keep the same `android.package` (`com.arthika.expense`), same signing keystore, and increment `android.versionCode`** on every release.
- Android automatically **preserves the entire SQLite database and SecureStore data** on in-place APK upgrades.
- Update checker reads `expo.extra.githubRepo` (`"owner/repo"`) from `app.json` and fetches `https://api.github.com/repos/<owner>/<repo>/releases/latest`.
- Triggered from **Settings → About → Check for updates** (never blocks offline startup).
