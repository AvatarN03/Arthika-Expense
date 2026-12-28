<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/images/arthika-logo-horizontal-reversed.png">
    <img src="assets/images/arthika-logo-horizontal-color.png" alt="ARTHIKA" width="380">
  </picture>
</p>

<p align="center">
  <strong>A calm, offline-first personal expense tracker</strong><br>
  Built with React Native, Expo, and local SQLite.<br>
  No login. No cloud. No SMS scraping. No ads.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/release-v1.4.0-077352" alt="Release v1.4.0">
  <img src="https://img.shields.io/badge/Expo-SDK%2058-11181C" alt="Expo SDK 58">
  <img src="https://img.shields.io/badge/SQLite-schema%20v12-0F3D2E" alt="SQLite schema v12">
  <img src="https://img.shields.io/badge/platform-Android%20%7C%20iOS%20%7C%20Web-2563EB" alt="Platforms">
  <img src="https://img.shields.io/badge/license-MIT-5A6660" alt="MIT License">
</p>

<br>

## Download (Android APK)

- **Latest release:** [Download ARTHIKA APK](https://github.com/AvatarN03/Arthika-Expense/releases/latest)
- **Version:** `v1.4.0` · `com.arthika.expense` · `versionCode: 6`

**Install**

1. Download the `.apk` asset from the latest GitHub Release on your Android phone.
2. Tap the file to install — allow **Install unknown apps** if prompted.
3. Open **ARTHIKA**. Your ledger runs locally from the first launch.

**Updating safely**

Check **Settings → About → Check for updates** anytime. Every release uses the same package ID and signing key, so in-place upgrades preserve your database and settings.

<br>

## Highlights

- **Auditable ledger** — Exact integer minor-unit math with void-and-reverse corrections.

- **Clear overview** — Total balance, **Safe to spend (30d)**, monthly budget progress, shortfall warnings, Cash Flow chart, and category breakdown.

- **Multi-source tracking** — Bank accounts, cards, wallets, and everyday cash with denomination counting and reconciliation.

- **Searchable activity** — SQLite pagination with source, date-range, type, and category filters, inline edits, and multi-select batch void.

- **Due (EMIs & Reminders)** — Recurring EMIs alongside one-time **Collect / Pay** reminders, atomic payment linking, and local notifications.

- **Android Quick Add widget** — Home-screen shortcut that opens directly into the **Add expense** drawer while respecting App Lock.

- **Privacy & security** — Privacy Mode (`••••••`), 4-/6-digit PIN lock (`expo-secure-store`), optional biometrics, auto-lock, and background shield.

- **Portable backups** — Versioned `arthika-backup` v12 JSON export/restore (backwards-compatible with v11; excludes PIN/biometric secrets) and CSV export.

<br>

## Screenshots

### Launch & Security

<table width="100%">
  <tr>
    <td align="center" width="50%">
      <strong>Loading</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/01-loading.png"><img src="docs/screenshots/light/01-loading.png" alt="Loading screen" width="240"></picture>
    </td>
    <td align="center" width="50%">
      <strong>PIN Lock</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/02-pin.png"><img src="docs/screenshots/light/02-pin.png" alt="PIN and biometric lock screen" width="240"></picture>
    </td>
  </tr>
</table>

<br>

### Home & Expense Entry

<table width="100%">
  <tr>
    <td align="center" width="50%">
      <strong>Home</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/03-home.png"><img src="docs/screenshots/light/03-home.png" alt="Home overview screen" width="240"></picture>
    </td>
    <td align="center" width="50%">
      <strong>Add Expense</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/04-add-expense.png"><img src="docs/screenshots/light/04-add-expense.png" alt="Add Expense bottom sheet" width="240"></picture>
    </td>
  </tr>
</table>

<br>

### Sources, Income & Transfers

<table width="100%">
  <tr>
    <td align="center" width="25%">
      <strong>Sources</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/05-sources.png"><img src="docs/screenshots/light/05-sources.png" alt="Sources overview" width="200"></picture>
    </td>
    <td align="center" width="25%">
      <strong>Add Source</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/06-add-source.png"><img src="docs/screenshots/light/06-add-source.png" alt="Add Source drawer" width="200"></picture>
    </td>
    <td align="center" width="25%">
      <strong>Income</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/07-income.png"><img src="docs/screenshots/light/07-income.png" alt="Add Income drawer" width="200"></picture>
    </td>
    <td align="center" width="25%">
      <strong>Transfer</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/08-transfer.png"><img src="docs/screenshots/light/08-transfer.png" alt="Transfer drawer" width="200"></picture>
    </td>
  </tr>
</table>

<br>

### Activity

<table width="100%">
  <tr>
    <td align="center" width="50%">
      <strong>Activity</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/09-activity.png"><img src="docs/screenshots/light/09-activity.png" alt="Activity history and filters" width="240"></picture>
    </td>
    <td align="center" width="50%">
      <strong>Expense Detail</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/10-activity-detail.png"><img src="docs/screenshots/light/10-activity-detail.png" alt="Expense detail drawer" width="240"></picture>
    </td>
  </tr>
</table>

<br>

### Due & Notifications

<table width="100%">
  <tr>
    <td align="center" width="50%">
      <strong>Due (EMIs & Reminders)</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/11-due.png"><img src="docs/screenshots/light/11-due.png" alt="Due tab with EMIs and reminders" width="240"></picture>
    </td>
    <td align="center" width="50%">
      <strong>Notifications</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/12-notifications.png"><img src="docs/screenshots/light/12-notifications.png" alt="Notification centre" width="240"></picture>
    </td>
  </tr>
</table>

<br>

### Settings & Privacy

<table width="100%">
  <tr>
    <td align="center" width="50%">
      <strong>Settings</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/13-settings.png"><img src="docs/screenshots/light/13-settings.png" alt="Settings hub" width="240"></picture>
    </td>
    <td align="center" width="50%">
      <strong>Privacy & Security</strong><br><br>
      <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/14-privacy.png"><img src="docs/screenshots/light/14-privacy.png" alt="Privacy and Security settings" width="240"></picture>
    </td>
  </tr>
</table>

<br>

## Scope & Limitations

- **Local-only storage** — All data stays in on-device SQLite (`arthika.db`). Uninstalling or clearing app data erases unbacked-up records.

- **Manual tracking** — No bank feeds, SMS scraping, crypto, investments, or shared wallets.

- **Unencrypted backups** — Exported JSON and CSV files are plain text. PIN and biometric secrets stay inside device secure storage.

- **Web preview** — Uses a separate browser database without native `SecureStore`, biometrics, local notifications, or Android widgets.

<br>

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework** | React Native 0.88, React 19, Expo SDK 58, Expo Router, TypeScript |
| **Storage** | SQLite via `expo-sqlite` (migrations v1–v12) |
| **Security** | `expo-secure-store`, `expo-crypto`, `expo-local-authentication` |
| **Notifications** | `expo-notifications` (local only) |
| **Files & Export** | `expo-file-system`, `expo-sharing` |
| **Widgets** | `react-native-android-widget` |
| **Testing** | Node.js test runner (`node --test`) — SQLite & domain suites |

<br>

## License

Released under the [MIT License](LICENSE).

<br>

<p align="center">
  If you find ARTHIKA helpful, please consider giving this repository a ⭐ on GitHub!
</p>
