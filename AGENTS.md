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
- Înainte de predare: `npm run typecheck`, `npm run lint`, `npm test`.
