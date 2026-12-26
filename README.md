# <img src="assets/images/arthika-logo-horizontal-color.png" alt="ARTHIKA" width="560">

<p>
  <img src="assets/images/arthika-app-icon.png" alt="ARTHIKA app icon" width="128">
</p>

**ARTHIKA** is a calm, offline-first personal expense tracker built with **React Native**, **Expo SDK 58**, and local **SQLite**. It gives you a clear, auditable picture of money held across bank accounts, cards, everyday cash, and digital wallets—with **no login, no cloud account, no bank/SMS scraping, and no AI service**.

## Download & Install (Android APK)

- **Latest release:** [Download ARTHIKA APK (GitHub Releases)](https://github.com/AvatarN03/Arthika-Expense/releases/latest)
- **Current version:** `v1.3.0` (`android.versionCode: 3`, `com.arthika.expense`)
- **SQLite schema version:** `12` (`SUPPORTED_BACKUP_SCHEMA_VERSION = 12`)

### How to install
1. Open the link above on your Android phone and download the attached `.apk` file.
2. Tap the downloaded APK — if prompted, allow **Install unknown apps** for your browser or file manager.
3. Open **ARTHIKA**. Your ledger starts immediately on-device.

### Updating safely
- Check for updates anytime inside the app via **Settings → About → Check for updates** (never blocks offline startup).
- Releases keep the same `android.package` (`com.arthika.expense`) and signing keystore, so Android performs an **in-place upgrade** that preserves your SQLite database, sources, transactions, EMIs, reminders, and settings.
- Do **not** commit `.apk` binaries to git — attach each built `.apk` to its GitHub Release tag (e.g., `v1.3.0`).

### Publishing a new release
1. Bump `version` in `package.json` & `app.json` and increment `expo.android.versionCode` in `app.json`.
2. Update `MEMORY.md` with the new version and feature summary.
3. Build the APK: `npx eas-cli@latest build --platform android --profile preview`.
4. Tag & push (`git tag v1.3.1 && git push origin v1.3.1`), create a GitHub Release on that tag, and attach the downloaded `.apk`.

---

## Screenshots

> Add your fresh **v1.3.0** screenshots into `docs/screenshots/` using the filenames below, then uncomment the gallery tables (currently commented out so GitHub doesn't display broken images before the PNGs are added).

<!--
### Launch & Security
| Loading | PIN Lock |
| :---: | :---: |
| <img src="docs/screenshots/01-loading.png" alt="Loading screen" width="240"> | <img src="docs/screenshots/02-pin.png" alt="PIN and biometric lock screen" width="240"> |

### Home & Expense Entry
| Home | Add Expense |
| :---: | :---: |
| <img src="docs/screenshots/03-home.png" alt="Home overview screen" width="240"> | <img src="docs/screenshots/04-add-expense.png" alt="Add Expense bottom sheet" width="240"> |

### Sources, Income & Transfers
| Sources | Add Source | Income | Transfer |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/05-sources.png" alt="Sources overview" width="200"> | <img src="docs/screenshots/06-add-source.png" alt="Add Source drawer" width="200"> | <img src="docs/screenshots/07-income.png" alt="Add Income drawer" width="200"> | <img src="docs/screenshots/08-transfer.png" alt="Transfer drawer" width="200"> |

### Activity
| Activity | Add / Detail Activity |
| :---: | :---: |
| <img src="docs/screenshots/09-activity.png" alt="Activity history and filters" width="240"> | <img src="docs/screenshots/10-activity-detail.png" alt="Activity detail drawer" width="240"> |

### Due, Notifications & Settings
| Due (EMIs & Reminders) | Notifications | Settings | Privacy & Security |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/11-due.png" alt="Due tab with EMIs and reminders" width="200"> | <img src="docs/screenshots/12-notifications.png" alt="Notification centre" width="200"> | <img src="docs/screenshots/13-settings.png" alt="Settings hub" width="200"> | <img src="docs/screenshots/14-privacy.png" alt="Privacy and Security settings" width="200"> |
-->

| # | Expected file path | Screen |
| :---: | --- | --- |
| 01 | `docs/screenshots/01-loading.png` | Loading / startup screen |
| 02 | `docs/screenshots/02-pin.png` | PIN & biometric lock screen |
| 03 | `docs/screenshots/03-home.png` | Home overview |
| 04 | `docs/screenshots/04-add-expense.png` | Add Expense bottom sheet |
| 05 | `docs/screenshots/05-sources.png` | Sources list & breakdown chart |
| 06 | `docs/screenshots/06-add-source.png` | Add Source drawer |
| 07 | `docs/screenshots/07-income.png` | Add Income drawer |
| 08 | `docs/screenshots/08-transfer.png` | Transfer drawer |
| 09 | `docs/screenshots/09-activity.png` | Activity list & filters |
| 10 | `docs/screenshots/10-activity-detail.png` | Activity detail / add activity view |
| 11 | `docs/screenshots/11-due.png` | Due tab (EMIs + Collect / Pay reminders) |
| 12 | `docs/screenshots/12-notifications.png` | Notification centre drawer |
| 13 | `docs/screenshots/13-settings.png` | Settings hub |
| 14 | `docs/screenshots/14-privacy.png` | Privacy & Security / Privacy mode |

---

## Key Features (`v1.3.0`)

### Core Tracking & Navigation
- **4 primary tabs + raised center `+` button:** `Home`, `Sources`, `Activity`, and `Due` inside a custom bottom tab bar (`src/components/app-tabs.tsx`), with pull-to-refresh across all four tabs.
- **Fast expense entry:** Center `+` opens the draggable `AddExpenseForm` bottom sheet directly (with amount formatting, category, source, payment method, date, and note).
- **Exact integer money math:** All values are stored as integer minor units (`amount_minor`)—never floating-point balances.
- **Void-and-reverse audit ledger:** Corrections mark original rows `is_voided = 1` with a compact `Voided` badge and insert an equal-and-opposite `adjustment` reversal. Reversal entries cannot be voided again.

### Home
- **Total balance hero card** with `Sources` shortcut, **Safe to spend (30d)** (automatically subtracting upcoming unpaid EMIs), and **Spent this month**.
- **Shortfall warnings** when projected upcoming EMIs exceed a source's balance.
- **Monthly budget card** (shown between the hero card and Cash Flow when configured in Settings).
- **Cash Flow timeline chart** with combined Expense/Income bars, tap-for-details breakdown, configurable timeline range, and upcoming summary footer.
- **Cash tracking card**, unified **Upcoming** section (near-term EMIs + personal reminders), **Recent activity**, and **Insights** spending-by-category donut chart.

### Sources (`bank` · `cash` · `wallet` · `card`)
- **Total balance strip** with overlapping source-type icon stack.
- **Income** (`Sources → Income`), **Transfer**, and **Sort** controls (`Default`, `High → Low`, `Low → High`, `A → Z`, `Type`).
- Support for **bank accounts**, **cards** (schema v11), **everyday cash** (with denomination counting & reconciliation), and **wallets**, plus archive/unarchive and visibility toggles.
- **Draggable source detail drawer** with `⋮` menu, monthly activity, reconciliation history, and bottom **Sources breakdown** donut chart.

### Activity
- Title row hosts **Source** and green **Date-range filter** pills (`All time`, `Today`, `Last 7d`, `This month`, `Last month`, `Custom range`) wired directly to SQLite.
- **Search bar** paired with **Type** filter (`All`, `Expense`, `Income`, `Transfer`, `Adjustment`) and horizontal **Category chips**.
- **SQLite pagination** (`25` rows per page with `Load older entries` fallback), inline editing (note/category/payment method), and multi-select batch void.

### Due (EMIs & Personal Reminders)
- Unified **`Due`** tab (renamed from `EMIs` in `v1.3.0`) with **`All | EMIs | Collect | Pay`** filters and sort options.
- **Recurring EMIs:** Monthly/weekly/quarterly schedules, leap-year clamping, 90-day horizon, edit/pause/resume/complete actions, and atomic **Mark paid** linking payments to expense rows.
- **Personal reminders (schema v12):** One-time **Collect** / **Pay** reminders with settle flow and local notification scheduling.
- **Notification centre:** Always-mounted header bell with unread count badge; dismissed notification IDs persist in `app_settings` without affecting ledger data.

### Settings (6-item hub)
- **Privacy & Security:** Global **Privacy Mode** (`••••••` masking via header eye toggle or Settings), hardware-backed 4-/6-digit **PIN app lock** (`expo-secure-store` + salted SHA-256), optional **biometric unlock**, configurable **auto-lock timeout**, background privacy shield, and manual **Lock now**.
- **Notifications:** Local EMI/reminder notification toggles and shortfall alert preferences with automatic amount redaction when Privacy Mode or App Lock is active.
- **Data:** Versioned **`arthika-backup` v12** JSON export/restore (backwards-compatible with v11 backups; excludes PIN/biometric secrets), explicit overwrite confirmation, and **CSV export**.
- **Appearance:** Light, Dark, and System theme selection.
- **Budget & Expenses:** Overall monthly budget, default currency priority (never relabels existing balances), customizable expense/income categories, and payment methods.
- **About:** Local data & limitations disclosure and **Check for updates** (GitHub Releases APK checker with Markdown release notes rendering).

---

## Scope & Known Limitations

- **Local-only storage:** All data lives in device SQLite (`arthika.db`). No cloud account or multi-device sync—uninstalling or wiping app storage erases unbacked-up data.
- **Manual tracking:** Balances reflect entries recorded manually—never live bank feeds, SMS scraping, or crypto/investment tracking.
- **Backup security scope:** Exported JSON backups and CSV files are unencrypted and exclude PIN/biometric secrets (which stay bound to device secure storage). Store exported files safely.
- **Web vs. mobile:** Browser preview uses a separate local database and lacks native `SecureStore`, biometric hardware unlock, and local notification scheduling.

---

## Technology

- **React Native 0.88** · **React 19** · **Expo SDK 58** · **Expo Router**
- **TypeScript** · **ESLint**
- **SQLite (`expo-sqlite`)** with serialized queued client and transactional migrations (`v1`–`v12`)
- **Security & native modules:** `expo-secure-store`, `expo-crypto`, `expo-local-authentication`, `expo-notifications`, `expo-file-system`, `expo-sharing`
- **Testing:** Node.js built-in test runner (`node --test`) with isolated real-SQLite database and pure domain test suites

## Project Structure

```text
src/
  app/                 Expo Router routes ((tabs)/, settings.tsx, _layout.tsx)
  components/          Shared UI primitives, bottom drawers, charts, and feature modals
  constants/           Theme tokens (light/dark)
  contexts/            App preferences, app lock, and privacy state providers
  database/            SQLite connection, migrations (v1–v12), and repositories
  domain/              Pure, testable financial & reminder rules
  hooks/               Shared React hooks
  lib/                 Exact minor-unit money and date formatting helpers
  services/            Notifications, backup/CSV export-import, biometrics, self-update
tests/                 Real-SQLite database tests and pure domain tests
website/               Standalone static ARTHIKA landing page (no Expo imports)
docs/                  Product, architecture, database, roadmap, and screenshots
assets/                App icon, splash, and logo assets
```

---

## Getting Started

```bash
npm install
npm start
```

Platform shortcuts:

```bash
npm run android
npm run ios
npm run web
```

### Website Landing Page (standalone)

```bash
npm --prefix website run dev      # http://127.0.0.1:4173
npm --prefix website run check
npm --prefix website run build
npm --prefix website run preview
```

### Run Checks & Tests

```bash
npm run typecheck    # tsc --noEmit
npm run lint         # expo lint
npm test             # real-SQLite database tests + pure domain tests
```

### Web Development Notes

SQLite on web requires cross-origin isolation (COOP/COEP headers are configured for local dev). Native devices and browsers keep separate local databases.

### Release Builds (EAS)

Profiles live in [eas.json](eas.json) with app identifier `com.arthika.expense` in [app.json](app.json):

```bash
npx expo export --platform android
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production
```

---

## Documentation

- [Product requirements](docs/PRD.md)
- [Functional requirements](docs/FEATURES.md)
- [Domain model](docs/DOMAIN-MODEL.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database design](docs/DATABASE.md)
- [Implementation progress](docs/PROGRESS.md)
- [Implementation roadmap](docs/ROADMAP.md)
- [UI/UX direction](docs/UI-UX.md)
- [Agent workflow](docs/AGENT_WORKFLOW.md)

## Brand Assets

- [Horizontal logo](assets/images/arthika-logo-horizontal-color.png)
- [Reversed horizontal logo](assets/images/arthika-logo-horizontal-reversed.png)
- [App symbol](assets/images/arthika-symbol-color.png)
- [App icon](assets/images/arthika-app-icon.png)
- [Additional PNG and SVG logo variants](assets/ARTHIKA-logos/)

## License

See [LICENSE](LICENSE).
