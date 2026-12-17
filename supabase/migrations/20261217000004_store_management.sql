begin;

-- Public reads continue to use the original published-only policies.
create policy "Mall admins read all products" on public.products
  for select to authenticated using ((select public.is_mall_admin()));
create policy "Mall admins add products" on public.products
  for insert to authenticated with check ((select public.is_mall_admin()));
create policy "Mall admins edit products" on public.products
  for update to authenticated using ((select public.is_mall_admin()))
  with check ((select public.is_mall_admin()));
grant insert (id, category_id, name, summary, image, brand, status, published, regular_price, price, stock, points),
  update (category_id, name, summary, image, brand, status, published, regular_price, price, stock, points)
  on public.products to authenticated;

create policy "Mall admins add product options" on public.product_options
  for insert to authenticated with check ((select public.is_mall_admin()));
create policy "Mall admins edit product options" on public.product_options
  for update to authenticated using ((select public.is_mall_admin()))
  with check ((select public.is_mall_admin()));
grant insert (product_id, name, price, stock), update (name, price, stock)
  on public.product_options to authenticated;
grant usage on sequence public.product_options_id_seq to authenticated;

create policy "Mall admins read all categories" on public.categories
  for select to authenticated using ((select public.is_mall_admin()));
create policy "Mall admins add categories" on public.categories
  for insert to authenticated with check ((select public.is_mall_admin()));
create policy "Mall admins edit categories" on public.categories
  for update to authenticated using ((select public.is_mall_admin()))
  with check ((select public.is_mall_admin()));
grant insert (id, parent_id, name, position, published), update (name, position, published)
  on public.categories to authenticated;

-- Preserve the current grade even if another operator has just edited it.
create function public.adjust_mall_member_points(p_member uuid, p_points_delta integer, p_reason text)
returns public.member_profiles language plpgsql security definer set search_path = ''
as $$
declare
  current_grade text;
begin
  if not public.is_mall_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_points_delta is null or p_points_delta = 0 then
    raise exception 'Invalid points change' using errcode = '22023';
  end if;
  select grade into current_grade from public.member_profiles where id = p_member for update;
  if not found then raise exception 'Member not found' using errcode = '22023'; end if;
  return public.change_mall_member(p_member, current_grade, p_points_delta, p_reason);
end;
$$;
revoke all on function public.adjust_mall_member_points(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.adjust_mall_member_points(uuid, integer, text) to authenticated;

commit;
