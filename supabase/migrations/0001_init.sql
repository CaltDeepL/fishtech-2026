-- 魚の 1 ロット。buyer / sold_price / sold_at が null なら未売却
create table if not exists public.lots (
  id           uuid primary key default gen_random_uuid(),
  species      text        not null,
  amount_kg    numeric     not null check (amount_kg > 0),
  method       text        not null,
  origin       text        not null,
  landed_at    timestamptz not null,
  start_price  integer     not null check (start_price > 0),
  floor_price  integer     not null check (floor_price > 0),
  starts_at    timestamptz not null,
  duration_sec integer     not null check (duration_sec > 0),
  buyer        text,
  sold_price   integer,
  sold_at      timestamptz,
  created_at   timestamptz not null default now(),
  constraint lots_floor_le_start check (floor_price <= start_price),
  constraint lots_sold_all_or_none check (
    (buyer is null) = (sold_price is null) and (buyer is null) = (sold_at is null)
  ),
  constraint lots_sold_price_in_range check (
    sold_price is null or sold_price between floor_price and start_price
  )
);

-- 「食べたい」。件数は count(*) で数える
create table if not exists public.wants (
  id         uuid primary key default gen_random_uuid(),
  lot_id     uuid        not null references public.lots (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists wants_lot_id_idx on public.wants (lot_id);

alter table public.lots  enable row level security;
alter table public.wants enable row level security;

-- 既定の広い権限をいったん外し、必要な列だけ許す
revoke all on public.lots, public.wants from anon, authenticated;
grant select on public.lots, public.wants to anon, authenticated;
grant insert (species, amount_kg, method, origin, landed_at,
              start_price, floor_price, starts_at, duration_sec)
  on public.lots to anon, authenticated;                    -- 出品（購入列は書けない）
grant update (buyer, sold_price, sold_at)
  on public.lots to anon, authenticated;                    -- 購入（他の列は書けない）
grant insert (lot_id) on public.wants to anon, authenticated; -- 「食べたい」

drop policy if exists lots_select on public.lots;
create policy lots_select on public.lots for select to anon, authenticated using (true);
drop policy if exists lots_insert on public.lots;
create policy lots_insert on public.lots for insert to anon, authenticated with check (true);
drop policy if exists lots_buy on public.lots;
create policy lots_buy on public.lots for update to anon, authenticated
  using (sold_at is null) with check (sold_at is not null);  -- 売れていない行だけ → 先着 1 人
drop policy if exists wants_select on public.wants;
create policy wants_select on public.wants for select to anon, authenticated using (true);
drop policy if exists wants_insert on public.wants;
create policy wants_insert on public.wants for insert to anon, authenticated with check (true);
-- delete と wants の update は policy も権限も作らない（不可）

-- リアルタイム配信（画面は #11）。既に入っていればスキップ
do $$
declare t text;
begin
  foreach t in array array['lots', 'wants'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
