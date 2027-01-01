# Food Tracker

Aplicație personală Expo (React Native, TypeScript) cu Supabase. Interfața și comentariile sunt în română.

- `src/app` conține doar ecrane (Expo Router), `src/ui` componentele, `src/db` baza locală și sincronizarea, `src/lib` funcții pure, testate în `tests/`.
- Ecranele citesc numai din SQLite, prin `useLive`. Scrierile trec prin funcțiile din `src/db`, care marchează rândul `dirty`; `src/db/sync.ts` îl trimite la Supabase. Câștigă ultima modificare, după `updated_at`.
- Ștergerile sunt `deleted = 1`, altfel nu ajung pe celelalte dispozitive.
- Valorile din jurnal sunt copiate la adăugare. Schimbarea unui produs nu schimbă zilele trecute.
- O valoare nutrițională necunoscută este `null`, niciodată 0.
- Orice tabel nou are nevoie de RLS și de `grant` explicit.
- Folderele `android/` și `ios/` se generează; setările native se fac în `app.json`.
- Expo se schimbă de la o versiune la alta: verifică documentația pentru versiunea din `package.json`.
- Conexiunile la baza de date din afara aplicației verifică mereu certificatul serverului (`scripts/db-connection.ts`, `saptamanal.yml`). Copia de siguranță pleacă din GitHub Actions doar criptată.
- Fotografiile etichetelor trec prin `src/db/photos.ts`, care le și șterge: de pe telefon după trimitere, de pe server după ștergerea produsului, dar numai când nu se mai poate anula și datele sunt la zi. O cantitate se verifică cu `isQty`.
- Fiecare regulă stă într-un singur loc: SQL-ul pentru rânduri sincronizate în `edit` și `upsert` (`src/db/db.ts`), datele unei zile în `loadDay`, „Anulează” în `showUndo`, lucrările din fundal în `followData`. Refolosește-le înainte să scrii altele.
- Înainte de predare: `npm run typecheck`, `npm run lint`, `npm test`.

## Teste

`npm test` rulează totul în câteva secunde, fără telefon și fără internet; `npm test -- diary` rulează un singur fișier. Cere Node 22.13 sau mai nou.

| Fișier | Ce acoperă |
|---|---|
| `tests/lib.test.ts` | funcțiile pure: coduri de bare, date, calorii, format, farfurie, rândurile importului |
| `tests/diary.test.ts` | jurnal, cantități acceptate, limită, zile complete și mese sărite, calendar, progres, greutate |
| `tests/foods.test.ts` | baza proprie, favorite, căutare locală, sugestii |
| `tests/scan.test.ts` | scanarea unui cod, adăugarea rapidă, copierea mesei |
| `tests/sync.test.ts` | trimiterea și primirea datelor, conflicte, lipsa internetului, fotografiile etichetelor, ieșirea din cont |
| `tests/db-connection.test.ts` | certificatul cerut de import la conexiunea cu baza de date |
| `tests/reminders.test.ts` | planul notificărilor și programarea lor |
| `tests/widget.test.ts` | datele widgetului și actualizarea lui pe Android |

- Codul din `src` rulează cu SQL adevărat, pe SQLite din Node. Doar modulele telefonului și Supabase sunt înlocuite, cu cele din `tests/fakes`.
- Testele se actualizează odată cu aplicația, în aceeași modificare: o funcție adăugată primește teste, uneia schimbate i se actualizează testele, iar cu una scoasă se șterg și testele ei. O greșeală reparată primește întâi un test care o arată.
- După ce se schimbă testele, actualizează și tabelul de mai sus, și `docs/tests.md`, unde e descris tot ce se testează.
- Un test se schimbă doar când se schimbă intenționat comportamentul, nu ca să treacă.
- Ecranele, camera, regulile din Postgres și widgetul de pe iPhone nu sunt acoperite: se verifică în aplicație, iar pe Android într-un build de tip release.
