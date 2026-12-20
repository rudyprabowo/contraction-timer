-- ContractionTimer: Supabase Schema for Code-Only Real-Time Partner Sync
-- Run this entire script once in your Supabase project's SQL Editor.
-- For instant zero-email linking, enable:
--   Authentication -> Providers -> Anonymous Sign-Ins
-- (Google OAuth is optional and only needed if you want account backup.)

create extension if not exists "pgcrypto";

-- 1. Shared partner rooms
create table if not exists public.partner_rooms (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique,
  created_by uuid not null references auth.users (id) on delete cascade,
  active_contraction_start bigint null,
  active_started_by_name text null,
  water_broke_at bigint null,
  session_name text not null default 'Shared Session',
  updated_at timestamptz not null default now()
);

-- 2. Room members
create table if not exists public.room_members (
  room_id uuid not null references public.partner_rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null,
  email text not null default '',
  role text not null default 'partner' check (role in ('owner', 'partner')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- 3. Shared contractions
create table if not exists public.shared_contractions (
  id text primary key,
  room_id uuid not null references public.partner_rooms (id) on delete cascade,
  started_at bigint not null,
  ended_at bigint not null,
  intensity text null check (intensity in ('mild', 'moderate', 'strong')),
  note text null,
  logged_by_name text null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_shared_contractions_room_started
  on public.shared_contractions (room_id, started_at desc);

create index if not exists idx_room_members_user
  on public.room_members (user_id);

-- 4. Membership helper (SECURITY DEFINER avoids recursive RLS checks)
create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.room_members
    where room_id = p_room_id
      and user_id = auth.uid()
  );
$$;

-- 5. Enable Row-Level Security
alter table public.partner_rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.shared_contractions enable row level security;

-- partner_rooms policies
drop policy if exists "Members can view their rooms" on public.partner_rooms;
create policy "Members can view their rooms"
  on public.partner_rooms for select
  using (public.is_room_member(id) or created_by = auth.uid());

drop policy if exists "Authenticated users can create rooms" on public.partner_rooms;
create policy "Authenticated users can create rooms"
  on public.partner_rooms for insert
  with check (auth.uid() = created_by);

drop policy if exists "Members can update their rooms" on public.partner_rooms;
create policy "Members can update their rooms"
  on public.partner_rooms for update
  using (public.is_room_member(id));

drop policy if exists "Owners can delete their rooms" on public.partner_rooms;
create policy "Owners can delete their rooms"
  on public.partner_rooms for delete
  using (created_by = auth.uid());

-- room_members policies
drop policy if exists "Members can view room members" on public.room_members;
create policy "Members can view room members"
  on public.room_members for select
  using (public.is_room_member(room_id) or user_id = auth.uid());

drop policy if exists "Room creators can add themselves" on public.room_members;
create policy "Room creators can add themselves"
  on public.room_members for insert
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.partner_rooms
      where id = room_id and created_by = auth.uid()
    )
  );

drop policy if exists "Members can leave rooms" on public.room_members;
drop policy if exists "Members can leave or owner can remove" on public.room_members;
create policy "Members can leave or owner can remove"
  on public.room_members for delete
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.partner_rooms
      where id = room_id and created_by = auth.uid()
    )
  );

-- shared_contractions policies
drop policy if exists "Members can view room contractions" on public.shared_contractions;
create policy "Members can view room contractions"
  on public.shared_contractions for select
  using (public.is_room_member(room_id));

drop policy if exists "Members can insert room contractions" on public.shared_contractions;
create policy "Members can insert room contractions"
  on public.shared_contractions for insert
  with check (public.is_room_member(room_id));

drop policy if exists "Members can update room contractions" on public.shared_contractions;
create policy "Members can update room contractions"
  on public.shared_contractions for update
  using (public.is_room_member(room_id));

drop policy if exists "Members can delete room contractions" on public.shared_contractions;
create policy "Members can delete room contractions"
  on public.shared_contractions for delete
  using (public.is_room_member(room_id));

-- 6. Safe RPC for joining a room by 6-character invite code
create or replace function public.join_room_by_code(
  p_code text,
  p_display_name text,
  p_email text default ''
)
returns public.partner_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.partner_rooms;
  v_clean text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  v_clean := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));

  select * into v_room
  from public.partner_rooms
  where upper(invite_code) = v_clean
  limit 1;

  if not found then
    raise exception 'No room found for that invite code';
  end if;

  insert into public.room_members (room_id, user_id, display_name, email, role)
  values (
    v_room.id,
    auth.uid(),
    coalesce(nullif(trim(p_display_name), ''), 'Partner'),
    coalesce(trim(p_email), ''),
    case when v_room.created_by = auth.uid() then 'owner' else 'partner' end
  )
  on conflict (room_id, user_id) do update
    set display_name = excluded.display_name,
        email = excluded.email;

  return v_room;
end;
$$;

grant execute on function public.join_room_by_code(text, text, text) to authenticated;

-- 6b. Owner-only RPC to rotate the 6-character invite code (invalidates old code)
create or replace function public.regenerate_room_code(
  p_room_id uuid,
  p_new_code text
)
returns public.partner_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.partner_rooms;
  v_clean text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  v_clean := upper(regexp_replace(coalesce(p_new_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if length(v_clean) <> 6 then
    raise exception 'Invite code must be 6 characters';
  end if;

  update public.partner_rooms
  set invite_code = v_clean,
      updated_at = now()
  where id = p_room_id
    and created_by = auth.uid()
  returning * into v_room;

  if not found then
    raise exception 'Only the room owner can generate a new invite code';
  end if;

  return v_room;
end;
$$;

grant execute on function public.regenerate_room_code(uuid, text) to authenticated;

-- 7. Enable Realtime replication
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'partner_rooms'
  ) then
    alter publication supabase_realtime add table public.partner_rooms;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'room_members'
  ) then
    alter publication supabase_realtime add table public.room_members;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'shared_contractions'
  ) then
    alter publication supabase_realtime add table public.shared_contractions;
  end if;
end $$;
