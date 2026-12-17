begin;

create table public.mall_test_orders (
  id uuid primary key,
  member_id uuid references auth.users(id) on delete cascade,
  guest_key_hash bytea,
  buyer_type text generated always as (case when member_id is null then 'guest' else 'member' end) stored,
  items jsonb not null,
  subtotal bigint not null check (subtotal >= 0),
  shipping_fee integer not null check (shipping_fee >= 0),
  total bigint generated always as (subtotal + shipping_fee) stored,
  payment_status text not null default 'pending' check (payment_status in ('pending','success','failure','cancelled')),
  shipping_status text not null default 'ready' check (shipping_status in ('ready','preparing','shipped','delivered')),
  carrier text,
  tracking_number text,
  created_at timestamptz not null default now(),
  check ((member_id is null) <> (guest_key_hash is null))
);

create index on public.mall_test_orders (member_id, created_at desc, id);
create index on public.mall_test_orders (created_at desc, id);
alter table public.mall_test_orders enable row level security;
revoke all on public.mall_test_orders from public, anon, authenticated;
grant select (id, member_id, buyer_type, items, subtotal, shipping_fee, total, payment_status,
  shipping_status, carrier, tracking_number, created_at) on public.mall_test_orders to authenticated;
create policy "Members read own test orders and administrators read all"
  on public.mall_test_orders for select to authenticated
  using (member_id = (select auth.uid()) or (select public.is_mall_admin()));

create function public.create_mall_test_order(p_id uuid, p_guest_key uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := case when p_guest_key is null then auth.uid() end;
  v_hash bytea := pg_catalog.sha256(pg_catalog.convert_to(p_guest_key::text, 'UTF8'));
  v_order public.mall_test_orders%rowtype;
  v_row record;
  v_product public.products%rowtype;
  v_option public.product_options%rowtype;
  v_snapshot jsonb := '[]'::jsonb;
  v_price integer;
  v_stock integer;
  v_option_name text;
  v_subtotal bigint := 0;
begin
  if p_id is null or (v_member is null and v_hash is null)
    or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Invalid test order' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Invalid number of items' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text, 0));
  select * into v_order from public.mall_test_orders where id = p_id;
  if found then
    if not ((v_member is not null and v_order.member_id is not distinct from v_member)
      or (v_hash is not null and v_order.guest_key_hash is not distinct from v_hash)) then
      raise exception 'Test order unavailable' using errcode = '42501';
    end if;
    return to_jsonb(v_order) - 'guest_key_hash' - 'member_id';
  end if;

  for v_row in
    select "productId", "optionId", min(quantity) as quantity, count(*) as occurrences
    from jsonb_to_recordset(p_items) as line("productId" text, "optionId" bigint, quantity integer)
    group by "productId", "optionId"
  loop
    if v_row.occurrences <> 1 or v_row.quantity is null or v_row.quantity not between 1 and 999 then
      raise exception 'Invalid test order quantity' using errcode = '22023';
    end if;
    select p.* into v_product from public.products p
      join public.categories c on c.id = p.category_id
      where p.id = v_row."productId" and p.published and c.published;
    if not found then raise exception 'Product unavailable' using errcode = '22023'; end if;

    v_option_name := null;
    if v_row."optionId" is not null then
      select * into v_option from public.product_options
        where id = v_row."optionId" and product_id = v_product.id;
      if not found then raise exception 'Option unavailable' using errcode = '22023'; end if;
      v_price := v_option.price;
      v_stock := v_option.stock;
      v_option_name := v_option.name;
    else
      if exists (select 1 from public.product_options where product_id = v_product.id) then
        raise exception 'Product option required' using errcode = '22023';
      end if;
      v_price := v_product.price;
      v_stock := v_product.stock;
    end if;

    if v_row.quantity > v_stock then raise exception 'Insufficient stock' using errcode = '22023'; end if;
    v_subtotal := v_subtotal + v_price::bigint * v_row.quantity;
    v_snapshot := v_snapshot || jsonb_build_array(jsonb_build_object('productId', v_product.id,
      'optionId', v_row."optionId", 'name', v_product.name, 'optionName', v_option_name,
      'quantity', v_row.quantity, 'unitPrice', v_price));
  end loop;

  insert into public.mall_test_orders (id, member_id, guest_key_hash, items, subtotal, shipping_fee)
    values (p_id, v_member, v_hash, v_snapshot, v_subtotal, case when v_subtotal >= 50000 then 0 else 3000 end)
    returning * into v_order;
  return to_jsonb(v_order) - 'guest_key_hash' - 'member_id';
end;
$$;

create function public.read_mall_guest_order(p_id uuid, p_guest_key uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(o) - 'guest_key_hash' - 'member_id'
  from public.mall_test_orders o
  where o.id = p_id and o.member_id is null
    and o.guest_key_hash = pg_catalog.sha256(pg_catalog.convert_to(p_guest_key::text, 'UTF8'));
$$;

create function public.pay_mall_test_order(p_id uuid, p_guest_key uuid, p_result text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_order public.mall_test_orders%rowtype;
begin
  if p_result is null or p_result not in ('success','failure','cancelled') then
    raise exception 'Invalid test payment result' using errcode = '22023';
  end if;
  select * into v_order from public.mall_test_orders where id = p_id
    and ((p_guest_key is null and member_id = auth.uid()) or (member_id is null and
      guest_key_hash = pg_catalog.sha256(pg_catalog.convert_to(p_guest_key::text, 'UTF8'))))
    for update;
  if not found then raise exception 'Test order unavailable' using errcode = '42501'; end if;
  if v_order.payment_status = 'success' then return 'success'; end if;
  update public.mall_test_orders set payment_status = p_result where id = p_id;
  return p_result;
end;
$$;

create function public.ship_mall_test_order(p_id uuid, p_status text, p_carrier text, p_tracking_number text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_order public.mall_test_orders%rowtype;
begin
  if not public.is_mall_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('preparing','shipped','delivered') then
    raise exception 'Invalid shipping status' using errcode = '22023';
  end if;
  if p_status = 'shipped' and (p_carrier is null or p_carrier not in ('CJ대한통운','우체국택배','롯데택배','한진택배')
    or p_tracking_number is null or p_tracking_number !~ '^TEST-[A-Z0-9-]{3,25}$') then
    raise exception 'Invalid test tracking details' using errcode = '22023';
  end if;
  update public.mall_test_orders
    set shipping_status = p_status,
        carrier = case when p_status = 'shipped' then p_carrier else carrier end,
        tracking_number = case when p_status = 'shipped' then p_tracking_number else tracking_number end
    where id = p_id and payment_status = 'success'
      and shipping_status = case p_status when 'preparing' then 'ready' when 'shipped' then 'preparing' else 'shipped' end
    returning * into v_order;
  if not found then raise exception 'Shipping transition unavailable' using errcode = '22023'; end if;
  return to_jsonb(v_order) - 'guest_key_hash' - 'member_id';
end;
$$;

revoke all on function public.create_mall_test_order(uuid, uuid, jsonb), public.read_mall_guest_order(uuid, uuid),
  public.pay_mall_test_order(uuid, uuid, text), public.ship_mall_test_order(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.create_mall_test_order(uuid, uuid, jsonb), public.read_mall_guest_order(uuid, uuid),
  public.pay_mall_test_order(uuid, uuid, text) to anon, authenticated;
grant execute on function public.ship_mall_test_order(uuid, text, text, text) to authenticated;

commit;
