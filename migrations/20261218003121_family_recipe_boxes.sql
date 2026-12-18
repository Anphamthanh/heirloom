-- Family recipe boxes: a box is shared by its members; every row below a box is visible only to its members.
-- Membership reads go through private.* definer helpers, because a policy on box_members that reads
-- box_members recurses (42P17).

-- if not exists: `local reset` drops public but keeps schemas a migration created.
create schema if not exists private;

-- Boxes ---------------------------------------------------------------------------------------------
create table public.boxes (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  dedication  text check (char_length(dedication) <= 280),          -- "Recipes from Grandma Lucy's kitchen"
  created_by  text not null default auth.uid() references auth."user"(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index boxes_created_by_idx on public.boxes (created_by);

create table public.box_members (
  box_id        uuid not null references public.boxes(id) on delete cascade,
  user_id       text not null references auth."user"(id) on delete cascade,
  role          text not null default 'relative' check (role in ('keeper', 'relative')),
  display_name  text not null default '' check (char_length(display_name) <= 60),
  joined_at     timestamptz not null default now(),
  primary key (box_id, user_id)
);
create index box_members_user_idx on public.box_members (user_id);

create or replace function private.my_box_ids() returns setof uuid language sql stable security definer set search_path = ''
  as $$ select box_id from public.box_members where user_id = (select auth.uid()) $$;
create or replace function private.my_keeper_box_ids() returns setof uuid language sql stable security definer set search_path = ''
  as $$ select box_id from public.box_members where user_id = (select auth.uid()) and role = 'keeper' $$;
grant usage on schema private to authenticated;
grant execute on function private.my_box_ids() to authenticated;
grant execute on function private.my_keeper_box_ids() to authenticated;

-- The creator becomes the box's first keeper.
create or replace function private.add_creator_as_keeper() returns trigger language plpgsql security definer set search_path = ''
  as $$
  begin
    insert into public.box_members (box_id, user_id, role, display_name)
    values (new.id, new.created_by, 'keeper',
            coalesce((select u.name from auth."user" u where u.id = new.created_by), ''));
    return new;
  end $$;
create trigger boxes_add_keeper after insert on public.boxes
  for each row execute function private.add_creator_as_keeper();

alter table public.boxes enable row level security;
create policy "boxes_select_member" on public.boxes for select to authenticated
  using (id in (select private.my_box_ids()) or created_by = (select auth.uid()));
create policy "boxes_insert_self" on public.boxes for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "boxes_update_keeper" on public.boxes for update to authenticated
  using (id in (select private.my_keeper_box_ids()))
  with check (id in (select private.my_keeper_box_ids()));
create policy "boxes_delete_creator" on public.boxes for delete to authenticated
  using (created_by = (select auth.uid()));
grant select, delete on public.boxes to authenticated;
grant insert (name, dedication), update (name, dedication) on public.boxes to authenticated;

alter table public.box_members enable row level security;
create policy "members_see_members" on public.box_members for select to authenticated
  using (box_id in (select private.my_box_ids()));
create policy "members_rename_self" on public.box_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "members_leave_or_keeper_removes" on public.box_members for delete to authenticated
  using (user_id = (select auth.uid()) or box_id in (select private.my_keeper_box_ids()));
grant select, delete on public.box_members to authenticated;
grant update (display_name) on public.box_members to authenticated;

-- Invites: a keeper makes a short code; anyone signed in who has it joins as a relative. -----------------
create table public.invites (
  code        text primary key default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  box_id      uuid not null references public.boxes(id) on delete cascade,
  created_by  text not null default auth.uid() references auth."user"(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '14 days'
);
create index invites_box_idx on public.invites (box_id);
alter table public.invites enable row level security;
create policy "invites_keeper_select" on public.invites for select to authenticated
  using (box_id in (select private.my_keeper_box_ids()));
create policy "invites_keeper_insert" on public.invites for insert to authenticated
  with check (box_id in (select private.my_keeper_box_ids()) and created_by = (select auth.uid()));
create policy "invites_keeper_delete" on public.invites for delete to authenticated
  using (box_id in (select private.my_keeper_box_ids()));
grant select, delete on public.invites to authenticated;
grant insert (box_id) on public.invites to authenticated;

-- Joining by code: the caller can't read invites, so a definer function checks the code and adds only the caller.
create function public.join_box(invite_code text, display_name text default '') returns uuid
  language plpgsql security definer set search_path = ''
  as $$
  declare
    uid text := (select auth.uid());
    target uuid;
  begin
    if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
    select i.box_id into target from public.invites i
      where i.code = upper(trim(invite_code)) and i.expires_at > now();
    if target is null then raise exception 'that invite code is not valid' using errcode = 'P0002'; end if;
    insert into public.box_members (box_id, user_id, role, display_name)
      values (target, uid, 'relative', left(coalesce(display_name, ''), 60))
      on conflict (box_id, user_id) do nothing;
    return target;
  end $$;
revoke execute on function public.join_box(text, text) from public, anon;
grant execute on function public.join_box(text, text) to authenticated;

-- Cards -------------------------------------------------------------------------------------------------
create table public.cards (
  id            uuid primary key default gen_random_uuid(),
  box_id        uuid not null references public.boxes(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 120),
  written_by    text not null default '' check (char_length(written_by) <= 80),   -- whose hand: "Grandma Lucy"
  written_when  text not null default '' check (char_length(written_when) <= 40), -- "about 1962"
  ingredients   text not null default '' check (char_length(ingredients) <= 8000),
  steps         text not null default '' check (char_length(steps) <= 12000),
  story         text not null default '' check (char_length(story) <= 4000),
  tags          text[] not null default '{}',
  photo         text check (char_length(photo) <= 700000),   -- JPEG data URL, downscaled in the browser (about 400 KB max)
  photo_back    text check (char_length(photo_back) <= 700000),
  thumb         text check (char_length(thumb) <= 60000),    -- small JPEG for the card grid, so a list never pulls full photos
  share_token   uuid,                                        -- set = anyone with the link can view this one card
  created_by    text not null default auth.uid() references auth."user"(id) on delete cascade,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  search        tsvector generated always as (
                  to_tsvector('simple', title || ' ' || written_by || ' ' || ingredients || ' ' || steps || ' ' || story)
                ) stored
);
create index cards_box_idx on public.cards (box_id, updated_at desc);
create index cards_created_by_idx on public.cards (created_by);
create index cards_search_idx on public.cards using gin (search);
create unique index cards_share_token_idx on public.cards (share_token) where share_token is not null;

create or replace function private.touch_updated_at() returns trigger language plpgsql set search_path = ''
  as $$ begin new.updated_at := now(); return new; end $$;
create trigger cards_touch before update on public.cards for each row execute function private.touch_updated_at();

alter table public.cards enable row level security;
create policy "cards_select_member" on public.cards for select to authenticated
  using (box_id in (select private.my_box_ids()));
create policy "cards_insert_member" on public.cards for insert to authenticated
  with check (box_id in (select private.my_box_ids()) and created_by = (select auth.uid()));
-- Family transcription is a group effort: any member may correct a card.
create policy "cards_update_member" on public.cards for update to authenticated
  using (box_id in (select private.my_box_ids()))
  with check (box_id in (select private.my_box_ids()));
create policy "cards_delete_author_or_keeper" on public.cards for delete to authenticated
  using (created_by = (select auth.uid()) or box_id in (select private.my_keeper_box_ids()));
grant select, delete on public.cards to authenticated;
grant insert (box_id, title, written_by, written_when, ingredients, steps, story, tags, photo, photo_back, thumb),
      update (title, written_by, written_when, ingredients, steps, story, tags, photo, photo_back, thumb, share_token)
  on public.cards to authenticated;

-- A shared card, read by anyone holding its link. Returns only the card's own text and front photo.
create function public.shared_card(token uuid)
  returns table (title text, written_by text, written_when text, ingredients text, steps text, story text, photo text, box_name text)
  language sql stable security definer set search_path = ''
  as $$
    select c.title, c.written_by, c.written_when, c.ingredients, c.steps, c.story, c.photo, b.name
    from public.cards c join public.boxes b on b.id = c.box_id
    where c.share_token = token
  $$;
revoke execute on function public.shared_card(uuid) from public;
grant execute on function public.shared_card(uuid) to anon, authenticated;

-- Memories: relatives add what they remember about a card. --------------------------------------------
create table public.memories (
  id          bigint generated always as identity primary key,
  card_id     uuid not null references public.cards(id) on delete cascade,
  box_id      uuid not null references public.boxes(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  author_name text not null default '' check (char_length(author_name) <= 60),
  created_by  text not null default auth.uid() references auth."user"(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index memories_card_idx on public.memories (card_id, created_at);
create index memories_created_by_idx on public.memories (created_by);

-- A memory's box must be its card's box, so membership of one box can't attach notes to another box's card.
create or replace function private.memory_box_matches() returns trigger language plpgsql set search_path = ''
  as $$
  begin
    if not exists (select 1 from public.cards c where c.id = new.card_id and c.box_id = new.box_id) then
      raise exception 'card is not in this box' using errcode = '23514';
    end if;
    return new;
  end $$;
create trigger memories_box_check before insert or update on public.memories
  for each row execute function private.memory_box_matches();

alter table public.memories enable row level security;
create policy "memories_select_member" on public.memories for select to authenticated
  using (box_id in (select private.my_box_ids()));
create policy "memories_insert_member" on public.memories for insert to authenticated
  with check (box_id in (select private.my_box_ids()) and created_by = (select auth.uid()));
create policy "memories_update_author" on public.memories for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
create policy "memories_delete_author_or_keeper" on public.memories for delete to authenticated
  using (created_by = (select auth.uid()) or box_id in (select private.my_keeper_box_ids()));
grant select, delete on public.memories to authenticated;
grant insert (card_id, box_id, body, author_name), update (body) on public.memories to authenticated;
