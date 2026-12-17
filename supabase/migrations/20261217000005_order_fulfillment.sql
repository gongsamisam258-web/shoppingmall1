begin;

alter table public.mall_test_orders
  add column fulfillment_approved_at timestamptz,
  add column fulfillment_cancelled_at timestamptz,
  add column fulfillment_points integer not null default 0 check (fulfillment_points between 0 and 100000000);
grant select (fulfillment_approved_at, fulfillment_cancelled_at, fulfillment_points)
  on public.mall_test_orders to authenticated;

-- Approval is explicit: a customer-controlled test payment never changes live stock.
-- Cancellation is available only before dispatch and restores the same SKU quantities.
create function public.manage_mall_fulfillment(p_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_order public.mall_test_orders%rowtype;
  v_line record;
  v_product public.products%rowtype;
  v_points bigint := 0;
  v_delta integer;
begin
  if not public.is_mall_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('approve','cancel') then
    raise exception 'Invalid fulfillment action' using errcode = '22023';
  end if;
  select * into v_order from public.mall_test_orders where id = p_id for update;
  if not found then raise exception 'Order unavailable' using errcode = '22023'; end if;
  if (p_action = 'approve' and v_order.fulfillment_approved_at is not null and v_order.fulfillment_cancelled_at is null)
    or (p_action = 'cancel' and v_order.fulfillment_cancelled_at is not null) then
    return to_jsonb(v_order) - 'guest_key_hash' - 'member_id';
  end if;
  if v_order.payment_status <> 'success' or
    (p_action = 'approve' and (v_order.shipping_status <> 'ready' or v_order.fulfillment_cancelled_at is not null)) or
    (p_action = 'cancel' and (v_order.shipping_status not in ('ready','preparing') or v_order.fulfillment_approved_at is null)) then
    raise exception 'Fulfillment transition unavailable' using errcode = '22023';
  end if;

  -- Serialize approvals and cancellations affecting the same SKUs in a consistent order.
  for v_line in
    select * from jsonb_to_recordset(v_order.items) as line("productId" text, "optionId" bigint, quantity integer)
      order by "productId", "optionId"
  loop
    select * into v_product from public.products where id = v_line."productId" for update;
    if not found or (p_action = 'approve' and (not v_product.published or
        not exists (select 1 from public.categories where id = v_product.category_id and published))) then
      raise exception 'Product unavailable for fulfillment' using errcode = '22023';
    end if;
    v_delta := case when p_action = 'approve' then -v_line.quantity else v_line.quantity end;
    if v_line."optionId" is null then
      if p_action = 'approve' and exists (select 1 from public.product_options where product_id = v_product.id) then
        raise exception 'Order option is no longer valid' using errcode = '22023';
      end if;
      update public.products set stock = stock + v_delta
        where id = v_product.id and stock::bigint + v_delta between 0 and 2147483647;
    else
      update public.product_options set stock = stock + v_delta
        where id = v_line."optionId" and product_id = v_product.id and stock::bigint + v_delta between 0 and 2147483647;
    end if;
    if not found then raise exception 'Fulfillment stock unavailable' using errcode = '22023'; end if;
    if p_action = 'approve' and v_order.member_id is not null then
      v_points := v_points + v_product.points::bigint * v_line.quantity;
    end if;
  end loop;
  if v_points > 100000000 then raise exception 'Points out of range' using errcode = '22023'; end if;

  update public.mall_test_orders
    set fulfillment_approved_at = case when p_action = 'approve' then now() else fulfillment_approved_at end,
        fulfillment_cancelled_at = case when p_action = 'cancel' then now() else null end,
        fulfillment_points = v_points::integer
    where id = p_id returning * into v_order;
  return to_jsonb(v_order) - 'guest_key_hash' - 'member_id';
end;
$$;
revoke all on function public.manage_mall_fulfillment(uuid,text) from public, anon, authenticated;
grant execute on function public.manage_mall_fulfillment(uuid,text) to authenticated;

create or replace function public.ship_mall_test_order(p_id uuid, p_status text, p_carrier text, p_tracking_number text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_order public.mall_test_orders%rowtype;
  v_profile public.member_profiles%rowtype;
begin
  if not public.is_mall_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('preparing','shipped','delivered') then
    raise exception 'Invalid shipping status' using errcode = '22023';
  end if;
  select * into v_order from public.mall_test_orders where id = p_id for update;
  if not found or v_order.payment_status <> 'success' or v_order.fulfillment_cancelled_at is not null then
    raise exception 'Shipping transition unavailable' using errcode = '22023';
  end if;
  if v_order.shipping_status = p_status and
    (p_status <> 'shipped' or (v_order.carrier = p_carrier and v_order.tracking_number = p_tracking_number)) then
    return to_jsonb(v_order) - 'guest_key_hash' - 'member_id';
  end if;
  if v_order.shipping_status <> (case p_status when 'preparing' then 'ready' when 'shipped' then 'preparing' else 'shipped' end) then
    raise exception 'Shipping transition unavailable' using errcode = '22023';
  end if;
  if p_status = 'shipped' and (
    p_carrier is null or p_carrier not in ('CJ대한통운','우체국택배','롯데택배','한진택배') or
    p_tracking_number is null or
    (v_order.fulfillment_approved_at is null and p_tracking_number !~ '^TEST-[A-Z0-9-]{3,25}$') or
    (v_order.fulfillment_approved_at is not null and p_tracking_number !~ '^[0-9]{8,20}$')
  ) then raise exception 'Invalid tracking details' using errcode = '22023'; end if;

  if p_status = 'delivered' and v_order.fulfillment_approved_at is not null and
    v_order.member_id is not null and v_order.fulfillment_points > 0 then
    select * into v_profile from public.member_profiles where id = v_order.member_id for update;
    if not found or v_profile.points::bigint + v_order.fulfillment_points > 100000000 then
      raise exception 'Points out of range or member unavailable' using errcode = '22023';
    end if;
    update public.member_profiles set points = points + v_order.fulfillment_points where id = v_order.member_id;
    insert into public.member_changes (member_id, actor_id, grade_before, grade_after, points_delta, reason)
      values (v_order.member_id, auth.uid(), v_profile.grade, v_profile.grade, v_order.fulfillment_points,
        '배송 완료 자동 적립 · ' || v_order.id::text);
  end if;
  update public.mall_test_orders
    set shipping_status = p_status,
        carrier = case when p_status = 'shipped' then p_carrier else carrier end,
        tracking_number = case when p_status = 'shipped' then p_tracking_number else tracking_number end
    where id = p_id returning * into v_order;
  return to_jsonb(v_order) - 'guest_key_hash' - 'member_id';
end;
$$;

commit;
