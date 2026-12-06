-- 0001 → … → 0018 の順に流す。何度流しても同じ結果になる（冪等）。確かめ方：scripts/test_db.sh
-- 画面（web/src/lib/lots.ts の buyLot）より先に流しても壊れない（DB が値段と時刻を上書きするだけ）。

-- 業者の購入（lots）の値段と時刻を、DB の now() で決める（ADR 0009）。
-- これまでは画面が送った sold_price・sold_at をそのまま記録していたので、API を直接叩くと
-- 競りの開始直後でも下限価格で買え、購入の時刻も好きな値にできた。
-- 画面からの購入の更新（anon / authenticated が、sold_at を空 → 入りにする）のときだけ、
-- 送られた値を捨てて、DB の now() から計算した値で上書きする。
-- RLS の with check（lots_buy_guard：競り中・business）は、このトリガーのあとの行に対して評価される。
--
-- 値段の式は web/src/lib/auction.ts の currentPrice と同じ（変えるときは両方を直す）：
--   開始〜decline_sec で開始価格 → 下限価格へ直線で下がり、以降は下限で止まる。円未満は四捨五入。
--   値段は常に正なので、Postgres の round(numeric)（0.5 は 0 から遠いほうへ）と JS の Math.round は同じ結果になる。
-- 押してから DB に届くまでの分だけ下がるので、押したときに画面で見えていた値段より数円安く記録されることがある。
-- 画面は、DB が記録した値段を読み返して表示する。
--
-- 消費者の小分けの購入（lot_portions）は変えない（値段は lot_portions_buy が下限価格 ÷ 分ける数で照合している。
-- sold_at は端末の時計のまま）。
create or replace function public.lots_set_buy_price() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  elapsed numeric;
begin
  -- 画面からの購入（anon / authenticated）だけを決め直す。管理者（ダッシュボードの SQL・service_role）が
  -- 記録を手で直すときは、送った値のまま残す。security definer にしないので、current_user は更新した人のロール
  if current_user in ('anon', 'authenticated')
     and old.sold_at is null and new.sold_at is not null then
    elapsed := extract(epoch from (now() - new.starts_at));
    new.sold_at := now();
    new.sold_price := case
      when elapsed <= 0 then new.start_price
      when elapsed >= new.decline_sec then new.floor_price
      else greatest(
        new.floor_price,
        least(
          new.start_price,
          round(new.start_price - (new.start_price - new.floor_price) * elapsed / new.decline_sec)
        )
      )::integer
    end;
  end if;
  return new;
end $$;

-- トリガー用の関数は直接は呼べないが、念のため実行の権限を外す（0017 と同じ扱い）。
-- トリガーとして動くときは権限を確かめないので、anon の購入でも動く
revoke all on function public.lots_set_buy_price() from public, anon, authenticated;

drop trigger if exists lots_set_buy_price on public.lots;
create trigger lots_set_buy_price
  before update on public.lots
  for each row execute function public.lots_set_buy_price();
