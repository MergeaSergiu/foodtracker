# Tests

What Food Tracker's automated tests check, how they work, and how to keep them current.

## What they are for

Each test runs a piece of the app's code with made-up data and compares the result with what it should be. If a change breaks something that worked before, a test fails before the app is built.

Three checks run together:

| Check | Command | What it finds |
| --- | --- | --- |
| Tests | `npm test` | Code that gives a wrong result |
| Typecheck | `npm run typecheck` | Code that does not fit together, such as text where a number is needed |
| Lint | `npm run lint` | Common coding mistakes and unused code |

Run all three before every commit. GitHub runs them again on every push and pull request (`.github/workflows/teste.yml`). The tests are not part of the installed app.

## Running them

```bash
npm test                  # everything, in a few seconds
npm test -- diary         # one file
npm test -- -t "limita"   # only the tests with this text in their name
npx vitest                # runs again after every saved change
```

They need Node 22.13 or newer, but no phone, internet or Supabase account. They never touch real data.

## How they work

The app's own code runs unchanged, with real SQL, on the SQLite database built into Node. Only what cannot exist outside a phone is replaced, by the files in `tests/fakes`:

| File | Stands in for |
| --- | --- |
| `sqlite.ts` | The phone's database. It also counts the queries, for the speed tests |
| `supabase.ts` | The server: accounts, tables and photos. It can go offline, or refuse a row or a photo deletion |
| `notifications.ts` | The phone's scheduled notifications |
| `native.ts` | The phone's files, navigation, and the app returning to the foreground |

`tests/support.ts` has the shared helpers. With `freshPhone()`, every test starts with an empty database and server, at 12:00 on 29 December 2026. The time zone is always Europe/Bucharest. Test names are in Romanian, like the code comments.

## What is tested

### Pure functions: `lib.test.ts`

- **Barcodes:** EAN-13, EAN-8 and UPC-A are accepted, and a wrong check digit is refused. UPC-A and EAN-13 forms of a code are treated as the same.
- **Open Food Facts data:** missing or impossible values stay unknown and never become 0. Drinks are recognized from their quantity. The import keeps products sold in Romania even without values, and others only if they are complete and scanned often enough. Special characters are written safely.
- **Dates:** days stay correct over the clock change and the new year, impossible dates are refused, and weeks start on Monday.
- **Nutrition:** day colors, totals that match the numbers shown, missing and skipped meals, calories compared with macros, the suggested limit and the macro targets.
- **Romanian format:** numbers, plurals ("20 de zile"), and reading typed numbers and times.
- **Plate:** it is exactly full at the limit and never overflows. Its rim has a mark for every 100 kcal.

### Diary: `diary.test.ts`

- **Foods:** adding copies the product's values. Products without calories are refused, and so are amounts that are not above 0 and at most 5000. Editing, moving several at once, deleting, undoing and copying a meal all work.
- **Sync marks:** every change is marked for sending and looks newer than the last one, even if the phone's clock was moved back.
- **Limit:** it is 2000 until one is chosen, a new one does not change past days, and the last one saved in a day wins.
- **Days:** skipped meals are remembered and can be undone, a completed day can be reopened, and a day's screen gets everything it needs.
- **Calendar and progress:** calories, color and missing meals for each day, using the limit valid on that day. The top foods of the last 30 days, by times eaten or calories.
- **Weight:** one value per day, and deleting it can be undone.

### Foods: `foods.test.ts`

- **Own products:** editing keeps the product's place in the list. Verifying, deleting and restoring work, but a product is not restored if another one now uses its barcode.
- **Known foods:** seen, favorite and own foods are found, and the version seen last wins. Favorites are listed newest first.
- **Search:** works without diacritics, needs all the words, and lists own products first.
- **Suggestions:** foods eaten often at a meal, with the last amount. Deleted products are not suggested. The number of queries does not grow with the number of foods.

### Scanning and quick add: `scan.test.ts`

- **Order of search:** own products, then the catalog, then Open Food Facts only if values are missing. Offline, a product seen before is used.
- **Messages:** "not found" and "no internet" are told apart.
- **Quick add:** uses the last amount, then the package portion, then 100, and skips impossible ones. Adding and copying a meal can be undone.
- **Missing calories:** a product without calories opens the form instead of being added.

### Sync and account: `sync.test.ts`

- **Sending:** changes reach the server in the right format and are sent only once. Offline changes wait for the next try, and one refused row does not block the rest.
- **Label photos:** nothing is left in the camera's cache. A photo is deleted from the phone after upload, never before. Unused ones go after a day, and the photo of a deleted product stays while the deletion can be undone. Signing out deletes all of them.
- **Photo of a deleted product:** it is also deleted from the server, by itself while the app is open, once the deletion can no longer be undone. It stays if the deletion is undone, if the product was changed later on another device, or if the sync did not finish. Without internet, or if the server refuses, it is tried again later. Photos of products deleted by older versions are cleaned up too.
- **Receiving:** a new phone gets all the account's data with few queries. The last change wins, wherever it was made, and unsent changes are not overwritten or lost.
- **Signing out:** the phone is cleared only after everything was sent, unless the user chooses "Ieși oricum" (Sign out anyway).

### Reminders: `reminders.test.ts`

- **The plan:** nothing is scheduled while reminders are off. A meal already added or skipped gets no reminder, and neither does a time that has passed. An incomplete day is announced the next morning, and this reminder is planned for at most three mornings ahead. Times stay the same over the clock change.
- **On the phone:** reminders are scheduled again only when the plan changes, and canceled when turned off or after signing out.

### Widget: `widget.test.ts`

- **Numbers:** calories eaten and left, the limit and the macros. Over the limit, the bar stops at its end.
- **Android:** both sizes show today, read from the database once. Signed out, the widget asks for sign-in.

### Import connection: `db-connection.test.ts`

- **Certificate:** the weekly import stops without the database certificate, and always checks the server, even if the address asks it not to.
- **Exception:** only the local test database works without it.
- **Errors:** a wrong address does not show the password.

## What is not tested

Check these by hand when they change:

| Part | How to check |
| --- | --- |
| How the screens look and respond | In the app |
| Camera, scanner and photo picker | On a phone |
| How the widget looks, and notifications arriving | On Android, in a release build |
| Widget on iPhone | On an iPhone; not tried yet |
| Supabase: access rules, search function, storage | With the local Supabase, `npm run db:start` |
| Weekly import and backup | In GitHub Actions, with **Run workflow** |

## Keeping the tests current

The tests change together with the app, in the same commit:

- **Feature added:** add tests for it, including what happens with missing values, an empty day or no internet, where they apply.
- **Feature changed:** update its tests to the new behavior, and add the cases that are new.
- **Feature removed:** delete its tests, and any fakes or helpers that only they used.
- **Bug fixed:** first write a test that fails because of the bug, then fix it.

Never weaken, skip or delete a test just to make it pass. If a test fails and the change was not meant to affect it, the change is probably wrong.

Put a new test in the file that covers its area, or in a new `tests/<area>.test.ts`. Then update this page and the table in `AGENTS.md`. The `code-reviewer` agent checks all of this at every review.
