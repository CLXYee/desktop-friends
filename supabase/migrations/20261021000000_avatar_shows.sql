-- Avatars together: friends' companions on your desktop while you chat, and group avatar shows.
--
-- - profiles.companion_posture / companion_auto: what someone's companion is doing right now and whether it
--   picks that itself (Automatic) or it is pinned. Friends and group members see it mirrored on their desktop.
-- - avatar_shows: a group chat's avatar show, started from the chat; at most one per chat while it runs.
-- - avatar_show_members: who joined it and when (the order the avatars line up in, first one on the right).
--   Someone is in at most one show at a time. Leaving the group takes you out of its show; the show ends when
--   its last member leaves.
--
-- Like the chat tables, only the backend (the table owner) uses these: row-level security is on with no
-- policies, and anon/authenticated get no privileges. Apply after 20261019000000_chat.sql. Safe to run again.

-- ---------------------------------------------------------------------------------------------------
-- The companion's posture, mirrored to friends and group members
-- ---------------------------------------------------------------------------------------------------

alter table public.profiles
  add column if not exists companion_posture text not null default 'waving'
    check (companion_posture in ('waving', 'studying', 'sleeping', 'gaming', 'away')),
  add column if not exists companion_auto boolean not null default true;

comment on column public.profiles.companion_posture is 'What the user''s companion is doing now (reported by their app).';
comment on column public.profiles.companion_auto is 'True when the companion picks its posture itself (Automatic), false when the user pinned one.';

-- ---------------------------------------------------------------------------------------------------
-- Group avatar shows
-- ---------------------------------------------------------------------------------------------------

create table if not exists public.avatar_shows (
  id uuid primary key default gen_random_uuid(),
  -- One show per chat while it runs; ended shows are deleted.
  conversation_id uuid not null unique references public.conversations (id) on delete cascade,
  started_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  -- Lets members point at (show, chat) together, so a member is always a member of the show's chat.
  unique (id, conversation_id)
);

comment on table public.avatar_shows is 'A group chat''s running avatar show: members'' companions line up on each other''s desktops.';

create table if not exists public.avatar_show_members (
  show_id uuid not null,
  conversation_id uuid not null,
  user_id uuid not null,
  joined_at timestamptz not null default now(),
  primary key (show_id, user_id),
  foreign key (show_id, conversation_id) references public.avatar_shows (id, conversation_id) on delete cascade,
  -- Leaving the group (and so its chat) takes you out of its show.
  foreign key (conversation_id, user_id) references public.conversation_members (conversation_id, user_id) on delete cascade
);

comment on table public.avatar_show_members is 'Who is in an avatar show; joined_at orders the line-up (first on the right).';

-- One show at a time per person.
create unique index if not exists avatar_show_members_user_key on public.avatar_show_members (user_id);
create index if not exists avatar_show_members_conversation_idx on public.avatar_show_members (conversation_id);

-- A show ends when its last member leaves, however they leave (also when leaving the group).
create or replace function public.end_empty_avatar_show()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.avatar_shows show
  where show.id = old.show_id
    and not exists (select 1 from public.avatar_show_members member where member.show_id = old.show_id);
  return old;
end;
$$;

drop trigger if exists avatar_show_members_end_empty on public.avatar_show_members;
create trigger avatar_show_members_end_empty
  after delete on public.avatar_show_members
  for each row execute function public.end_empty_avatar_show();

-- ---------------------------------------------------------------------------------------------------
-- Not reachable through Supabase's API: only the backend uses these tables.
-- ---------------------------------------------------------------------------------------------------

alter table public.avatar_shows enable row level security;
alter table public.avatar_show_members enable row level security;

revoke all on public.avatar_shows, public.avatar_show_members from anon, authenticated;
revoke execute on function public.end_empty_avatar_show() from public, anon, authenticated;
