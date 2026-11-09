-- Phase 1 schema. See docs/SPEC.md §4.
-- RLS is enabled on every table, deny by default: a table with no policy for an operation
-- refuses it for `anon` and `authenticated`. The service role (server-only) bypasses RLS.

-- ─────────────────────────────────────────────────────────────────────────────
-- Private helpers (schema not exposed through the API)
-- ─────────────────────────────────────────────────────────────────────────────
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Households & profiles
-- ─────────────────────────────────────────────────────────────────────────────
create table public.households (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name       text not null,
  timezone   text not null default 'America/Chicago'
);

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  display_name text not null,
  email        text not null,
  household_id uuid not null references public.households (id),
  -- Target for composite FKs that keep owner/assignee inside the item's household.
  unique (id, household_id)
);
create index profiles_household_id_idx on public.profiles (household_id);

create table public.household_invites (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  household_id uuid not null references public.households (id) on delete cascade,
  invited_by   uuid references public.profiles (id) on delete set null,
  email        text not null,
  token        text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  expires_at   timestamptz not null default now() + interval '7 days',
  accepted_at  timestamptz
);
create index household_invites_household_id_idx on public.household_invites (household_id);

-- The caller's household. SECURITY DEFINER so policies on profiles can use it without recursion.
create function app_private.current_household_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select household_id from public.profiles where id = auth.uid()
$$;
grant execute on function app_private.current_household_id() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Hats
-- ─────────────────────────────────────────────────────────────────────────────
create table public.hats (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  household_id       uuid not null references public.households (id) on delete cascade,
  name               text not null check (length(trim(name)) > 0),
  color              text not null default '#6b7280' check (color ~ '^#[0-9a-fA-F]{6}$'),
  default_visibility text not null default 'private' check (default_visibility in ('private', 'shared')),
  sort_order         int not null default 0,
  unique (household_id, name),
  unique (id, household_id)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Items
-- ─────────────────────────────────────────────────────────────────────────────
create table public.items (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  household_id  uuid not null default app_private.current_household_id()
                  references public.households (id) on delete cascade,
  owner_id      uuid not null default auth.uid(),
  assigned_to   uuid,
  type          text not null check (type in ('event', 'recurring', 'deadline', 'goal', 'backlog')),
  title         text not null check (length(trim(title)) > 0),
  notes         text,
  hat_id        uuid not null,
  visibility    text not null check (visibility in ('private', 'shared')),
  start_date    date,
  end_date      date,
  start_time    time,
  end_time      time,
  rrule         text,
  rrule_until   date,
  priority      int,
  status        text not null default 'active' check (status in ('active', 'archived')),
  source        text not null default 'manual' check (source in ('manual', 'capture', 'template', 'syllabus')),
  template_key  text,

  -- Owner, assignee and hat must belong to the item's household.
  foreign key (owner_id, household_id) references public.profiles (id, household_id) on delete cascade,
  foreign key (assigned_to, household_id) references public.profiles (id, household_id),
  foreign key (hat_id, household_id) references public.hats (id, household_id),

  -- Dated types have a start date; goal/backlog don't.
  constraint items_date_by_type check (
    (type in ('event', 'recurring', 'deadline') and start_date is not null)
    or (type in ('goal', 'backlog') and start_date is null and end_date is null)
  ),
  -- Only recurring (required) and deadline (optional) carry an RRULE.
  constraint items_rrule_by_type check (
    (type = 'recurring' and rrule is not null)
    or (type = 'deadline')
    or (type in ('event', 'goal', 'backlog') and rrule is null)
  ),
  constraint items_until_needs_rrule check (rrule_until is null or rrule is not null),
  constraint items_deadline_no_time check (type <> 'deadline' or (start_time is null and end_time is null)),
  constraint items_end_after_start check (end_date is null or end_date >= start_date),
  constraint items_end_time_needs_start check (end_time is null or start_time is not null)
);
create index items_household_id_idx on public.items (household_id);
create index items_owner_id_idx on public.items (owner_id);
create index items_hat_id_idx on public.items (hat_id);

-- Visibility defaults from the hat; owner/household are immutable; only the owner may
-- change visibility; updated_at is maintained.
create function app_private.items_before_write()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.visibility is null then
      select h.default_visibility into new.visibility from public.hats h where h.id = new.hat_id;
    end if;
  else
    if new.owner_id <> old.owner_id or new.household_id <> old.household_id then
      raise exception 'items.owner_id and items.household_id cannot be changed' using errcode = '42501';
    end if;
    if new.visibility <> old.visibility and auth.uid() is not null and auth.uid() <> old.owner_id then
      raise exception 'only the owner can change an item''s visibility' using errcode = '42501';
    end if;
    new.updated_at := now();
  end if;
  return new;
end
$$;
create trigger items_before_write
  before insert or update on public.items
  for each row execute function app_private.items_before_write();

-- Can the caller see (and therefore edit) this item? Mirrors the items select policy.
create function app_private.can_access_item(p_item_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.items i
    where i.id = p_item_id
      and (
        i.owner_id = auth.uid()
        or (i.visibility = 'shared' and i.household_id = app_private.current_household_id())
      )
  )
$$;
grant execute on function app_private.can_access_item(uuid) to authenticated;

create table public.prep_steps (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  item_id     uuid not null references public.items (id) on delete cascade,
  title       text not null check (length(trim(title)) > 0),
  offset_days int not null check (offset_days > 0),
  unique (id, item_id)
);
create index prep_steps_item_id_idx on public.prep_steps (item_id);

-- occurrence_date is always the ORIGINAL (un-moved) date: the stable key of an occurrence.
create table public.occurrence_overrides (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  item_id         uuid not null references public.items (id) on delete cascade,
  occurrence_date date not null,
  action          text not null check (action in ('skip', 'move')),
  new_date        date,
  new_time        time,
  unique (item_id, occurrence_date),
  constraint overrides_shape check (
    (action = 'skip' and new_date is null and new_time is null)
    or (action = 'move' and (new_date is not null or new_time is not null))
  )
);

create table public.completions (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  item_id         uuid not null references public.items (id) on delete cascade,
  prep_step_id    uuid,
  occurrence_date date,               -- original occurrence date; null for backlog
  completed_by    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  completed_at    timestamptz not null default now(),
  note            text,
  -- A prep-step completion must reference a prep step of the same item.
  foreign key (prep_step_id, item_id) references public.prep_steps (id, item_id) on delete cascade,
  -- NULLS NOT DISTINCT: a plain unique would let duplicate backlog/main completions through.
  constraint completions_once unique nulls not distinct (item_id, prep_step_id, occurrence_date)
);
create index completions_completed_at_idx on public.completions (completed_at desc);
create index completions_completed_by_idx on public.completions (completed_by);

-- ─────────────────────────────────────────────────────────────────────────────
-- Goals
-- ─────────────────────────────────────────────────────────────────────────────
create table public.goals (
  item_id        uuid primary key references public.items (id) on delete cascade,
  created_at     timestamptz not null default now(),
  target_value   numeric not null,
  unit           text not null,
  direction      text not null check (direction in ('decrease', 'increase', 'maintain')),
  period         text not null default 'monthly' check (period in ('weekly', 'monthly', 'quarterly', 'yearly')),
  baseline_value numeric,
  year           int
);

create table public.goal_checkins (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  item_id      uuid not null references public.goals (item_id) on delete cascade,
  period_start date not null,
  value        numeric not null,
  note         text,
  created_by   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  unique (item_id, period_start)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Newsletters & AI usage (tables now; features in Phase 2)
-- ─────────────────────────────────────────────────────────────────────────────
create table public.newsletters (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('daily', 'weekly', 'monthly', 'yearly')),
  period_start  date not null,
  period_end    date not null,
  data          jsonb not null,
  summary       text,
  rendered_html text,
  sent_email_at timestamptz,
  read_at       timestamptz,
  unique (user_id, kind, period_start)
);

create table public.newsletter_prefs (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  created_at       timestamptz not null default now(),
  daily_in_app     bool not null default true,
  weekly_in_app    bool not null default true,
  monthly_in_app   bool not null default true,
  yearly_in_app    bool not null default true,
  daily_email      bool not null default false,
  weekly_email     bool not null default true,
  monthly_email    bool not null default true,
  yearly_email     bool not null default true,
  ai_summary_daily bool not null default false,
  ai_summary_other bool not null default true
);

create table public.ai_usage (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  user_id       uuid references public.profiles (id) on delete set null,
  feature       text not null,
  model         text not null,
  input_tokens  int not null default 0,
  output_tokens int not null default 0,
  cost_usd      numeric(10, 6) not null default 0
);
create index ai_usage_created_at_idx on public.ai_usage (created_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-Level Security
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.households           enable row level security;
alter table public.profiles             enable row level security;
alter table public.household_invites    enable row level security;
alter table public.hats                 enable row level security;
alter table public.items                enable row level security;
alter table public.prep_steps           enable row level security;
alter table public.occurrence_overrides enable row level security;
alter table public.completions          enable row level security;
alter table public.goals                enable row level security;
alter table public.goal_checkins        enable row level security;
alter table public.newsletters          enable row level security;
alter table public.newsletter_prefs     enable row level security;
alter table public.ai_usage             enable row level security;

-- Defense in depth: signed-out users get no table access at all.
revoke all on all tables in schema public from anon;

-- households: members read and rename. Created only by the signup trigger.
create policy households_select on public.households for select to authenticated
  using (id = (select app_private.current_household_id()));
create policy households_update on public.households for update to authenticated
  using (id = (select app_private.current_household_id()))
  with check (id = (select app_private.current_household_id()));

-- profiles: read self + household members; update own display_name only (column grant).
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or household_id = (select app_private.current_household_id()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

-- household_invites: members read. Writes come in Phase 4 (server-side).
create policy household_invites_select on public.household_invites for select to authenticated
  using (household_id = (select app_private.current_household_id()));

-- hats: household members manage.
create policy hats_all on public.hats for all to authenticated
  using (household_id = (select app_private.current_household_id()))
  with check (household_id = (select app_private.current_household_id()));

-- items: own items, plus shared items in your household. Members may edit shared items;
-- only the owner may delete. (Visibility/owner changes are guarded by the trigger.)
create policy items_select on public.items for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (visibility = 'shared' and household_id = (select app_private.current_household_id()))
  );
create policy items_insert on public.items for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and household_id = (select app_private.current_household_id())
  );
create policy items_update on public.items for update to authenticated
  using (
    owner_id = (select auth.uid())
    or (visibility = 'shared' and household_id = (select app_private.current_household_id()))
  )
  with check (
    owner_id = (select auth.uid())
    or (visibility = 'shared' and household_id = (select app_private.current_household_id()))
  );
create policy items_delete on public.items for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Children of items follow the parent item's access.
create policy prep_steps_all on public.prep_steps for all to authenticated
  using (app_private.can_access_item(item_id))
  with check (app_private.can_access_item(item_id));

create policy occurrence_overrides_all on public.occurrence_overrides for all to authenticated
  using (app_private.can_access_item(item_id))
  with check (app_private.can_access_item(item_id));

create policy completions_select on public.completions for select to authenticated
  using (app_private.can_access_item(item_id));
create policy completions_insert on public.completions for insert to authenticated
  with check (app_private.can_access_item(item_id) and completed_by = (select auth.uid()));
create policy completions_update on public.completions for update to authenticated
  using (app_private.can_access_item(item_id))
  with check (app_private.can_access_item(item_id));
create policy completions_delete on public.completions for delete to authenticated
  using (app_private.can_access_item(item_id));

create policy goals_all on public.goals for all to authenticated
  using (app_private.can_access_item(item_id))
  with check (app_private.can_access_item(item_id));

create policy goal_checkins_select on public.goal_checkins for select to authenticated
  using (app_private.can_access_item(item_id));
create policy goal_checkins_insert on public.goal_checkins for insert to authenticated
  with check (app_private.can_access_item(item_id) and created_by = (select auth.uid()));
create policy goal_checkins_update on public.goal_checkins for update to authenticated
  using (app_private.can_access_item(item_id))
  with check (app_private.can_access_item(item_id));
create policy goal_checkins_delete on public.goal_checkins for delete to authenticated
  using (app_private.can_access_item(item_id));

-- newsletters: owner reads and marks read. Built by the server (service role).
create policy newsletters_select on public.newsletters for select to authenticated
  using (user_id = (select auth.uid()));
create policy newsletters_update on public.newsletters for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- newsletter_prefs: owner reads/updates (row created at signup).
create policy newsletter_prefs_select on public.newsletter_prefs for select to authenticated
  using (user_id = (select auth.uid()));
create policy newsletter_prefs_update on public.newsletter_prefs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ai_usage: owner reads. Written by the server (service role).
create policy ai_usage_select on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));

-- ─────────────────────────────────────────────────────────────────────────────
-- Signup bootstrap: new auth user → household + profile + default hats + prefs
-- (Phase 4 invites will join an existing household instead.)
-- ─────────────────────────────────────────────────────────────────────────────
create function app_private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
                          split_part(coalesce(new.email, ''), '@', 1),
                          'Me');
begin
  insert into public.households (name) values (v_name || '''s household')
  returning id into v_household_id;

  insert into public.profiles (id, display_name, email, household_id)
  values (new.id, v_name, coalesce(new.email, ''), v_household_id);

  insert into public.hats (household_id, name, color, default_visibility, sort_order) values
    (v_household_id, 'Work',     '#2563eb', 'private', 1),
    (v_household_id, 'School',   '#7c3aed', 'private', 2),
    (v_household_id, 'Home',     '#16a34a', 'shared',  3),
    (v_household_id, 'Pets',     '#ea580c', 'shared',  4),
    (v_household_id, 'Health',   '#dc2626', 'private', 5),
    (v_household_id, 'Personal', '#0891b2', 'private', 6);

  insert into public.newsletter_prefs (user_id) values (new.id);
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_user();
