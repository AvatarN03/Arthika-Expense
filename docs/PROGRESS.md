# ARTHIKA progress

## Latest checkpoint: Phase 13.1 Home screen layout refinement

- Added **Phase 13** (13.1–13.5, one subtask per tab screen) to `docs/ROADMAP.md`.
- Updated semantic color tokens in `src/constants/theme.ts` to replace the monochrome green palette with crisp neutral dark/light surfaces (`#0A0D0C`/`#131816` in dark, `#F6F8F7`/`#FFFFFF` in light), neutral primary/secondary text, a high-contrast mint Hero card (`heroBackground`/`heroText`/`heroTextSecondary`), and distinct semantic accents (`destructive`, `info`, `accent`, `warning`, `positive`).
- Extended `AmountDisplay` (`src/components/ui/amount-display.tsx`) with `size="hero"` (`38px` tabular) and `themeColor` support.
- Rebuilt `HomeScreen` (`src/app/index.tsx`) following the user's reference mockup and UX rules:
  - Dynamic greeting + `"Where is your money?"` header with Bell and Privacy Eye controls.
  - Prominent Mint Hero Balance card with active currency pill (`defaultCurrency` from Settings) and source count.
  - Conditional section rendering: when no sources exist, hides empty sections completely and shows only clean **Quick setup** shortcuts (**Add a money source**, **Manage EMIs**, **Currency & preferences**); when sources exist, shows horizontal **Money Sources** cards, **Cash Tracking** summary (only when a cash source exists), 3-column **Financial Snapshot** (`Spent`, `EMIs`, `Available`), and renders **Upcoming EMIs**, **Recent Activity**, and collapsible **Insights** only when populated.
  - Replaced middle-of-screen quick action buttons with a bottom-right floating `+` FAB (`Add expense`), shifting balance updates/transfers out of Home toward Sources (`13.2`).
- Verified with `npm test` (207 tests: 54 database + 153 domain/helper), `npx tsc --noEmit`, and `EXPO_NO_TELEMETRY=1 npx expo lint` (0 errors/warnings).
- Next proposed subtask: Phase 13.2 Sources screen (`src/app/sources.tsx`) refinement, after user review on Expo Go.

## Previous checkpoint: Phase 12 visual redesign, charts, and screen polish (12.1–12.4) (historical)

- **12.1**: Scaled `ThemedText` hierarchy (`title` `48px` → `28px`, `subtitle` `32px` → `20px`, `heading` `22px` → `18px`), refined `Card` variants (`default` / `hero` / `subtle` with subtle borders), added shared `AppIcon` / `IconBadge` (`src/components/ui/app-icon.tsx`), `StatusBadge` (`src/components/ui/status-badge.tsx`), `BreakdownBarChart` (`src/components/ui/breakdown-bar-chart.tsx`) + pure `buildBreakdownSegments` (`src/domain/chart-data.ts`), and removed unused starter template files.
- **12.2**: Redesigned `HomeScreen` (`src/app/index.tsx`) with an uncluttered **Hero Balance Card** (Tracked balance + Available (30d) + Spent this month), compact 3-column horizontal icon **Quick Actions**, visual **Insights** charts (Spending by category + Money across sources), and icon/badge-enriched Commitments, Sources, and Activity cards.
- **12.3**: Refreshed `Sources` (`src/app/sources.tsx`) and `Activity` (`src/app/activity.tsx`) with `hero` summary cards, visual breakdown charts (Allocation by source type & Filtered spending split), `IconBadge`s, `StatusBadge`s, and tabular amounts.
- **12.4**: Polished `EMIs` (`src/app/emis.tsx`), `Settings` (`src/app/settings.tsx`), and `NotificationCentreModal` with shared `IconBadge` / `StatusBadge` primitives, a 30-day EMI share chart, and clean Settings row icons/dividers.
- Added `tests/chart-data.test.cjs` to `npm run test:domain` and verified with `npm test`, `npx tsc --noEmit`, `npx expo lint`, and `npx expo export --platform android --max-workers 1`.

## Previous checkpoint: Phase 11.5 Activity search, multi-filters, and period summary (historical)

- Added `src/domain/activity-filter.ts` (`resolveActivityDateBounds`, `filterActivityTransactions`, `summarizeActivityTransactions`) supporting keyword search across descriptions, categories, payment methods, source names, and amounts alongside type, date-range (`All time`, `This month`, `Last 7 days`, `Last 30 days`, custom `YYYY-MM-DD`), category (including custom categories & `Uncategorized`), and money-source filters.
- Upgraded `ActivityScreen` (`src/app/activity.tsx`) to query full local history via `transactionRepository.listByDateRange({})`, compute currency-safe filtered period expense summaries (excluding voided entries, transfers, and adjustments), and surface an expandable filter bar with quick **Reset**.
- Added `tests/activity-filter.test.cjs` to `npm run test:domain` and verified with `npm test`, `npx tsc --noEmit`, and `npx expo lint`.
- Phase 11 (Functional gaps, theme, and persistence fixes) is now complete; ready for Phase 12 (Visual redesign, charts, and screen polish).

## Previous checkpoint: Phase 11.4 Home spending summary, upcoming EMI preview, and direct balance picker (historical)

- Added `src/domain/spending-summary.ts` (`localMonthBounds`, `calculateMonthlySpendingTotals`, `listUpcomingEmiPreview`) computing per-currency current-month expenses (excluding transfers, adjustments, and voided items) and prioritizing up to 4 upcoming EMI commitments within 30 days.
- Added unbounded `transactionRepository.listByDateRange` in `src/database/repositories/transactions.ts` so monthly spending totals remain exact regardless of activity row limits.
- Created `UpdateBalancePickerModal` (`src/components/sources/update-balance-picker-modal.tsx`) so tapping **Update balance** on Home lets users pick any active source and immediately open `CashReconciliation` (for cash) or `UpdateBalance` (for bank/wallet) without leaving Home.
- Updated `HomeScreen` (`src/app/index.tsx`) to display the **Spent in <Month>** card, **Upcoming commitments** preview rows with **View all** → `/emis`, and the direct **Update balance** modal.
- Added `tests/spending-summary.test.cjs` and `listByDateRange` SQLite test in `tests/transactions.test.cjs`; verified with `npm test`, `npx tsc --noEmit`, and `npx expo lint`.
- Next proposed subtask: Phase 11.5 Activity search bar, date-range, category, and source filters with period summary totals.

## Previous checkpoint: Phase 11.3 unified 30-day commitment horizon and Notification Centre (historical)

- Aligned `src/app/emis.tsx` commitment summary, shortfall warnings, and active occurrence horizon to `DEFAULT_COMMITMENT_HORIZON_DAYS` (30 days) matching Home so upcoming commitments and occurrence counts never contradict across tabs.
- Added pure `buildNotificationCentreItems` domain builder (`src/domain/notification-centre.ts`) aggregating 30-day source shortfalls, overdue / due-today / 7-day upcoming EMI instalments, and native reminder permission notices.
- Added `NotificationCentreModal` (`src/components/notifications/notification-centre-modal.tsx`) respecting `useReducedMotion` and Privacy Mode masking, with one-tap deep navigation to `/sources`, `/emis`, or `/settings`.
- Wired a Notification Bell icon with live alert badge beside the Privacy toggle in `HomeScreen` (`src/app/index.tsx`).
- Added `tests/notification-centre.test.cjs` to `npm run test:domain` and verified with `npm test`, `npx tsc --noEmit`, and `npx expo lint`.
- Next proposed subtask: Phase 11.4 Home current-month spending summary, direct Update Balance picker, and upcoming EMI preview list.

## Previous checkpoint: Phase 11.2 persisted & custom expense categories, editable date, and payment method (historical)

- Added migration `009-expense-categories.ts` (`PRAGMA user_version = 9`) adding `transactions.category` and index `transactions_category_occurred`.
- Added `src/database/repositories/category-preferences.ts` persisting custom categories under `app_settings` (`expenses.custom_categories`) with deduplication, validation, and built-in category merging.
- Updated `src/domain/expense.ts` (`category`, `localDateString`, `buildExpenseOccurredAt`), `src/database/repositories/transactions.ts` (`category` read/write and `category` list filter), `src/domain/backup.ts`, and `src/database/repositories/backup.ts` (`SUPPORTED_BACKUP_SCHEMA_VERSION = 9`, keeping backward compatibility with v8 backups).
- Updated `AddExpenseForm` with persisted + inline `+ Custom` category creation, `Today` / `Yesterday` presets + `YYYY-MM-DD` date editing, and `UPI` / `Card` / `Cash` / `Bank transfer` presets + custom payment method input.
- Updated `ExpenseDetailModal`, `ActivityScreen`, and `HomeScreen` to surface category, formatted occurred date/time, and payment method.
- Added `tests/category-preferences.test.cjs`, expanded `tests/expense.test.cjs` & `tests/backup-format.test.cjs`, and verified with `npm test`, `npx tsc --noEmit`, and `npx expo lint`.
- Next proposed subtask: Phase 11.3 unified 30-day commitment horizon across Home/EMIs and Home Notification Bell + Notification Centre.

## Previous checkpoint: Phase 11.1 persisted theme override, default currency, and token cleanup (historical)

- Committed all Phase 10 changes locally (`deee060`, not pushed) and expanded `docs/ROADMAP.md` with **Phase 11** (11.1–11.5) and **Phase 12** (12.1–12.4).
- Added `src/database/repositories/display-preferences.ts` persisting `appearance.theme` (`system` / `light` / `dark`) and `appearance.currency` (`INR`, `USD`, `EUR`, `GBP`, `AED`, `SGD`, or any valid 3-letter ISO currency code) in `app_settings`.
- Added `src/contexts/app-preferences-context.tsx` (`AppPreferencesProvider`, `useAppPreferences`, `useResolvedColorScheme`) and wired `useTheme()`, `_layout.tsx` (`ThemeProvider`, `StatusBar`, `DatabaseProvider` → `AppPreferencesProvider` → `AppLockProvider`), `AppTabs`, `LockScreen`, `HomeScreen`, and `WebBadge` so theme overrides apply across the whole app including lock screens.
- Replaced static Appearance rows in `src/app/settings.tsx` with interactive **Theme** and **Default currency** selectors, called `refreshPreferences()` on backup restore, and wired `defaultCurrency` fallbacks across `AddSourceForm`, `HomeScreen`, `ActivityScreen`, `EMIs`, `AddExpenseForm`, `TransferForm`, and `ExpenseDetailModal`.
- Cleaned up hardcoded `#3c87f7` on `ThemedText` `linkPrimary` so it uses semantic `theme.primary`.
- Added `tests/display-preferences.test.cjs` to `npm run test:database` and verified with `npm test`, `npx tsc --noEmit`, and `npx expo lint`.
- Next proposed subtask: Phase 11.2 persisted expense categories, custom categories, editable expense date, and payment method support.

## Previous checkpoint: Phase 10.7 release build configuration and user-facing limitations (historical)

- Configured release app identifiers (`android.package` and `ios.bundleIdentifier` set to `com.arthika.expense` in `app.json`) and created `eas.json` with `development`, `preview` (internal APK), and `production` (Android AAB / iOS store) build profiles (`appVersionSource: "local"`).
- Added `AboutLimitationsModal` (`src/components/settings/about-limitations-modal.tsx`) using `useReducedMotion` and wired **Settings → About** (`src/app/settings.tsx`) with live app version via `expo-constants` and a **Local data & limitations** modal explaining offline SQLite storage/data-loss risk, manual balances, fixed EMIs, unencrypted JSON backup scope (excluding lock secrets), and mobile vs. web differences.
- Updated `README.md` with EAS release build instructions (`npx eas-cli@latest build`, `npx expo export --platform android`) and MVP scope/limitation documentation.
- Verified with `npx expo export --platform android`, `npm test` (191 tests: 49 database + 142 domain/helper), `npx tsc --noEmit`, and `npx expo lint` (with `EXPO_NO_TELEMETRY=1`).
- Roadmap status: All Phase 0–10 subtasks are complete locally; remote cloud `eas build` / physical-device release QA remains optional when publishing binaries.

## Previous checkpoint: Phase 10.6 accessibility, reduced motion, performance, error-state checks (historical)

- Added `useReducedMotion` hook (`src/hooks/use-reduced-motion.ts`) reading
  `AccessibilityInfo.isReduceMotionEnabled()` and listening to
  `'reduceMotionChanged'`, and applied `animationType={reducedMotion ? 'none' : 'slide'}`
  across all 10 `<Modal>` presentations (`src/app/index.tsx`, `sources.tsx`,
  `emis.tsx`, `ExpenseDetailModal`, `PinSetupModal`, `RestoreConfirmationModal`).
- Upgraded compact touch targets (filter/settings chips, `View all` links,
  Home recent activity rows, `Try again` and `Show completed` controls) to
  at least `44dp` height with explicit `accessibilityRole="button"` where
  missing.
- Added consistent initial `ActivityIndicator` loading cards on Home
  (`src/app/index.tsx`) and Activity (`src/app/activity.tsx`) matching Sources
  and EMIs.
- Memoized repository creation with `useMemo` inside `EditEmi`,
  `UpdateBalance`, `CashReconciliation`, and `ReconciliationHistory`.
- Existing 191 tests (49 database + 142 domain/helper), TypeScript
  (`tsc --noEmit`), and Expo ESLint pass with 0 warnings.
- Next proposed subtask: Phase 10.7 release build and user-facing limitations,
  after review.

## Previous checkpoint: Phase 10.5 end-to-end review of core flows (historical)

- Switched Sources (`src/app/sources.tsx`) and Activity (`src/app/activity.tsx`)
  to `useFocusEffect` so balances and transaction lists stay fresh when
  switching tabs after Home actions, EMI payments, or backup Restore.
- Wired Home (`src/app/index.tsx`) **Update balance** quick action and
  **View all** links (`Money sources` → Sources, `Recent activity` → Activity)
  via `router.push(...)`, and conditionally mounted `AddExpenseForm` /
  `TransferForm` inside their `<Modal>` containers so forms reset cleanly on
  reopen.
- Made Activity rows tappable to open `ExpenseDetailModal`
  (`src/components/expenses/expense-detail-modal.tsx`) and updated
  `ExpenseDetailModal` to load and display the transaction's source name and
  actual `currencyCode` instead of hardcoding `'INR'`.
- Added `getCurrencySymbol(currencyCode)` in `src/lib/money.ts` and wired it
  into `AddExpenseForm` and `TransferForm` so amount inputs reflect the
  selected source's currency symbol.
- Added 1 unit test in `tests/money.test.cjs` (191 total tests: 49 database +
  142 domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass with 0
  warnings.
- Next proposed subtask: Phase 10.6 accessibility, reduced motion, performance,
  error-state checks, after review.

## Previous checkpoint: Phase 10.4 overwrite confirmation and safe import (historical)

- Added `refreshPrivacy()` to `PrivacyProvider` (`src/contexts/privacy-context.tsx`)
  so restoring a backup immediately updates in-memory Privacy Mode from
  SQLite without rewriting it.
- Built `RestoreConfirmationModal` (`src/components/settings/restore-confirmation-modal.tsx`)
  displaying filename, export timestamp, record counts (`moneySources`,
  `transactions`, `reconciliations`, `emiSchedules`, `emiPayments`), an explicit
  overwrite warning (noting PIN/biometric/auto-lock settings are preserved),
  double-submit guards, and **Replace and restore** / **Cancel** actions.
- Wired **Settings → Data → Restore** (`src/app/settings.tsx`) to pick and
  validate `.json` backups via `backupImportService.pickAndValidateBackup()`,
  open `RestoreConfirmationModal` only on valid selections, execute
  `backupRepository.restoreDocument()`, refresh Privacy Mode and reminder
  preferences, and re-sync OS reminder notifications.
- Existing 190 tests (49 database + 141 domain/helper), TypeScript
  (`tsc --noEmit`), and Expo ESLint pass.
- Next proposed subtask: Phase 10.5 end-to-end review of core flows, after
  review.

## Previous checkpoint: Phase 10.3 validate and restore (historical)

- Added `BackupSummary` and `summarizeBackupDocument` to `src/domain/backup.ts`.
- Added `createBackupRepository(client).restoreDocument()` in
  `src/database/repositories/backup.ts`: validates the input document/JSON
  first, checks `doc.schemaVersion <= PRAGMA user_version`, deletes child
  tables before parent tables, and re-inserts all six tables inside one atomic
  `client.transaction` (keeping `SecureStore` PIN/biometric/auto-lock data
  untouched).
- Added `createBackupImportService` (`src/services/backup-import-core.ts`) and
  `backupImportService` (`src/services/backup-import.ts`) using SDK 58
  `File.pickFileAsync` on mobile and `<input type="file">` on web to pick,
  read, and validate `.json` backups before returning `{ document, summary }`.
- Added 3 tests in `tests/backup-restore.test.cjs` registered under
  `test:database` in `package.json` covering atomic replacement, close/reopen
  persistence, mid-transaction rollback, and import-service validation (190
  total tests: 49 database + 141 domain/helper); TypeScript (`tsc --noEmit`)
  and Expo ESLint pass.
- Next proposed subtask: Phase 10.4 overwrite confirmation and safe import,
  after review.

## Previous checkpoint: Phase 10.2 export (historical)

- Installed SDK 58-compatible `expo-file-system` (`~58.0.16`) and
  `expo-sharing` (`~58.0.24`) via `npx expo install` (`expo-sharing` config
  plugin added to `app.json`).
- Added `createBackupRepository(client).exportDocument()` in
  `src/database/repositories/backup.ts` to read `PRAGMA user_version` and all
  six tables inside a single transaction, returning a validated
  `BackupDocumentV1` with disallowed security keys stripped.
- Added `createBackupExportService` (`src/services/backup-export-core.ts`) and
  `backupExportService` (`src/services/backup-export.ts`) using SDK 58
  `File`/`Paths.cache` + `Sharing.shareAsync` on mobile (with a safe local-file
  fallback when sharing is unavailable) and a browser `Blob` JSON download on
  web.
- Wired **Settings → Data → Backup** (`src/app/settings.tsx`) with loading
  state, export result/error feedback, and a note explaining that backups are
  unencrypted JSON and exclude PIN, biometric, and auto-lock settings.
- Added 2 tests in `tests/backup-export.test.cjs` registered under
  `test:database` in `package.json` (187 total tests: 46 database + 141
  domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 10.3 validate and restore, after review.

## Previous checkpoint: Phase 10.1 define versioned backup format (historical)

- Added the pure versioned backup schema and validator in
  `src/domain/backup.ts` (`BACKUP_FORMAT = 'arthika-backup'`,
  `BACKUP_FORMAT_VERSION = 1`, `SUPPORTED_BACKUP_SCHEMA_VERSION = 8`,
  `RESTORE_POLICY = 'replace-all'`).
- Defined `BackupDocumentV1` / `BackupDataV1` covering `moneySources`,
  `transactions`, `reconciliations`, `emiSchedules`, `emiPayments`, and
  `appSettings` while preserving IDs and relationships.
- Added `isBlockedBackupSettingKey`, `sanitizeAppSettingsForBackup`,
  `createBackupDocument`, `serializeBackupDocument`, `validateBackupDocument`,
  and `parseAndValidateBackup` to enforce SQLite field constraints, duplicate-ID
  checks, transfer debit/credit pairing, reconciliation consistency, cross-table
  foreign keys, and exclusion of PIN/biometric/security secrets.
- Documented the v1 backup format and replace-all policy in `docs/DATABASE.md`.
- Added 4 unit tests in `tests/backup-format.test.cjs` registered under
  `test:domain` in `package.json` (185 total tests: 44 database + 141
  domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 10.2 export, after review.

## Previous checkpoint: Phase 9.6 review sensitive information exposure (historical)

- Audited screen masking, console logging, error strings, `SecureStore` vs
  `app_settings` separation, and OS notification payloads.
- Added `redactAmounts` support to `planEmiReminders`
  (`src/domain/emi-reminders.ts`), `planShortfallReminders`
  (`src/domain/shortfall-reminders.ts`), and
  `syncShortfallAlertsFromDataWithService`
  (`src/services/shortfall-reminders-core.ts`), omitting currency amounts and
  numeric payload fields (`shortfallMinor`) from scheduled notifications when
  `redactAmounts` is true.
- Extracted `syncAllRemindersFromData` (`src/services/reminder-sync.ts`) and
  wired `redactAmounts: isPrivacyEnabled || hasPin` across Home
  (`src/app/index.tsx`), EMIs (`src/app/emis.tsx`), and Settings
  (`src/app/settings.tsx`), re-syncing reminders when Privacy Mode or App Lock
  toggles and explaining the boundary in Settings.
- Added redaction unit tests in `tests/emi-reminders.test.cjs` and
  `tests/shortfall-reminders.test.cjs` (181 total tests: 44 database + 137
  domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Phase 9 (Privacy and app lock) is now complete. Next proposed subtask:
  Phase 10.1 define versioned backup format, after review.

## Previous checkpoint: Phase 9.5 app lifecycle and auto-lock policy (historical)

- Added pure auto-lock policy definitions and timing logic in
  `src/domain/app-lock.ts` (`AUTO_LOCK_POLICIES`: `immediately`, `30s`, `1m`,
  `5m`; `DEFAULT_AUTO_LOCK_POLICY = '5m'`, `AUTO_LOCK_LABELS`,
  `parseAutoLockPolicy`, `shouldLockOnResume`).
- Persisted `AUTO_LOCK_STORAGE_KEY` in `src/services/pin-storage-core.ts`
  (`SecureStore`, cleared automatically when App Lock is disabled).
- Wired `AppState.addEventListener('change', ...)` in `AppLockProvider`
  (`src/contexts/app-lock-context.tsx`) to re-lock on background/resume
  according to the selected timeout, guard active OS biometric prompts against
  accidental re-lock loops, expose `lockNow()` for manual locking, and show an
  opaque ARTHIKA background shield overlay while `appState !== 'active'` so
  open forms stay intact without leaking balances in the OS app switcher.
- Replaced the placeholder Auto-lock row in Settings (`src/app/settings.tsx`)
  with interactive timeout chips and added a **Lock now** action when App Lock
  is enabled.
- Added timeout/resume and policy-persistence unit tests in
  `tests/app-lock.test.cjs` (179 total tests: 44 database + 135
  domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 9.6 review sensitive information exposure, after
  review.

## Previous checkpoint: Phase 9.4 biometric unlock where supported (historical)

- Installed SDK 58-compatible `expo-local-authentication` (`~58.0.3`) via
  `npx expo install` and added the `expo-local-authentication` config plugin
  (with `faceIDPermission`) to `app.json`.
- Added `createBiometricsService` in `src/services/biometrics-core.ts` and
  `biometricsService` in `src/services/biometrics.ts` to inspect
  `hasHardwareAsync`, `isEnrolledAsync`, and `supportedAuthenticationTypesAsync`
  and run `authenticateAsync` with `disableDeviceFallback: true` and `"Use PIN"`
  fallback, safely handling web, missing hardware, unenrolled biometrics,
  cancel, and lockout states.
- Extended `src/services/pin-storage-core.ts` with `BIOMETRICS_STORAGE_KEY` and
  `setBiometricsEnabled` in `SecureStore` (cleared automatically when App Lock
  is disabled) so `AppLockProvider` stays independent of SQLite.
- Updated `AppLockProvider` (`src/contexts/app-lock-context.tsx`) and
  `LockScreen` (`src/components/security/lock-screen.tsx`) to offer automatic
  and retryable biometric unlock alongside the PIN pad fallback.
- Wired the **Biometrics** switch and live capability/enrollment status in
  Settings (`src/app/settings.tsx`), requiring a biometric check before
  enabling.
- Added 4 unit tests in `tests/biometrics.test.cjs` and expanded
  `tests/app-lock.test.cjs` (178 total tests: 44 database + 134
  domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 9.5 app lifecycle and auto-lock policy, after
  review.

## Previous checkpoint: Phase 9.3 secure PIN setup/verification (historical)

- Installed SDK 58-compatible `expo-secure-store` (`~58.0.3`) and `expo-crypto`
  (`~58.0.9`) via `npx expo install` and added the `expo-secure-store` plugin
  to `app.json`.
- Added pure 4-/6-digit PIN validation and salted iterated SHA-256 hashing /
  constant-time verification in `src/domain/app-lock.ts`
  (`validatePinFormat`, `createPinCredential`, `verifyPinCredential`,
  `parseStoredPinCredential`), ensuring plain-text PINs are never stored.
- Added `createPinStorageService` in `src/services/pin-storage-core.ts` and
  `pinStorageService` in `src/services/pin-storage.ts` storing credentials in
  device secure keystore (`SecureStore`, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`) and
  safely marking web as unsupported.
- Added `PinPad` (`src/components/security/pin-pad.tsx`), `LockScreen`
  (`src/components/security/lock-screen.tsx`), `PinSetupModal`
  (`src/components/security/pin-setup-modal.tsx`), and `AppLockProvider`
  (`src/contexts/app-lock-context.tsx`) mounted in `src/app/_layout.tsx`
  above `DatabaseProvider` so locked apps never mount tabs/balances behind the
  lock screen.
- Wired **App lock** setup/disable and **Change PIN** flows in Settings
  (`src/app/settings.tsx`), requiring current-PIN verification before change or
  disable.
- Added 5 unit tests in `tests/app-lock.test.cjs` registered under
  `test:domain` in `package.json` (174 total tests: 44 database + 130
  domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 9.4 biometric unlock where supported, after
  review.

## Previous checkpoint: Phase 9.2 persist privacy preference (historical)

- Extracted shared `app_settings` query and boolean helpers
  (`readAppSetting`, `upsertAppSetting`, `parseBooleanSetting`,
  `normalizeBooleanSetting`) into `src/database/repositories/app-settings.ts`
  and reused them in `src/database/repositories/reminder-preferences.ts`.
- Added `createPrivacyPreferencesRepository` in
  `src/database/repositories/privacy-preferences.ts` persisting
  `'privacy.enabled'` (`DEFAULT_PRIVACY_ENABLED = false`) in the existing
  schema v8 `app_settings` table.
- Updated `PrivacyProvider` (`src/contexts/privacy-context.tsx`) to hydrate the
  saved preference from SQLite before rendering child screens (preventing any
  unmasked balance flash on launch when Privacy Mode is enabled) and persist
  toggles/updates across restarts with error rollback and `privacyError`
  surfacing in Settings (`src/app/settings.tsx`).
- Added 3 real-SQLite tests in `tests/privacy-preferences.test.cjs` registered
  under `test:database` in `package.json` (169 total tests: 44 database + 125
  domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 9.3 secure PIN setup/verification, after review.

## Previous checkpoint: Phase 9.1 global privacy state and amount masking (historical)

- Added `MASKED_AMOUNT` (`••••••`), `formatDisplayMinor`, and
  `formatSignedDisplayMinor` in `src/lib/money.ts` so masked monetary values
  omit digits and signs consistently while still validating inputs.
- Added `PrivacyProvider` and `usePrivacy()` in
  `src/contexts/privacy-context.tsx` and mounted `PrivacyProvider` inside
  `DatabaseProvider` in `src/app/_layout.tsx` so every tab screen and modal
  shares one privacy state (`isPrivacyEnabled`, `setPrivacyEnabled`,
  `togglePrivacy`, `formatAmount`, `formatSignedAmount`).
- Connected `AmountDisplay` (`src/components/ui/amount-display.tsx`) to
  `usePrivacy()` (keeping an optional `masked` override), added the
  accessible eye toggle button to Home (`src/app/index.tsx`), and wired the
  Settings Privacy mode switch (`src/app/settings.tsx`) to the global state.
- Masked inline monetary amounts and screen-reader labels across Home
  (`src/app/index.tsx`), Sources (`src/app/sources.tsx`), Activity
  (`src/app/activity.tsx`), EMIs (`src/app/emis.tsx`),
  `ShortfallWarningsCard`, `EditEmi`, `ExpenseDetailModal`, `UpdateBalance`,
  `CashReconciliation`, and `ReconciliationHistory`.
- Added 2 unit tests in `tests/money.test.cjs` (166 total tests: 41 database +
  125 domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 9.2 persist privacy preference, after review.

## Previous checkpoint: Phase 8.6 shortfall notification triggers (historical)

- Extracted shared `reconcileNotificationsForPrefix` into
  `src/services/notifications-core.ts` and reused it in both
  `src/services/emi-reminders-core.ts` and the new
  `src/services/shortfall-reminders-core.ts`.
- Added pure shortfall reminder planning in `src/domain/shortfall-reminders.ts`
  (`planShortfallReminders`, `shortfallReminderIdentifier`,
  `nextShortfallTriggerAt`), formatting per-source 30-day shortfall alerts for
  the next occurrence of the user's preferred `reminderHour` under the
  `shortfall:` prefix.
- Added `syncShortfallReminders` and `syncShortfallAlertsFromData` in
  `src/services/shortfall-reminders.ts` to compute 30-day shortfalls from
  active sources, ledger entries, active EMIs, and payments, scheduling alerts
  when `shortfallAlertsEnabled` is true and pruning resolved or disabled alerts
  without touching `emi:` notifications.
- Wired `syncShortfallAlertsFromData` into Home (`src/app/index.tsx`), EMIs
  (`src/app/emis.tsx`), and Settings (`src/app/settings.tsx`).
- Added 5 unit tests in `tests/shortfall-reminders.test.cjs` registered under
  `test:domain` in `package.json` (164 total tests: 41 database + 123
  domain/helper); TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Phase 8 (Notifications) is now complete. Next proposed subtask: Phase 9.1
  global privacy state and amount masking, after review.

## Previous checkpoint: Phase 8.5 optional reminder preferences (historical)

- Added migration 8 (`src/database/migrations/008-app-settings.ts`, schema
  version 8) creating the `app_settings` table; version-zero through
  version-seven databases upgrade without a reset.
- Added `createReminderPreferencesRepository` in
  `src/database/repositories/reminder-preferences.ts` persisting
  `emiRemindersEnabled` (default `true`), `emiLeadDays` (default `[3, 1, 0]`),
  `reminderHour` (default `9`), and `shortfallAlertsEnabled` (default `false`).
- Extended `syncEmiRemindersWithService` and `rescheduleEmiScheduleWithService`
  with an `enabled` flag (`enabled: false` prunes all `emi:` notifications).
- Wired reminder preference controls (Payment reminders switch, Reminder timing
  lead-day chips, Preferred time preset chips, Shortfall alerts toggle, and a
  local-only caveat) into Settings (`src/app/settings.tsx`) with immediate
  `syncEmiReminders` updates on change, and loaded persisted preferences in
  Home (`src/app/index.tsx`) and EMIs (`src/app/emis.tsx`) before syncing.
- Added 3 real-SQLite tests in `tests/reminder-preferences.test.cjs` and 1
  disabled/custom-preference test in `tests/emi-reminders.test.cjs` (159 total
  tests: 41 database + 118 domain/helper); updated schema v8 assertions in
  `tests/database.test.cjs` and `tests/transactions.test.cjs`. TypeScript
  (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 8.6 shortfall notification triggers, after
  review.

## Previous checkpoint: Phase 8.4 edit/pause/complete/cancel/reschedule behaviour (historical)

- Added `emiSchedulePrefix` and `emiOccurrencePrefix` in
  `src/domain/emi-reminders.ts` so reminders can be targeted per schedule or
  per occurrence.
- Added `cancelEmiScheduleRemindersWithService`,
  `cancelEmiOccurrenceRemindersWithService`, and
  `rescheduleEmiScheduleWithService` (sharing a single
  `reconcileRemindersForPrefix` path that prunes stale OS notifications even if
  permission was later denied) in `src/services/emi-reminders-core.ts`, and
  exported wrappers in `src/services/emi-reminders.ts`.
- Updated `EditEmi` (`src/components/emis/edit-emi.tsx`) to pass the saved
  `EmiSchedule` back to `onSaved`, and wired lifecycle reminder hooks into
  `src/app/emis.tsx` (create, edit save, pause/complete cancel, resume
  reschedule, and mark-paid occurrence cancel) and `src/app/index.tsx`
  (non-blocking `syncEmiReminders` on Home load).
- Updated `src/services/notifications.ts` to simplify Android channel creation
  (`name` + `importance`) with a safe fallback when Expo Go's
  `ExpoNotificationChannelManager` rejects custom channel calls.
- Added 4 lifecycle unit tests in `tests/emi-reminders.test.cjs` (155 total
  tests: 38 database + 117 domain/helper); TypeScript (`tsc --noEmit`) and
  Expo ESLint pass.
- Next proposed subtask: Phase 8.5 optional reminder preferences, after review.

## Previous checkpoint: Phase 8.3 EMI reminder scheduling (historical)

- Added pure reminder planning in `src/domain/emi-reminders.ts`
  (`planEmiReminders`, `emiReminderIdentifier`). For active EMI schedules
  within a 60-day rolling horizon (`DEFAULT_EMI_REMINDER_HORIZON_DAYS`), it
  plans local 09:00 reminders at **3 days before**, **1 day before**, and **on
  the due date** (`[3, 1, 0]`), excluding paid, skipped, paused, completed, and
  past-time triggers and producing deterministic `emi:` identifiers.
- Added `src/services/emi-reminders-core.ts` (`syncEmiRemindersWithService`)
  and `src/services/emi-reminders.ts` (`syncEmiReminders`) to prune stale
  `emi:` notifications and schedule current ones idempotently through the
  central `notificationService` (leaving non-EMI notifications untouched and
  respecting web/denied states).
- Wired `syncEmiReminders` into the EMIs screen (`src/app/emis.tsx`) on load.
- Added 6 unit tests in `tests/emi-reminders.test.cjs` registered under
  `test:domain` in `package.json`.
- Thirty-eight database tests and one hundred thirteen domain/helper tests (151
  total) pass; TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 8.4 edit/pause/complete/cancel/reschedule
  behaviour, after review.

## Previous checkpoint: Phase 8.2 central notification service (historical)

- Added `src/services/notifications-core.ts` (`createNotificationService`,
  `buildNotificationIdentifier`) and `src/services/notifications.ts`
  (`notificationService`) as the single central local-notification boundary for
  the app.
- Exposes `isSupported`, `ensureReady`, `getPermissionStatus`,
  `requestPermissions`, `scheduleAt` (using `SchedulableTriggerInputTypes.DATE`),
  `scheduleInSeconds` (using `SchedulableTriggerInputTypes.TIME_INTERVAL`),
  `sendTestNotification`, `cancelById`, `cancelByPrefix`, `cancelAll`, and
  `listScheduled`. Enforces deterministic identifiers, past-trigger rejection,
  permission guards, Android `reminders` channel setup, SDK 58 foreground
  banner/sound config, and web-unsupported fallbacks.
- Migrated Settings (`src/app/settings.tsx`) onto `notificationService` and
  removed the temporary Phase 8.1 `src/lib/notifications-validation*.ts` and
  `tests/notifications-validation.test.cjs` files.
- Added 8 unit tests in `tests/notifications-service.test.cjs` registered
  under `test:domain` in `package.json`.
- Thirty-eight database tests and one hundred seven domain/helper tests (145
  total) pass; TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 8.3 EMI reminder scheduling, after review.

## Previous checkpoint: Phase 8.1 validate Expo Notifications on target platform (historical)

- Installed `expo-notifications` (`~58.1.11`, SDK 58-compatible via
  `npx expo install expo-notifications`) and added the `"expo-notifications"`
  config plugin to `app.json`.
- Added `src/lib/notifications-validation-core.ts` (pure capability and
  permission orchestration tested under Node) and
  `src/lib/notifications-validation.ts` (native `expo-notifications` adapter
  with SDK 58 foreground handler `shouldShowBanner` / `shouldShowList` /
  `shouldPlaySound: true`, Android `reminders` notification channel setup
  before Android 13+ permission prompts, `SchedulableTriggerInputTypes.TIME_INTERVAL`,
  and safe web fallback).
- Added 6 unit tests in `tests/notifications-validation.test.cjs` registered
  under `test:domain` in `package.json`.
- Added a "Test local notification" row and live permission/feedback display to
  Settings (`src/app/settings.tsx`) so local notification delivery can be
  verified directly on Android / Expo Go without affecting web.
- Thirty-eight database tests and one hundred five domain/helper tests (143
  total) pass; TypeScript (`tsc --noEmit`) and Expo ESLint pass.
- Next proposed subtask: Phase 8.2 central notification service, after review.

## Previous checkpoint: Phase 7.9 per-source EMI shortfall warnings (historical)

- Added `calculateSourceShortfalls` and `SourceShortfall` in
  `src/domain/emi-commitments.ts`. It compares each source's tracked balance
  against its combined unpaid EMI commitments within the horizon without
  mixing currencies, returning sources where `committedMinor > trackedMinor`
  (including negative tracked balances and missing/archived source balances
  treated as zero).
- Added 4 unit tests in `tests/emi-commitments.test.cjs` covering combined
  per-source EMIs, covered/zero-commitment exclusions, negative balances, paid
  EMI exclusions, currency isolation, duplicate-source validation, and
  safe-integer overflow checks.
- Added the reusable `ShortfallWarningsCard` component in
  `src/components/emis/shortfall-warnings-card.tsx` showing affected source
  names, tracked balance, upcoming EMI count/total, potential shortfall, and
  the explicit horizon.
- Wired shortfall warnings into Home (`src/app/index.tsx`, 30-day rolling
  horizon, both the summary warning card and per-source inline warning text)
  and EMIs (`src/app/emis.tsx`, 90-day horizon, with `useFocusEffect` and
  active-source ledger filtering so cross-tab balance changes stay fresh).
- Thirty-eight database tests and ninety-nine domain/helper tests (137 total)
  pass; TypeScript and lint pass.
- Phase 7 (EMI) is now complete. Next proposed subtask: Phase 8.1 validate
  Expo Notifications on target platform, after review.

## Previous checkpoint: Phase 7.8 Home commitment horizon and availability (historical)

- User approved the default Home commitment horizon as **next 30 days**
  (`DEFAULT_COMMITMENT_HORIZON_DAYS = 30`), recorded in `docs/FEATURES.md`,
  `docs/DOMAIN-MODEL.md`, and `src/domain/emi-commitments.ts`.
- Extended `src/domain/emi-commitments.ts` with `addDaysToYyyyMmDd` and
  `calculateAvailableAfterCommitments` (`tracked - committed` per currency,
  never mixing currencies).
- Added `listAllEmiPayments()` to `src/database/repositories/transactions.ts` so
  screens can load recorded EMI payments in a single query.
- Wired Home (`src/app/index.tsx`) to load active EMI schedules and recorded
  payments on focus (`useFocusEffect`), displaying **Available after
  commitments** and **Upcoming commitments** per currency with the 30-day
  horizon explicitly explained alongside **Total tracked balance**.
- Refactored `src/app/emis.tsx` to use `listAllEmiPayments()`,
  `addDaysToYyyyMmDd`, and `calculateEmiCommitments` for its 90-day summary.
- Thirty-eight database tests and ninety-five domain/helper tests (133 total)
  pass; TypeScript and lint pass.
- Next proposed subtask: Phase 7.9 shortfall warnings, after review.

## Previous checkpoint: Phase 7.7 upcoming commitment calculations (historical)

- Added a pure EMI commitment module in `src/domain/emi-commitments.ts` exposing
  `calculateEmiCommitments` and `emiOccurrenceKey`. It computes unpaid EMI
  commitments up to an explicit `endDate` (`YYYY-MM-DD`) horizon, grouped per
  `(sourceId, currencyCode)` in `bySource` and totalled per `currencyCode` in
  `totals` without converting or mixing currencies.
- Reuses `generateOccurrences` from `src/domain/emi-occurrences.ts`, includes
  only `active` schedules (excluding `paused` and `completed`), excludes paid
  and skipped occurrences (accepting either a `Set<string>` of keys or an
  array of `{ scheduleId, occurrenceNumber }` refs), and enforces safe-integer
  minor-unit arithmetic and input validation.
- Added 13 Node unit tests in `tests/emi-commitments.test.cjs` and registered it
  in `package.json` under `test:domain`.
- Thirty-eight database tests and ninety domain/helper tests (128 total) pass;
  TypeScript and lint pass.
- No UI or schema changes were made in this step; confirming the default
  commitment horizon and wiring Home/EMIs belongs to Phase 7.8, and shortfall
  warnings belong to Phase 7.9.
- Next proposed subtask: Phase 7.8 confirm commitment horizon before Home
  availability metric, after review.

## Previous checkpoint: Phase 7.6 atomic payment-to-expense linking (historical)

- Added migration 7 creating the `emi_payments` table (schema version 7),
  linking a schedule and occurrence number to the expense transaction that
  settled the instalment. A unique `(schedule_id, occurrence_number)` index
  enforces one payment per instalment; existing version-six databases upgrade
  without a reset. Existing version-zero-through-six upgrade paths remain
  covered by the migration runner.
- Added `createEmiPayment` to the transaction repository. It validates the
  occurrence number and amount, checks the schedule/source are available, and
  in a single queued transaction inserts the linked `expense` debit row plus
  the `emi_payments` link referencing it, returning `{ payment, transaction }`.
  An already-paid occurrence is rejected in-transaction (with the unique index
  as the final guard), so a double tap can never post a second expense row.
  `listEmiPayments(scheduleId)` reads the payments for one schedule so screens
  can derive which occurrences are paid without mirroring a cached flag.
- The EMI list screen now loads payments per schedule, feeds `isPaid` into
  `calculateOccurrenceStatus`, and wires the "Mark paid" button on each
  occurrence card to `createEmiPayment` (with a marking state and error
  surfacing through the existing action-error banner), then refreshes. Paid
  occurrences move to the Past section instead of showing the button.
- No new schema version changes source rules: paid instalments reduce the
  source balance as an expense, matching the established ledger, and remain in
  type `expense` for Activity.
- Thirty-eight database tests (including four new EMI payment tests: atomic
  expense-plus-link and balance effect, already-paid rejection, invalid and
  unavailable input rejection, and close/reopen survival) and seventy-seven
  domain/helper tests pass. TypeScript and lint pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 7.7 upcoming commitment calculations, after
  review.

## Previous checkpoint: Phase 6.3 source balance update flow

- Wired the Sources screen's previously disabled "Update balance" button into a
  real source balance update flow via the new
  `src/components/sources/update-balance.tsx` sheet, opened from each active
  source's action row.
- The sheet shows the currently tracked balance for the source, accepts the
  observed/actual balance through a decimal-pad input, and takes an optional
  reason, then saves through the Phase 6.2 reconciliation repository
  (`create` → `reconcile` → atomic linked adjustment when the difference is
  non-zero), returning `{ reconciliation, adjustment }`.
- Money entered through the UI goes through `parseMajorToMinor` into integer
  minor units; persisted/calculated money never uses floating point. The tracked
  balance from the balance module is passed as the reconciliation's previous
  balance, and save/close refresh the source list.
- The flow surfaces saving/saved/error states, disables inputs and the save
  action while saving, and guards against double submission.
- Twenty-five database tests and thirty-six domain/helper tests pass. TypeScript,
  lint, and an Expo web export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 6.4 cash reconciliation flow, after review.

## Previous checkpoint: Phase 6.2 atomic adjustment/history persistence (historical)

- Added migration 5 creating the `reconciliations` table (schema version 5),
  recording source, previous/entered balances, difference, currency, reason,
  linked adjustment transaction id, and timestamp. Existing version-four
  databases upgrade without a reset.
- Added `createReconciliationRepository` in
  `src/database/repositories/reconciliations.ts`. Its `create` uses the Phase 6.1
  `reconcile` calculation, then in a single queued transaction validates the
  source, creates the linked adjustment (only when the difference is non-zero),
  and inserts the reconciliation record referencing it. Returns
  `{ reconciliation, adjustment }`. `list` and `getById` support history reads.
- Added integration tests covering atomic persistence + balance effect, the
  zero-difference no-adjustment case, archived/unknown source rejection, and
  close/reopen persistence. Twenty-five database tests and thirty-six
  domain/helper tests pass. TypeScript, lint, and an Expo web export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 6.3 source balance update flow, after review.

## Previous checkpoint: Phase 6.1 reconciliation calculation (historical)

- Added a pure reconciliation module in `src/domain/reconciliation.ts` exposing
  `reconcile(input)`, which compares a tracked balance with the actual amount
  the user enters and returns the signed difference plus the single debit/credit
  adjustment to apply (or null when they already agree).
- Money values are validated as safe integers in minor units and the currency
  code is validated as three uppercase letters.
- Added Node unit tests in `tests/reconciliation.test.cjs` covering credit,
  debit, zero-difference, signed-previous-balance, unsafe-integer, and currency
  cases.
- Twenty-one database tests and thirty-six domain/helper tests pass. TypeScript,
  lint, and an Expo web export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 6.2 atomic adjustment/history persistence, after
  review.

## Previous checkpoint: Phase 5.5 verify internal transfer preserves total (historical)

- Added an integration test that creates two sources, records a transfer, and
  asserts the per-currency total tracked money is unchanged, the two source
  balances moved in opposite directions by the exact amount, no expense-typed
  row was created, and both rows are type 'transfer'.
- Twenty-one database tests and thirty domain/helper tests pass. TypeScript,
  lint, and an Expo web export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Phase 5 (transfers) is complete. Next proposed subtask: Phase 6.1
  reconciliation calculation, after review.

## Previous checkpoint: Phase 5.4 transfer activity and source effects (historical)

- The Activity screen now resolves transfer rows into their source/destination
  pair and shows "from X → to Y" for each transfer, so the audit trail is
  readable and the (voided) status is surfaced alongside it.
- Transfer debits and credits flow through the existing ledger projection, so
  source balances and per-currency totals already reflect them correctly;
  transfers are excluded from expense totals.
- Twenty database tests and thirty domain/helper tests pass. TypeScript, lint,
  and an Expo web export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 5.5 verify internal transfer preserves total
  tracked money, after review.

## Previous checkpoint: Phase 5.3 transfer form (historical)

- Added a Transfer form sheet that loads active money sources, requires a
  distinct source and destination, parses the amount to integer minor units,
  stamps the current time, and persists through `createTransfer`.
- Wired the Home "Transfer" button to open the form; Home refreshes on close so
  new transfers update balances and activity immediately.
- Optional note is stored as the transfer's description on both rows.
- Twenty database tests and thirty domain/helper tests pass. TypeScript, lint,
  and an Expo web export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 5.4 transfer activity and source effects, after
  review.

## Previous checkpoint: Phase 5.2 atomic transfer persistence (historical)

- Added migration 4 adding a `transfer_id` column to `transactions` (schema
  version 4), which links the two rows of a transfer together. Existing
  version-three databases upgrade without a reset.
- Added `createTransfer({ sourceId, toSourceId, amountMinor, occurredAt })` to
  the transaction repository. It validates through the Phase 5.1 transfer
  rules, then inserts the debit and credit rows in a single queued transaction,
  linking both to the debit row's generated id. Either both sides exist or
  neither does.
- Both sources must be active (not archived) and distinct. Both rows are
  `type='transfer'` and net to zero across the two sources, so a transfer never
  changes total tracked money and is never an expense.
- Added integration tests covering atomic dual-row persistence, net-zero
  balances, shared transfer_id, same-source rejection, and archived-source
  rejection. Twenty database tests and thirty domain/helper tests pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 5.3 transfer form, after review.

## Previous checkpoint: Phase 5.1 transfer domain rules (historical)

- Added a pure transfer module in `src/domain/transfer.ts` codifying the ledger
  invariants: a transfer is never an expense and never changes total tracked
  money.
- `validateTransfer(input)` requires exactly one distinct source and
  destination, a positive safe-integer amount in minor units, and an ISO
  timestamp with a timezone, returning normalized values.
- `transferLedgerEffects(transfer)` returns the two balanced effects — a debit
  on the source and an equal credit on the destination — in the balance module's
  entry shape, so a future transfer nets to zero across both sources.
- Added Node unit tests in `tests/transfer.test.cjs`, including a check that
  feeding both effects through `calculateTrackedBalances` leaves the currency
  total unchanged. Eighteen database tests and thirty domain/helper tests pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 5.2 atomic transfer persistence, after review.

## Previous checkpoint: Phase 4.5 activity list and basic filters (historical)

- The Activity screen now reads the local database instead of sample data,
  listing up to 100 newest transactions with a type filter chip row (All,
  Expenses, Transfers, Adjustments) showing per-filter counts.
- Voided rows are labelled "Voided", and entries show date, type, debit/credit
  sign, amount in the source's currency, and loading/error/empty states.
- A summary card shows the total of loaded debit expenses and the expense
  count (transfers and adjustments are excluded from expense totals).
- Eighteen database tests and twenty-four domain/helper tests pass; TypeScript,
  lint, and an Expo web export pass. Interactive browser persistence and
  Android/Expo Go checks remain pending.
- Phase 4 (expenses) is complete. Next proposed subtask: Phase 5.1 transfer
  domain rules, after review.

## Previous checkpoint: Phase 4.4 expense detail and edit/correction policy (historical)

- Adopted the domain-recommended correction policy: void-and-reverse. A
  mistaken expense is marked voided (never deleted or rewritten) and an
  equal-and-opposite reversing adjustment is created atomically, so history
  stays auditable and the tracked balance is restored.
- Added migration 3 adding `is_voided` to `transactions` (schema version 3).
  Existing version-two databases upgrade without a reset.
- Added a pure correction rule in `src/domain/correction.ts` (`buildVoidCorrection`)
  that validates a voidable transaction and returns the reverse entry; the
  transaction repository's `voidTransaction(id, reason?)` applies it atomically.
  Ledger projection leaves both the voided original and its reversal present so
  the balance module nets them to zero.
- Added an expense detail modal reachable from Home's recent activity. It shows
  amount, type, direction, timestamp, status, and description, and offers a
  void action with loading/error feedback. Home refreshes after a successful
  void.
- Eighteen database tests and twenty-four domain/helper tests pass. TypeScript,
  whole-project lint, and an Expo web production export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 4.5 activity list and basic filters, after
  review.

## Previous checkpoint: Phase 4.3 source balance/activity update (historical)

- The Home screen now reads the local database instead of showing placeholder
  totals and sample activity.
- It loads active money sources and ledger entries and computes live balances
  through `calculateTrackedBalances`, displaying the total tracked balance per
  currency and each source's current balance.
- Recent activity lists the newest transactions from the bounded activity list,
  with the debit/credit sign, amount, and date. Empty and error/retry states
  are handled.
- After the Add Expense sheet closes, Home reloads its data, so a saved expense
  immediately updates balances and activity. The modal's onRequestClose also
  triggers the refresh.
- Added an integration test verifying saved expenses appear in the bounded
  recent-activity list and update the derived source balance. Sixteen database
  tests and seventeen domain/helper tests pass; TypeScript, lint, and an Expo
  web export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 4.4 expense detail and edit/correction policy,
  after review.

## Previous checkpoint: Phase 4.2 expense creation persistence (historical)

- The Add Expense form now writes to the local ledger instead of being a
  preview-only flow.
- It loads active money sources from the database for the source selector,
  converts the typed amount to exact integer minor units with
  `parseMajorToMinor`, validates through `validateExpense`, and persists with
  the transaction repository's `createExpense`.
- The occurred-at timestamp is stamped as the current time (there is no date
  picker yet); the free-text date field was removed. Categories remain
  display-only because the schema has no category column yet.
- The form shows saving/saved/error states, disables inputs and the save button
  while saving, guards against double submission, and surfaces source-load
  failures.
- Added an integration test mirroring the form's write path (parse → validate →
  createExpense). Fifteen database tests and seventeen domain/helper tests
  pass; TypeScript, lint, and an Expo web export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 4.3 source balance/activity update, after review.

## Previous checkpoint: Phase 4.1 expense domain validation (historical)

- Added a pure expense validation module in `src/domain/expense.ts` that
  validates and normalizes an expense input (positive safe-integer amount in
  minor units, non-empty source ID, ISO timestamp with timezone, optional
  trimmed description and payment method) and returns a typed, normalized
  expense or throws a descriptive error.
- The transaction repository's `createExpense` now consumes this module, so the
  repository, domain, and future expense-creation UI share one validation path.
  Adjustment validation is untouched.
- Added Node unit tests in `tests/expense.test.cjs` covering valid input,
  normalization, optional-field handling, and invalid/boundary cases.
- Fourteen database tests and seventeen domain/helper tests pass. TypeScript,
  whole-project lint, and an Expo web production export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Next proposed subtask: Phase 4.2 expense creation persistence, after review.

## Previous checkpoint: Phase 3.6 verify persistence across restarts (historical)

- Added a connection-level restart test in `tests/persistence.test.cjs` that
  writes sources and transactions through the repository layer, closes the
  database, reopens the same file as a fresh connection (mimicking an app
  restart), and verifies sources, transactions, and the balances derived from
  them survive intact.
- The test asserts both repositories return the pre-restart records unchanged
  and that `calculateTrackedBalances` reproduces the same per-source balances
  and per-currency totals after the reopen.
- Fourteen database tests and eleven domain/helper tests pass. TypeScript,
  whole-project lint, and an Expo web production export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.
- Phase 3 (database foundation) is now complete. Next proposed subtask:
  Phase 4.1 expense domain validation, after review.

## Previous checkpoint: Phase 3.5 database-backed source list/create (historical)

- The Sources screen now uses the queued database client and the money-source
  repository instead of local sample data.
- It loads active and archived sources, creates sources, archives sources, and
  refreshes after writes. Loading, load-error/retry, and archive-error states
  are implemented.
- Displayed balances are calculated from each source's opening balance plus its
  ledger entries through the Phase 3.4 domain function. Per-source balances and
  per-currency totals are shown; archived sources are excluded from the active
  total.
- Added `listLedgerEntries()` to the transaction repository: a minimal
  source/direction/amount projection for balance calculation, separate from the
  bounded activity list.
- Added money input/format helpers in `src/lib/money.ts`. Input is converted to
  exact integer minor units before repository calls; display formatting uses
  the source currency.
- The create form prevents duplicate submissions, validates name, amount,
  currency, and requires a zero-or-greater opening balance. The repository still
  supports signed opening balances for later reconciliation flows. The form
  retains the existing visible INR default and assumes two decimal places;
  supported-currency precision remains an open product decision.
- No expense creation, transaction writes, transfers, or balance updates are
  exposed. Update balance remains disabled.
- Thirteen database tests and eleven domain/helper tests pass. TypeScript,
  whole-project lint, and an Expo web production export pass.
- Interactive browser persistence and Android/Expo Go checks remain pending.

## Previous checkpoint: Phase 3.4 balance calculation domain function (historical)

- Added a pure [balance module](../src/domain/balance.ts) with no React, Expo,
  SQLite, or screen imports.
- Credits add and debits subtract, so expenses, debit/credit adjustments, and
  future paired transfer entries share one signed rule.
- Per-source balances and per-currency totals are calculated from opening
  balances plus ledger entries. Currencies are never converted or added
  together; archive/void filtering remains a caller decision.
- Inputs are validated as safe-integer minor units. Duplicate or unknown source
  references, non-positive amounts, invalid directions, and unsafe overflow are
  rejected.
- No schema, repository, or screen changed. No cached balance column or balance
  mutation was introduced.
- Eight domain tests pass. All twelve existing database tests, TypeScript, and
  whole-project lint pass.
- Next proposed subtask: Phase 3.5 database-backed source list/create, after
  review.

## Previous checkpoint: Phase 3.3 transaction schema/repository (historical)

- User approved the transaction-persistence subtask; no transaction UI or
  expense form is included.
- Schema version 2 adds only `transactions`, its foreign-key constraint, and
  source/date and type/date indexes. Version-zero and version-one databases
  upgrade without resets or sample data.
- Added a typed repository for creating expenses and debit/credit adjustments,
  lookup by ID, and bounded newest-first listing with source/type filters.
  Transfers, edits, voids, categories, and EMI links remain deferred.
- Transaction amounts are positive safe-integer minor units. The repository
  trims text, canonicalizes timestamps to UTC, rejects archived sources for new
  writes, and keeps SQLite constraints as a second line of defence.
- Twelve Node/real-SQLite tests pass, including production migration rollback,
  version-one upgrade preservation, validation, database constraints, ordering,
  archive/history protection, concurrent writes, and file close/reopen
  persistence.
- TypeScript and whole-project lint pass. The transaction browser smoke entry
  was not run in this session, and Android runtime verification remains pending.
- Screens still use sample data and none consume the repositories. Source
  creation/list UI belongs to Phase 3.5.
- Next proposed subtask: Phase 3.4 balance calculation as a domain function,
  after review.

## Previous checkpoint: Phase 3.2 money-source schema/repository (historical)

- User approved the next source-persistence subtask; no source UI or expense
  implementation is included.
- Schema version 1 adds only `money_sources` and its active-list index. Existing
  version-zero databases upgrade without resets or sample source seeds.
- Added a typed repository for create/read/list, non-financial name/type edits,
  and idempotent archive. Archived sources retain stable IDs and references.
- Opening balances remain signed safe-integer minor units. Currency is required
  explicitly; no INR default, conversion, or supported-currency UI was invented.
- No hard-delete, opening-balance edit, or currency-edit API is exposed.
- Eight Node/real-SQLite tests pass, including production migration rollback,
  preservation of pre-existing data, source constraints, validation, concurrent
  creation, archive/reference preservation, and file close/reopen persistence.
- TypeScript and whole-project lint pass. The six shared repository checks also
  pass through Expo's actual web SQLite worker, with cross-origin isolation.
  A full browser reload preserved sources, IDs, money, edits, archive flags, and
  references; the isolated test database was then closed and deleted. No actual
  app database was reset or populated with test data.
- The actual Expo app returned to Home after initializing the production schema.
- Bundled SQLite guidance informed bound parameters, asynchronous access, and
  transaction ownership. No dependency or UI changes were needed.
- Expo Go/Android runtime verification remains pending. Screens still use sample
  data; source creation/list UI belongs to Phase 3.5.
- Next proposed subtask: Phase 3.3 transaction schema/repository, after review.

## Previous checkpoint: Phase 3.1 database foundation (historical)

- User approved direct Expo SQLite and the scoped database foundation.
- Installed `expo-sqlite` 58.0.18 through Expo's SDK-aware installer.
- Implemented a single app-owned connection, serialized access, foreign-key
  initialization, native WAL, transactional migration runner, and React startup
  loading/error/retry handling. No raw database is exposed through context.
- No product migrations or tables exist yet; production schema version is zero.
- Added WASM and COOP/COEP development-server configuration, preserving Expo's
  default middleware. Browser storage remains separate from phone storage.
- Four Node/real-SQLite tests pass, including repeated and failed migrations,
  parameter binding, foreign keys, rollback, queued access, schema downgrade
  rejection, close/reopen persistence, and native-style WAL setup.
- Real Expo web-worker checks passed for migrations, binding, transaction foreign
  keys, rollback, queue isolation, and failed migration rollback. A full browser
  reload preserved records; the isolated test database was then closed/deleted.
- The actual web app reached Home after its database initialized with isolation
  and SharedArrayBuffer available. Installing dependencies required a clean
  Metro restart to remove stale module IDs.
- The loading/error/retry UI is implemented. A network-header fault-injection
  attempt timed out and is not counted as a passed UI recovery test.
- TypeScript passes. SDK-compatible ESLint tooling/configuration was added;
  the final whole-source lint result is recorded below when available.
- The package's bundled SQLite guidance informed connection setup, atomic
  migrations, and preservation of existing web middleware.
- Native Expo Go verification remains pending: no connected Android runtime
  was available. Node/browser results do not establish native restart behaviour.
- Home/Add Expense still use sample data. No source or expense persistence was
  added. Next proposed subtask: Phase 3.2, money-source schema and repository.

Usage and verification details: [database README](../src/database/README.md).

## Previous checkpoint: data-access comparison (historical)

- [Comparison and recommendation](./DATA-ACCESS-RECOMMENDATION.md) completed:
  direct Expo SQLite is recommended for the MVP, pending user approval.
- Drizzle remains a viable alternative; no SDK 58 runtime compatibility or
  benchmark claims are made for it.
- The architecture/database source-of-truth documents still leave the choice
  open. No packages, schema, or application code were changed for this review.
- TypeScript passes; lint is blocked by missing configuration.
- Proposed next implementation: Phase 3.1, SQLite initialization and migration
  infrastructure only. Do not begin product table/repository work yet.

## Previous checkpoint: SQLite compatibility review

- User approved proceeding with SDK-matched SQLite validation after the laptop
  review. No additional UI changes or database implementation were made here.
- [Compatibility findings](./SQLITE-COMPATIBILITY.md) confirm documented SDK 58
  and Expo Go support against the installed SDK metadata. SQLite is not yet
  installed, so runtime behaviour remains unverified.
- Foreign-key/transaction constraints and web setup requirements are recorded
  for the implementation task; they are not implemented features.
- TypeScript passes. Lint remains blocked by missing configuration, and no
  dependency changes were retained.
- Next proposed subtask: compare Drizzle with direct Expo SQLite. Database
  setup and migrations have not started.

## Previous checkpoint: Phase 2 visual review

- Home and Add Expense use temporary sample data; nothing is persisted.
- The Expo app preview is separate from the landing-page prototype.
- Browser review found that Expo NativeTabs renders a floating top menu on web.
  The root layout now reserves space for it on web only; Android/iOS navigation
  is unchanged.
- Browser layout checks used verified CSS viewport widths of 320, 390, and
  768 pixels: the logo clears navigation and the summary amounts stay within the
  viewport. Summary cards stack at 320 pixels.
- Earlier viewport requests did not match the actual browser width; those
  checks are superseded by the verified device-metrics checks above.
- TypeScript and whitespace checks pass. ESLint is not configured; the lint
  command cannot complete without installing/configuring the missing tooling.
- No dependency changes were retained for this review.

## Still awaiting review

- User visual feedback on Home and Add Expense.
- Expo Go checks for Android keyboard, safe areas, native tab icons, and Back.
- Native launch-screen colours are not covered by this browser review.

## Database work still outstanding

Direct SQLite, its connection/migration foundation, the money-source and
transaction schemas/repositories, the pure balance calculation, the
database-backed Sources screen, restart persistence verification, expense
domain validation, expense creation persistence, the database-backed Home
screen, the void-and-reverse correction policy with expense detail, the pure
transfer domain rules, atomic transfer persistence, a transfer form, transfer
activity/source-effect display, transfer verification, the pure reconciliation
calculation, atomic reconciliation/adjustment persistence, the source balance
update flow, the cash reconciliation flow (6.4), EMI schedule persistence and
management (7.1–7.5), and atomic EMI payment-to-expense linking (7.6), pure upcoming commitment
calculations (7.7), and the Home 30-day commitment horizon & availability
metrics (7.8) are implemented. Per-source shortfall warnings (7.9) remain.
Android runtime checks remain pending. Do not start Phase 7.9 automatically.
