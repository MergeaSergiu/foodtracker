# Food Tracker

Jurnal de calorii pentru Android: patru mese pe zi, o limită de calorii, scanare de coduri de bare și o bază proprie de produse. Merge și fără internet, apoi se sincronizează cu contul tău Supabase.

| Parte | Tehnologie |
| --- | --- |
| Aplicația | Expo SDK 58, React Native, TypeScript, SQLite pe telefon |
| Cont, bază de date, fotografii | Supabase |
| APK | EAS Build |
| Import săptămânal și copie de siguranță | GitHub Actions |

## Pornire

Ai nevoie de Node.js 22, de un cont Supabase și de unul Expo. Planurile gratuite ajung.

### 1. GitHub

Fă un repository **privat** și urcă folderul. Fișierul `.env` nu se urcă; este deja în `.gitignore`.

```bash
npm install
git init -b main
git add .
git commit -m "Prima versiune"
git remote add origin https://github.com/UTILIZATOR/REPOSITORY.git
git push -u origin main
```

### 2. Supabase

1. Creează un proiect pe [supabase.com](https://supabase.com/dashboard), într-o regiune din Europa, și păstrează parola bazei de date.
2. Creează tabelele:

   ```bash
   npx supabase login
   npx supabase link
   npx supabase db push
   ```

3. În **Authentication**, oprește „Allow new users to sign up” și adaugă `foodtracker://**` la adresele permise pentru redirecționare (URL Configuration, Redirect URLs). Fără adresa asta, resetarea parolei nu se întoarce în aplicație.
4. În **Authentication, Users**, adaugă contul tău cu email și parolă și bifează confirmarea automată.
5. Copiază `.env.example` ca `.env` și pune adresa proiectului și cheia **publishable**, din setările proiectului. Cheia secretă nu se pune niciodată în aplicație.

### 3. Catalogul de produse

Din butonul **Connect** al proiectului Supabase, copiază adresa **Session pooler** (portul 5432). Cea directă folosește IPv6, pe care GitHub Actions nu îl are. Dacă parola are caractere speciale, codifică-le pentru URL.

În GitHub, la **Settings, Secrets and variables, Actions**, adaugă:

- `SUPABASE_DB_URL`: adresa de mai sus, cu parola completată
- `SUPABASE_DB_CA`: tot conținutul certificatului SSL al bazei, descărcat din setările bazei de date Supabase (**Database Settings, SSL Configuration**). Cu el se verifică identitatea serverului; fără el, importul și copia de siguranță se opresc.
- `BACKUP_PASSPHRASE`: o parolă de cel puțin 20 de caractere, cu care se criptează copia de siguranță. Păstreaz-o și într-un manager de parole: GitHub nu ți-o mai arată, iar fără ea copiile nu se pot deschide.

În PowerShell, certificatul se copiază cu `Get-Content prod-ca-2021.crt -Raw | Set-Clipboard`, iar o parolă aleatorie cu:

```powershell
$b = [byte[]]::new(32); [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b) | Set-Clipboard
```

Apoi, la **Actions, Import și copie de siguranță**, apasă **Run workflow**. Importul citește tot exportul Open Food Facts și durează câteva minute. Rulează apoi singur, luni dimineața.

Până atunci, căutarea găsește doar cele 296 de alimente simple.

### 4. APK

```bash
npx eas-cli login
npx eas-cli init
npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_URL --value https://PROIECT.supabase.co --visibility plaintext
npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value sb_publishable_... --visibility plaintext
npx eas-cli build --platform android --profile preview
```

`eas init` scrie id-ul proiectului în `app.json`; salvează modificarea în Git. La final primești un link de unde se descarcă APK-ul.

Instalare: deschide linkul pe telefon și permite instalarea din browser. Dacă Android refuză aplicațiile de la dezvoltatori neverificați, instalează prin cablu, cu `adb install aplicatie.apk`, sau activează setarea pentru astfel de aplicații, care cere o așteptare de 24 de ore.

Păstrează același proiect EAS. El ține cheia de semnare, iar fără ea o versiune nouă nu se poate instala peste cea veche.

### 5. Widgetul

Pe Android: ține apăsat pe un loc liber de pe ecranul principal, alege Widgeturi, apoi Food Tracker. „Sumarul zilei” e lat, „Calorii azi” e mic; amândouă se redimensionează. Widgetul se actualizează la fiecare schimbare din jurnal, iar la ziua nouă trece în cel mult aproximativ 30 de minute după miezul nopții.

Pe iOS, widgetul e scris (`src/widget/summary-ios.tsx`), inclusiv pentru ecranul de blocare, dar nu a fost încă rulat pe un iPhone. Un build de iOS cere un cont Apple Developer plătit.

## Dezvoltare

Cu Docker pornit, tot serverul rulează local:

```bash
npm run db:start      # afișează adresa și cheia publishable pentru .env
npm run android       # telefon conectat prin cablu sau emulator, cu Android Studio
npm run typecheck
npm run lint
npm test
```

Pe un telefon conectat prin cablu, `adb reverse tcp:54321 tcp:54321` face serverul local vizibil la `http://127.0.0.1:54321`. Aplicația folosește module native, deci nu te baza pe Expo Go. `npm run web` e util doar pentru verificări rapide.

Import local, opțional:

```bash
SUPABASE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run import:off
```

## Bine de știut

- **Pauza Supabase.** Pe planul gratuit, un proiect nefolosit o săptămână se oprește. Jurnalul merge în continuare pe telefon, dar căutarea și sincronizarea nu, până îl repornești din panou.
- **Copia de siguranță** conține jurnalul, limita, greutatea, favoritele și produsele proprii, fără fotografii. E criptată cu `BACKUP_PASSPHRASE`, se păstrează 30 de zile la rezultatele rulării din GitHub Actions și se face doar dacă repository-ul e privat.
- **Restaurare**, în același proiect, cu tabelele respective goale: descarcă arhiva `jurnal`, dezarhiveaz-o și rulează comanda de mai jos. Pe Windows merge în Git Bash, care are `gpg`; `psql` se instalează cu PostgreSQL. Într-un proiect nou, rândurile trebuie întâi mutate pe id-ul noului utilizator.

  ```bash
  export PGSSLMODE=verify-full PGSSLROOTCERT=prod-ca-2021.crt
  gpg --pinentry-mode loopback -d jurnal.sql.gz.gpg | gzip -dc | psql "$SUPABASE_DB_URL"
  ```

- **Fotografiile etichetelor** se șterg de pe telefon după ce ajung pe server și la ieșirea din cont. Când ștergi un produs, fotografia lui se șterge și din Supabase, după aproximativ un minut, când ștergerea nu se mai poate anula. Fără internet, se șterge când revine.
- **Rulările programate** se opresc într-un repository public după 60 de zile fără activitate. Le repornești din Actions.
- **Notificările** se programează pe telefon. Android le poate întârzia cu câteva minute.

## Date

- [Open Food Facts](https://world.openfoodfacts.org), sub [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Se păstrează produsele vândute în România și cele din alte țări care au valori complete și cel puțin 5 scanări.
- [USDA FoodData Central](https://fdc.nal.usda.gov), SR Legacy, domeniul public. Numele și porțiile în română sunt orientative.
