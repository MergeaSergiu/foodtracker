# Food Tracker, ghid pentru Claude

Jurnal de calorii pentru Android, pentru uz personal. Merge fără internet și se sincronizează cu Supabase. Instalarea și configurarea sunt în `README.md`.

Regulile scurte ale proiectului, valabile la orice modificare:

@AGENTS.md

## Cum se lucrează

1. Înainte de orice modificare: `git fetch origin`, apoi verifică dacă `main` local este la zi cu `origin/main`. Dacă e doar în urmă, adu-l la zi cu fast-forward.
2. Lucrează pe un branch nou, pornit din `main` actualizat, nu direct pe `main`.
3. Fă commit local. Push-ul pe GitHub îl face proprietarul, la fel și build-ul APK, dacă nu cere altfel.
4. Nu schimba `extra.eas.projectId`, `owner` și `android.package` din `app.json`. De ele depinde instalarea unei versiuni noi peste cea veche.
5. Nu pune în Git `.env`, chei secrete sau adresa bazei de date. În aplicație ajunge doar cheia publishable.

Comenzi:

```bash
npm run typecheck     # tsc --noEmit
npm run lint
npm test              # vitest, fusul orar Europe/Bucharest
npm run android       # emulator sau telefon prin cablu
npm run web           # doar verificări rapide; notificările nu există pe web
npm run db:start      # Supabase local, cere Docker
npm run import:off    # importul Open Food Facts, cere SUPABASE_DB_URL
npm run build:apk     # EAS, profilul preview
```

Testele acoperă funcțiile pure din `src/lib` și `scripts/off-row.ts`. Ecranele, SQLite și sincronizarea nu au teste automate, deci modificările de acolo se încearcă pe emulator sau pe telefon.

## Arhitectura

Expo SDK 58, React Native, TypeScript strict, Expo Router (rute cu tipuri), React Compiler. `@/` înseamnă `src/`.

```
ecran (src/app)
  │ citește cu useLive            │ scrie prin funcțiile din src/db
  ▼                               ▼
SQLite pe telefon  ◄───────  rând cu dirty = 1, apoi changed()
  ▲                               │
  │ pull (synced_at)              │ push (upsert), la 1,5 s după scriere
  └────────── Supabase ◄──────────┘
```

- **Citire.** `useLive(key, load)` din `src/db/db.ts` recitește la fiecare schimbare a datelor. `key` trebuie să conțină tot ce influențează interogarea. `undefined` înseamnă că încă se citește.
- **Scriere.** Orice scriere a utilizatorului pune `dirty = 1`, crește `updated_at` și cheamă `changed()`, care reîmprospătează ecranele și pornește sincronizarea. `refresh()` doar reîmprospătează ecranele, pentru date venite de pe server. Mai multe scrieri legate între ele merg în `transaction()`.
- **Sincronizare** (`src/db/sync.ts`). Întâi fotografiile, apoi push și pull pentru fiecare tabel. Rulează la pornire, la revenirea în aplicație, după scrieri și la 30 s cât timp ultima a eșuat. `updated_at` e ceasul telefonului și decide cine câștigă; `synced_at` e ceasul serverului și e folosit doar drept cursor.
- **Sesiune** (`src/db/session.tsx`). Contul activ e ținut minte pe telefon, ca jurnalul să se deschidă și fără internet. Deconectarea trimite întâi ce a rămas, apoi șterge datele locale.
- **Căutare și scanare** (`src/db/catalog.ts`, `src/db/foods.ts`). La un cod de bare: baza proprie, apoi catalogul din Supabase, apoi API-ul Open Food Facts; fără internet, produsele deja văzute. Căutarea după nume folosește funcția SQL `search_foods`, cu rezultatele din baza proprie primele.
- **Notificări** (`src/lib/reminders.ts` face planul, `src/hooks/use-reminders.ts` îl programează). Sunt locale și se reprogramează la orice schimbare a datelor.

## Structura

| Loc | Ce conține |
| --- | --- |
| `src/app` | Ecranele. `_layout.tsx` încarcă fonturile și protejează rutele după sesiune |
| `src/app/(tabs)` | Cele patru taburi și bara lor |
| `src/db` | `db.ts` (SQLite, migrări, `useLive`), `diary.ts` (jurnal, limite, stări de zi, greutate, statistici), `foods.ts` (baza proprie, favorite, sugestii), `catalog.ts` (server și OFF), `sync.ts`, `session.tsx` |
| `src/hooks` | `use-add-food.ts` (adăugare rapidă, copierea mesei), `use-reminders.ts`, `use-today.ts` |
| `src/lib` | Funcții pure: `nutrition.ts`, `dates.ts`, `format.ts`, `off.ts`, `plate.ts`, `reminders.ts`. Excepție: `supabase.ts`, clientul |
| `src/ui` | `kit.tsx` (componentele comune), `plate.tsx`, `icon.tsx`, `theme.ts` (culori și fonturi), `toast.tsx`, `limit-form.tsx`, `label-photo.tsx`, `fonts/` |
| `supabase/migrations` | Schema, regulile RLS, `search_foods` și alimentele simple din USDA |
| `scripts` | Importul Open Food Facts; `off-row.ts` alege și curăță produsele |
| `tests` | Teste Vitest |
| `.github/workflows` | `teste.yml` la push și PR; `saptamanal.yml` pentru import și copia de siguranță |

## Ecrane și funcții

| Rută | Fișier | Ce face |
| --- | --- | --- |
| `/` | `(tabs)/index.tsx` | Rezumatul zilei: săptămâna, caloriile, macronutrienții și mesele, cu „Adaugă” la fiecare |
| `/jurnal` | `jurnal.tsx` | Jurnalul complet: farfuria și alimentele. Apăsarea pe o masă îi arată totalurile, apăsarea lungă pe un aliment pornește mutarea sau ștergerea mai multora. Tot aici se marchează o zi completă |
| `/calendar` | `(tabs)/calendar.tsx` | Luna colorată după calorii; apăsarea pe o dată deschide ziua |
| `/progres` | `(tabs)/progres.tsx` | Cele mai frecvente alimente din ultimele 30 de zile și intrarea spre greutate |
| `/limita` | `(tabs)/limita.tsx` | Limita de calorii și setările |
| `/adauga` | `adauga.tsx` | Căutare și sugestii: frecvente, masa de ieri, favorite, recente |
| `/scaneaza` | `scaneaza.tsx` | Codul de bare, cu camera sau scris |
| `/portie` | `portie.tsx` | Cantitatea unui aliment nou (`key`) sau din jurnal (`id`) |
| `/produs` | `produs.tsx` | Produs propriu: nou, corectat din catalog (`din`) sau editat (`id`), cu fotografia etichetei |
| `/baza` | `baza.tsx` | Produsele proprii: căutare, verificare, ștergere |
| `/greutate` | `greutate.tsx` | Măsurări și grafic |
| `/notificari`, `/exemple` | `notificari.tsx`, `exemple.tsx` | Remindere și cum arată ele |
| `/calcul` | `calcul.tsx` | Limita propusă din profil |
| `/inceput` | `inceput.tsx` | Alegerea limitei, dacă nu există niciuna în cont |
| `/login`, `/parola-noua` | `login.tsx`, `parola-noua.tsx` | Conectare și resetarea parolei |
| `/surse` | `surse.tsx` | Surse și licențe |

Parametrii comuni sunt `zi` (`AAAA-LL-ZZ`, lipsește pentru azi) și `masa` (`mic_dejun`, `pranz`, `cina`, `gustare`). Validează-i cu `isDay` și `isMeal`. O rută nouă se adaugă și în `src/app/_layout.tsx`.

## Reguli ale datelor

- Valorile nutriționale sunt la 100 g sau 100 ml. `portion()` calculează porția, iar `totals()` rotunjește caloriile pe fiecare aliment, ca totalul să fie egal cu suma afișată.
- `food_key` arată sursa: `own:<uuid>`, `off:<cod de bare>` sau `usda:<id>`.
- O zi este un text cu data locală, nu un moment UTC. Folosește funcțiile din `src/lib/dates.ts`.
- Limita se aplică de la `valid_from` înainte; zilele trecute păstrează limita de atunci. `limitFor()` o alege.
- Culorile zilei: verde până la limită inclusiv, portocaliu până la +10%, roșu peste. Marginea farfuriei are altă regulă: verde în limită, roșie imediat ce o depășești.
- Macronutrienții țintă sunt 25% proteine, 45% carbohidrați și 30% grăsimi.
- Gustarea nu e obligatorie. O zi trecută e incompletă dacă îi lipsește o masă principală care nu e marcată ca sărită.
- Un cod de bare apare o singură dată în baza proprie. Codurile trec prin `normalizeBarcode`.
- Setările notificărilor și profilul din `/calcul` stau în tabelul local `meta` și nu se sincronizează.

### Un tabel sau o coloană sincronizată nouă

1. O migrare nouă la finalul listei `MIGRATIONS` din `src/db/db.ts`; cele vechi nu se modifică.
2. Numele tabelului în `SYNCED_TABLES`, tot acolo.
3. Tabelul și coloanele în `TABLES` din `src/db/sync.ts`.
4. O migrare SQL nouă în `supabase/migrations`, cu RLS, `grant`, triggerul `sync_stamp` și indexul pe `(user_id, synced_at)`. Se aplică pe server înainte de instalarea versiunii noi.
5. Pentru un tabel nou, lista și numărul de tabele verificate la copia de siguranță din `saptamanal.yml`.

## Interfața

- Folosește componentele din `src/ui/kit.tsx` (`Screen`, `Header`, `T`, `Button`, `Field`, `Chip`, `Segmented`, `Row`, `Note`) și culorile din `C`. Aplicația are doar temă deschisă.
- Orice text trece prin `T`: 14 implicit, 12 pentru detalii. Fontul e Rubik, cu câte un fișier pentru fiecare grosime (400, 500, 600).
- În `T`, `fontVariant` pentru textul fără cifre este `[]`, nu `undefined`. Cu `undefined`, Android închide aplicația când un text cu cifre devine unul fără.
- Numerele se scriu cu `int`, `dec` și `count` din `src/lib/format.ts`, în format românesc.
- Ștergerile, mutările și adăugările rapide arată un mesaj cu „Anulează” (`showToast`).
- Butoanele doar cu iconiță au `label` pentru cititorul de ecran, iar elementele apăsabile au `accessibilityRole`.
- Elementele mici primesc `hitSlop`, ca să fie ușor de atins.

Actualizează acest fișier când se schimbă rutele, tabelele sau fluxul datelor.
