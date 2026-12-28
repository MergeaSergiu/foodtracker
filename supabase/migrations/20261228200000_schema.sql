-- Schema Food Tracker.
-- Tabelele „personale” au user_id pe fiecare rând, deci baza e pregătită pentru mai mulți utilizatori.

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- Text fără diacritice și cu litere mici. „immutable” ca să poată fi folosit în coloane generate și indexuri.
create function public.norm(t text) returns text
language sql immutable strict parallel safe set search_path = ''
as $$ select lower(extensions.unaccent('extensions.unaccent'::regdictionary, t)) $$;

-- ───────────── Catalog (doar citire din aplicație) ─────────────

create table public.off_products (
  code text primary key,
  name text not null,
  brand text,
  unit text not null default 'g' check (unit in ('g', 'ml')),
  kcal real, protein real, carbs real, fat real, fiber real, sugars real, salt real,
  serving_g real, serving_label text,
  in_ro boolean not null default false,
  scans integer not null default 0,
  modified_at timestamptz,
  search text generated always as (public.norm(name || ' ' || coalesce(brand, ''))) stored
);
comment on table public.off_products is 'Copie filtrată din Open Food Facts, licență ODbL. Se rescrie la fiecare import.';
create index off_products_search on public.off_products using gin (search extensions.gin_trgm_ops);

create table public.generic_foods (
  id integer primary key,
  name text not null,
  name_en text not null,
  synonyms text not null default '',
  unit text not null default 'g' check (unit in ('g', 'ml')),
  kcal real not null, protein real not null, carbs real not null, fat real not null,
  serving_label text, serving_g real,
  search text generated always as (public.norm(name || ' ' || synonyms)) stored
);
comment on table public.generic_foods is 'Alimente simple din USDA SR Legacy (domeniu public). id = numărul NDB.';
create index generic_foods_search on public.generic_foods using gin (search extensions.gin_trgm_ops);

create table public.import_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'failed')),
  products integer,
  error text
);

-- ───────────── Date personale, sincronizate cu telefonul ─────────────
-- updated_at: ceasul telefonului, în milisecunde; câștigă modificarea cea mai nouă.
-- synced_at: ceasul serverului; telefonul cere doar rândurile mai noi decât ultima sincronizare.

create table public.diary_entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  meal text not null check (meal in ('mic_dejun', 'pranz', 'cina', 'gustare')),
  food_key text not null,
  name text not null,
  brand text,
  unit text not null default 'g' check (unit in ('g', 'ml')),
  qty real not null check (qty > 0),
  kcal real not null check (kcal >= 0),
  protein real, carbs real, fat real,
  created_at bigint not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp()
);
comment on column public.diary_entries.kcal is 'Valori la 100 g/ml, copiate la adăugare. Jurnalul nu se schimbă dacă produsul se schimbă.';

create table public.community_products (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  barcode text,
  name text not null,
  brand text,
  unit text not null default 'g' check (unit in ('g', 'ml')),
  kcal real not null check (kcal >= 0),
  protein real not null check (protein >= 0),
  carbs real not null check (carbs >= 0),
  fat real not null check (fat >= 0),
  status text not null default 'de_verificat' check (status in ('de_verificat', 'verificat')),
  photo_path text,
  created_at bigint not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp()
);
create unique index community_products_barcode on public.community_products (user_id, barcode)
  where barcode is not null and not deleted;

create table public.goals (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  valid_from date not null,
  kcal integer not null check (kcal between 500 and 10000),
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, valid_from)
);

create table public.weights (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  kg real not null check (kg between 20 and 500),
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, day)
);

create table public.day_status (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  skipped text[] not null default '{}',
  complete boolean not null default false,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, day)
);

create table public.favorites (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  food_key text not null,
  food jsonb not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, food_key)
);

create function public.sync_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- O modificare mai veche decât ce avem deja (telefon rămas offline) se ignoră.
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['diary_entries', 'community_products', 'goals', 'weights', 'day_status', 'favorites'] loop
    execute format('create index %I on public.%I (user_id, synced_at)', t || '_sync', t);
    execute format('create trigger sync_stamp before insert or update on public.%I for each row execute function public.sync_stamp()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "doar randurile mele" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;

  foreach t in array array['off_products', 'generic_foods', 'import_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "citire" on public.%I for select to authenticated using (true)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- ───────────── Căutare ─────────────
-- Toate cuvintele trebuie să apară. Dacă ies puține rezultate, se adaugă cele apropiate (greșeli de scriere).

create function public.search_foods(q text, lim integer default 30)
returns table (
  source text, id text, barcode text, name text, brand text, unit text,
  kcal real, protein real, carbs real, fat real, serving_g real, serving_label text
)
language plpgsql stable set search_path = '' as $$
declare
  n text := trim(regexp_replace(public.norm(left(coalesce(q, ''), 80)), '[^[:alnum:]]+', ' ', 'g'));
  want integer := least(greatest(coalesce(lim, 30), 1), 50);
  exact text;
  fuzzy text;
  found_rows integer;
begin
  if length(n) < 2 then return; end if;

  -- Câte o condiție pe cuvânt, scrisă explicit, ca să fie folosit indexul pe trigrame. n conține doar litere, cifre și spații.
  select string_agg(format('x.search like %L', '%' || w || '%'), ' and '),
         string_agg(format('%L operator(extensions.<%%) x.search', w), ' and ')
    into exact, fuzzy
    from unnest(string_to_array(n, ' ')) w;

  return query execute format($q$
    with hits as (
      select 'usda'::text src, x.id::text fid, null::text code, x.name nm, null::text br, x.unit un,
             x.kcal k, x.protein p, x.carbs c, x.fat f, x.serving_g sg, x.serving_label sl, x.search s,
             25::float8 bonus
        from public.generic_foods x where %1$s
      union all
      select 'off', x.code, x.code, x.name, x.brand, x.unit, x.kcal, x.protein, x.carbs, x.fat,
             x.serving_g, x.serving_label, x.search,
             (case when x.in_ro then 12 else 0 end) + (case when x.kcal is null then -15 else 0 end)
               + 2 * ln(1 + x.scans::float8)
        from public.off_products x where %1$s
    )
    select h.src, h.fid, h.code, h.nm, h.br, h.un, h.k, h.p, h.c, h.f, h.sg, h.sl
      from hits h
     order by h.bonus
            + (case when h.s = $1 or h.s like $1 || ' %%' or h.s like $1 || ',%%' then 25
                    when h.s like $1 || '%%' then 12
                    when h.s like '%% ' || $1 || '%%' then 6 else 0 end)
            - length(h.nm) / 8.0 desc, h.nm
     limit $2 $q$, exact) using n, want;
  get diagnostics found_rows = row_count;

  if found_rows < 5 then
    return query execute format($q$
      with near as (
        select 'usda'::text src, x.id::text fid, null::text code, x.name nm, null::text br, x.unit un,
               x.kcal k, x.protein p, x.carbs c, x.fat f, x.serving_g sg, x.serving_label sl,
               extensions.word_similarity($1, x.search) + 0.1 score
          from public.generic_foods x where %1$s and not (%2$s)
        union all
        select 'off', x.code, x.code, x.name, x.brand, x.unit, x.kcal, x.protein, x.carbs, x.fat,
               x.serving_g, x.serving_label,
               extensions.word_similarity($1, x.search) + (case when x.in_ro then 0.05 else 0 end)
          from public.off_products x where %1$s and not (%2$s)
      )
      select r.src, r.fid, r.code, r.nm, r.br, r.un, r.k, r.p, r.c, r.f, r.sg, r.sl
        from near r order by r.score desc, length(r.nm) limit 15 $q$, fuzzy, exact) using n;
  end if;
end $$;

revoke execute on function public.search_foods(text, integer) from public, anon;
grant execute on function public.search_foods(text, integer) to authenticated, service_role;

-- ───────────── Fotografiile etichetelor ─────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('etichete', 'etichete', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "etichetele mele" on storage.objects for all to authenticated
  using (bucket_id = 'etichete' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'etichete' and (storage.foldername(name))[1] = (select auth.uid())::text);
