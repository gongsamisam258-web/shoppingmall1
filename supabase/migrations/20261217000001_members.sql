begin;

create table public.member_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  grade text not null default 'standard' check (grade in ('standard', 'silver', 'gold')),
  points integer not null default 0 check (points between 0 and 100000000),
  created_at timestamptz not null default now()
);

-- Administrator assignment is available to database operators only.
create table public.mall_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.member_changes (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.member_profiles(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  grade_before text not null,
  grade_after text not null,
  points_delta integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);

alter table public.member_profiles enable row level security;
alter table public.mall_admins enable row level security;
alter table public.member_changes enable row level security;
revoke all on public.member_profiles, public.mall_admins, public.member_changes from public, anon, authenticated;
grant select on public.member_profiles, public.member_changes to authenticated;

create function public.is_mall_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.mall_admins where user_id = auth.uid());
$$;
revoke all on function public.is_mall_admin() from public, anon, authenticated;
grant execute on function public.is_mall_admin() to authenticated;

create policy "Own profile or mall administrator" on public.member_profiles
for select to authenticated using (id = (select auth.uid()) or (select public.is_mall_admin()));

create policy "Administrators read change history" on public.member_changes
for select to authenticated using ((select public.is_mall_admin()));

create function public.init_mall_member()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.member_profiles (id, display_name)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'), 40), ''), '회원'));
  return new;
end;
$$;
revoke all on function public.init_mall_member() from public, anon, authenticated;

create trigger init_mall_member_after_signup
after insert on auth.users for each row execute function public.init_mall_member();

insert into public.member_profiles (id, display_name, created_at)
select id, coalesce(nullif(left(btrim(raw_user_meta_data->>'display_name'), 40), ''), '회원'), created_at
from auth.users on conflict (id) do nothing;

create function public.change_mall_member(p_member uuid, p_grade text, p_points_delta integer, p_reason text)
returns public.member_profiles language plpgsql security definer set search_path = ''
as $$
declare
  before_change public.member_profiles;
  after_change public.member_profiles;
begin
  if not public.is_mall_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_grade is null or p_grade not in ('standard','silver','gold')
    or p_points_delta is null or abs(p_points_delta::bigint) > 1000000
    or p_reason is null or char_length(btrim(p_reason)) not between 1 and 200 then
    raise exception 'Invalid member change' using errcode = '22023';
  end if;
  select * into before_change from public.member_profiles where id = p_member for update;
  if not found then raise exception 'Member not found' using errcode = '22023'; end if;
  if before_change.points + p_points_delta not between 0 and 100000000 then
    raise exception 'Points out of range' using errcode = '22023';
  end if;
  if before_change.grade = p_grade and p_points_delta = 0 then return before_change; end if;
  update public.member_profiles set grade = p_grade, points = points + p_points_delta
    where id = p_member returning * into after_change;
  insert into public.member_changes (member_id, actor_id, grade_before, grade_after, points_delta, reason)
    values (p_member, auth.uid(), before_change.grade, p_grade, p_points_delta, btrim(p_reason));
  return after_change;
end;
$$;
revoke all on function public.change_mall_member(uuid,text,integer,text) from public, anon, authenticated;
grant execute on function public.change_mall_member(uuid,text,integer,text) to authenticated;

commit;

-- To grant the first admin, replace the example UUID with a test user's ID
-- from Supabase Dashboard → Authentication → Users, then run separately:
-- insert into public.mall_admins (user_id) values ('00000000-0000-0000-0000-000000000000');
