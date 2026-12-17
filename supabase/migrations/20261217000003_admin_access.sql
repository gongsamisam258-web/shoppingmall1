begin;

alter table public.mall_admins add column is_owner boolean not null default false;
create unique index mall_admins_one_owner on public.mall_admins (is_owner) where is_owner;

create function public.mall_admin_access(p_members uuid[])
returns jsonb language sql stable security definer set search_path = ''
as $$
  select case when exists (
    select 1 from public.mall_admins where user_id = auth.uid() and is_owner
  ) then coalesce((
    select jsonb_object_agg(user_id, case when is_owner then 'owner' else 'admin' end)
    from public.mall_admins where user_id = any(p_members)
  ), '{}'::jsonb) else null end;
$$;

create function public.set_mall_admin_access(p_member uuid, p_grant boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.mall_admins where user_id = auth.uid() and is_owner) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_member is null or p_grant is null
    or not exists (select 1 from public.member_profiles where id = p_member) then
    raise exception 'Invalid member' using errcode = '22023';
  end if;
  if p_grant then
    insert into public.mall_admins (user_id) values (p_member) on conflict (user_id) do nothing;
  else
    delete from public.mall_admins where user_id = p_member and not is_owner;
  end if;
end;
$$;

revoke all on function public.mall_admin_access(uuid[]), public.set_mall_admin_access(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.mall_admin_access(uuid[]), public.set_mall_admin_access(uuid, boolean)
  to authenticated;

commit;

-- One-time setup: run separately after replacing the sample UUID with the owner's Auth user ID.
-- insert into public.mall_admins (user_id, is_owner)
-- values ('00000000-0000-0000-0000-000000000000', true)
-- on conflict (user_id) do update set is_owner = true;
