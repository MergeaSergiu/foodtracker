# Food Tracker, guide for Claude

A calorie diary for Android, for personal use. It works offline and syncs with Supabase. Installation and setup are in `README.md`.

This file is in English. The app's interface, the code comments and the README stay in Romanian.

The project's short rules, which apply to every change (in Romanian):

@AGENTS.md

## How to work

1. Before any change, and after every merge on GitHub, bring local `main` up to date with GitHub: `git fetch origin`, then `git fetch origin main:main` (on `main` itself, `git merge --ff-only origin/main`). If it cannot be fast-forwarded, stop and ask.
2. Start a new branch from the updated `main`; do not work directly on `main`. If the previous update is not merged yet, say so before building on top of it.
3. Commit locally. The owner pushes to GitHub and builds the APK, unless they ask otherwise.
4. Do not change `extra.eas.projectId`, `owner` or `android.package` in `app.json`. Installing a new version over the old one depends on them.
5. Never commit `.env`, secret keys, the database URL, backups (`jurnal.sql*`) or the database certificate (`*.crt`). Only the publishable key goes into the app.

Commands:

```bash
npm run typecheck     # tsc --noEmit
npm run lint
npm test              # vitest, Europe/Bucharest time zone
npm run android       # emulator or phone over USB
npm run web           # quick checks only; there are no notifications on web
npm run db:start      # local Supabase, needs Docker
npm run import:off    # Open Food Facts import, needs SUPABASE_DB_URL and SUPABASE_DB_CA
npm run build:apk     # EAS, preview profile
```

Tests need Node 22.13 or newer, and run in a few seconds without a phone or the internet. `npm test -- diary` runs one file.

### Tests

The code in `src` runs against real SQL, on Node's SQLite. Only the phone's modules and Supabase are replaced, by the fakes in `tests/fakes`; `tests/support.ts` has the shared helpers. The "Teste" section of `AGENTS.md` lists what each file covers, and `docs/tests.md` describes every area in detail.

- Tests change together with the app, in the same change: add tests for an added feature, update them for a changed one, and delete them for a removed one. A bug fix starts with a test that shows the bug.
- Change an existing test only when the behavior changes on purpose, never just to make it pass.
- When a test file is added, or starts covering something new, update the table in `AGENTS.md` and `docs/tests.md`.
- Not covered: screens, the camera, the Postgres rules and the iPhone widget. Try those in the app, on Android in a release build.

## Agents

Two agents are in `.claude/agents`. Ask for them by name, for example "use the code-reviewer agent".

- **code-reviewer** looks for slow, duplicated, unused or needlessly complex code, runs all the tests, and adds or updates tests for what changed. It commits its fixes on a separate `revizuire-<date>` branch, to be checked before merging.
- **security-auditor** checks the app's security and changes no code. Every run adds a dated entry at the end of `docs/security-audit-log.md`; older entries are never edited.

The audit log and any other audit report stay only on the owner's computer, because the repository is public. `.gitignore` leaves out `docs/security-audit*`. Never commit them, and do not describe unfixed security problems in committed files, commit messages or pull requests.

The auditor uses Cloudflare's `security-audit` skill, copied unchanged into `.claude/skills/security-audit` with its MIT license, from [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill), commit `ff8913c`. To update it, replace the whole folder.

## Architecture

Expo SDK 58, React Native, strict TypeScript, Expo Router (typed routes), React Compiler. `@/` means `src/`.

```
screen (src/app)
  │ reads with useLive            │ writes through functions in src/db
  ▼                               ▼
SQLite on the phone  ◄──────  row with dirty = 1, then changed()
  ▲                               │
  │ pull (synced_at)              │ push (upsert), 1.5 s after a write
  └────────── Supabase ◄──────────┘
```

- **Reading.** `useLive(key, load)` in `src/db/db.ts` reads again whenever the data changes. `key` must contain everything that affects the query. `undefined` means it is still loading.
- **Writing.** Every user write sets `dirty = 1`, increases `updated_at` and calls `changed()`, which refreshes the screens and starts a sync. `refresh()` only refreshes the screens, for data that came from the server. Related writes go together in `transaction()`. The SQL for synced rows is only in `edit()` and `upsert()`, which set `dirty` and `updated_at`; use them instead of writing it again.
- **Sync** (`src/db/sync.ts`). Photos first, then push and pull for each table, then the photos of deleted products. It runs at startup, when the app returns to the foreground, after writes, and every 30 s while the last attempt has failed. `updated_at` is the phone's clock and decides which change wins; `synced_at` is the server's clock and is only used as a cursor.
- **Session** (`src/db/session.tsx`). The active account is remembered on the phone, so the diary opens offline too. Signing out sends whatever is pending first, then deletes the local data, including the label photos.
- **Label photos** (`src/db/photos.ts`). `keepPhoto` copies a photo out of the camera's cache, `uploadPhotos` sends it during sync and then deletes the phone's copy, and unused ones are deleted after a day. An unsent photo must never be deleted. Deleting a product also deletes its photo from Supabase: `holdPhoto` keeps it for about a minute, while the deletion can be undone, and `removeDeletedPhotos` removes it only after a sync that sent and received everything, so a product restored on another device keeps its photo. Nothing else should handle these files.
- **Database connections from outside the app** (`scripts/db-connection.ts` for the import, `saptamanal.yml` for the backup) always check the server's certificate and stop without it. The backup is encrypted before it is uploaded, and runs only while the repository is private. The GitHub secrets they need are `SUPABASE_DB_URL`, `SUPABASE_DB_CA` and `BACKUP_PASSPHRASE`; the steps are in `README.md`.
- **Search and scanning** (`src/db/catalog.ts`, `src/db/foods.ts`). For a barcode: the user's own products, then the Supabase catalog, then the Open Food Facts API; offline, products already seen. Search by name uses the SQL function `search_foods`, with the user's own products listed first.
- **Widget** (`src/widget`). Reads the same SQLite data and is redrawn whenever the data changes. See the Widget section.
- **Notifications** (`src/lib/reminders.ts` makes the plan, `src/hooks/use-reminders.ts` schedules it). They are local and are rescheduled whenever the data changes.
- **Background work.** The widget and the notifications both follow the data through `followData` (`src/hooks/follow-data.ts`), which waits for changes to settle and runs one update at a time.

## Structure

| Location | Contents |
| --- | --- |
| `index.js` | The app's entry point: registers the Android widget, then starts Expo Router |
| `src/app` | The screens. `_layout.tsx` loads the fonts and guards the routes by session |
| `src/app/(tabs)` | The four tabs and their tab bar |
| `src/db` | `db.ts` (SQLite, migrations, `edit`, `upsert`, `useLive`), `diary.ts` (diary, `loadDay`, limits, day status, weight, statistics), `foods.ts` (own products, favorites, suggestions), `catalog.ts` (server and OFF), `sync.ts`, `photos.ts` (label photos), `session.tsx` |
| `src/hooks` | `follow-data.ts` (background work that follows the data), `use-add-food.ts` (quick add, copying a meal), `use-reminders.ts`, `use-today.ts`, `use-widget.ts` (redraws the widget, opens its scan link) |
| `src/lib` | Pure functions: `nutrition.ts`, `dates.ts`, `format.ts`, `off.ts`, `plate.ts`, `reminders.ts`, `widget.ts`, and `emitter.ts` (a list of listeners). The exception is `supabase.ts`, the client |
| `src/ui` | `kit.tsx` (shared components), `plate.tsx`, `icon.tsx`, `icon-paths.ts` (the drawings, shared with the widget), `meal-chips.tsx` (choosing the meal), `theme.ts` (colors and fonts), `toast.tsx`, `limit-form.tsx`, `label-photo.tsx`, `fonts/` |
| `src/widget` | The home screen widget: its data, the Android and iOS layouts, and one `update` file per platform |
| `supabase/migrations` | The schema, RLS policies, `search_foods` and the basic foods from USDA |
| `scripts` | The Open Food Facts import; `off-row.ts` selects and cleans the products, `db-connection.ts` sets up the verified connection |
| `tests` | Vitest tests, `support.ts` and the fakes in `fakes/` |
| `docs` | `tests.md`, what the tests check and how to keep them current. `security-audit-log.md`, the findings of every security audit, is local only and not in Git |
| `.claude` | The agents and the security skill |
| `.github/workflows` | `teste.yml` on push and PR; `saptamanal.yml` for the weekly import and backup |

## Screens and features

| Route | File | What it does |
| --- | --- | --- |
| `/` | `(tabs)/index.tsx` | Day summary: the week, calories, macros and meals, with an "Adaugă" (Add) button for each meal |
| `/jurnal` | `jurnal.tsx` | Full diary: the plate and the foods. Tapping a meal shows its totals; long-pressing a food starts moving or deleting several at once. A day is also marked complete here |
| `/calendar` | `(tabs)/calendar.tsx` | The month, colored by calories; tapping a date opens that day |
| `/progres` | `(tabs)/progres.tsx` | Top foods of the last 30 days, by times eaten or by calories, and the link to weight |
| `/limita` | `(tabs)/limita.tsx` | The calorie limit and the settings |
| `/adauga` | `adauga.tsx` | Search and suggestions: frequent foods, yesterday's meal, favorites, recent foods |
| `/scaneaza` | `scaneaza.tsx` | Barcode, by camera or typed |
| `/portie` | `portie.tsx` | The amount of a new food (`key`) or of one already in the diary (`id`) |
| `/produs` | `produs.tsx` | Own product: new, corrected from the catalog (`din`) or edited (`id`), with a photo of the label |
| `/baza` | `baza.tsx` | Own products: search, verify, delete |
| `/greutate` | `greutate.tsx` | Weight measurements and chart |
| `/notificari`, `/exemple` | `notificari.tsx`, `exemple.tsx` | Reminders, and what they look like |
| `/calcul` | `calcul.tsx` | A suggested limit based on the user's profile |
| `/inceput` | `inceput.tsx` | Choosing the limit, when the account has none yet |
| `/login`, `/parola-noua` | `login.tsx`, `parola-noua.tsx` | Sign-in and password reset |
| `/surse` | `surse.tsx` | Sources and licenses |

The common parameters are `zi` (the day, `YYYY-MM-DD`, left out for today) and `masa` (the meal: `mic_dejun` breakfast, `pranz` lunch, `cina` dinner, `gustare` snack). Validate them with `isDay` and `isMeal`. A new route must also be added to `src/app/_layout.tsx`.

## Data rules

- Nutrition values are per 100 g or 100 ml. `portion()` calculates the portion, and `totals()` rounds calories per food, so the total equals the sum of the numbers shown.
- An amount must be above 0 and at most `MAX_QTY` (5000). Check it with `isQty`; `addEntry` and `updateEntry` refuse anything else, and quick add and copying a meal skip it.
- `food_key` shows the source: `own:<uuid>`, `off:<barcode>` or `usda:<id>`.
- A day is a text with the local date, not a UTC moment. Use the functions in `src/lib/dates.ts`.
- A limit applies from its `valid_from` onward; past days keep the limit they had. `limitFor()` picks it.
- Day colors: green up to and including the limit, orange up to 10% over, red above that. The plate's rim follows a different rule: green within the limit, red as soon as it is exceeded.
- Macro targets are 25% protein, 45% carbs and 30% fat.
- The snack is optional. A past day is incomplete if it lacks a main meal that is not marked as skipped, unless the day itself was marked complete.
- A barcode appears only once among the user's own products. Barcodes go through `normalizeBarcode`.
- Notification settings and the profile from `/calcul` live in the local `meta` table and are not synced.

### Adding a synced table or column

1. Add a new migration at the end of `MIGRATIONS` in `src/db/db.ts`; never change the old ones.
2. Add the table and its columns to `TABLES` in `src/db/sync.ts`. Signing out also uses this list to delete the local data.
3. Add a new SQL migration in `supabase/migrations`. A new table needs RLS, an explicit `grant`, the `sync_stamp` trigger and an index on `(user_id, synced_at)`. Apply it on the server before installing the new app version.
4. For a new table, update the backup in `saptamanal.yml`: both the table list and the expected number of tables. Also add it to `markSent` in `tests/support.ts`.

## Interface

- Use the components in `src/ui/kit.tsx` (`Screen`, `Header`, `T`, `Button`, `Field`, `Chip`, `Segmented`, `Row`, `Note`) and the colors in `C`. The app only has a light theme.
- All text goes through `T`: size 14 by default, 12 for details. The font is Rubik, with one file per weight (400, 500, 600).
- In `T`, `fontVariant` for text without digits is `[]`, not `undefined`. With `undefined`, Android crashes the app when a text with digits changes to one without.
- Format numbers with `int`, `dec` and `count` from `src/lib/format.ts`, which use the Romanian format.
- Deleting, moving and quick-adding show a message with "Anulează" (Undo), through `showUndo`.
- Icon-only buttons have a `label` for screen readers, and pressable elements have an `accessibilityRole`.
- Small controls get a `hitSlop`, so they are easy to tap.

## Widget

- It shows today's calories, what is left of the limit, and the macros. Android has two sizes, both resizable: `SumarLat` (wide, 4×2) and `SumarMic` (small, 2×2). The names in `app.json` must match `WIDGETS` in `src/widget/update.android.tsx`.
- Tapping it opens the app; the scan button on the wide one opens `foodtracker://scaneaza`.
- `src/lib/widget.ts` formats everything shown (`dayWidget`, tested in `tests/widget.test.ts`), and `src/widget/data.ts` reads the day from SQLite. Signed out, it shows "Intră în cont" (Sign in).
- Android uses `react-native-android-widget`. It can draw the widget with the app closed, so `registerWidget()` is called in `index.js`, not in a screen. It also redraws about every 30 minutes, which moves it to the new day after midnight.
- `summary-android.tsx` uses only that library's components (`FlexWidget`, `TextWidget`, `SvgWidget`), not React Native's, and needs `'use no memo'`, because the library calls the components without React.
- iOS uses `expo-widgets` (`summary-ios.tsx`). It has not been run on an iPhone yet. The package is excluded from Android in `package.json`, under `expo.autolinking`.
- `update.tsx` is the empty web version. It must stay `.tsx`: as `.ts`, Metro would pick it over `update.android.tsx`.
- Changes to the widget settings in `app.json` need a new build.

Update this file when the routes, the tables or the data flow change.
