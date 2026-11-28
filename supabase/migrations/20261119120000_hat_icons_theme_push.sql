-- Hat icons + "info only" hats/items, per-account theme, and web push subscriptions.

-- ─────────────────────────────────────────────────────────────────────────────
-- Hats: optional emoji icon, whether to still show the color with it, and whether
-- the hat's items are informational (no "Mark done"), e.g. a Holidays hat.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.hats
  add column icon       text check (icon is null or (length(icon) between 1 and 16)),
  add column show_color boolean not null default true,
  add column info_only  boolean not null default false;

-- Items: null = follow the hat; true/false overrides it for this item.
-- Only the main occurrence is affected; prep steps always need a check-off.
alter table public.items
  add column info_only boolean;

-- ─────────────────────────────────────────────────────────────────────────────
-- Profiles: light / dark / follow the device.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles
  add column theme text not null default 'system' check (theme in ('system', 'light', 'dark'));
grant update (theme) on public.profiles to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Web push subscriptions (one row per user per browser/device).
-- Sending happens server-side with the service role (daily cron).
-- ─────────────────────────────────────────────────────────────────────────────
create table public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint      text not null check (endpoint ~ '^https://' and length(endpoint) <= 2048),
  p256dh        text not null check (length(p256dh) between 1 and 256),
  auth          text not null check (length(auth) between 1 and 256),
  user_agent    text check (user_agent is null or length(user_agent) <= 512),
  -- Household-local date of the last daily push (makes the cron idempotent).
  last_daily_on date,
  unique (user_id, endpoint)
);
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;

-- Owners read, add and remove their own subscriptions. No updates from clients
-- (re-subscribing upserts via delete + insert; last_daily_on is set by the cron).
create policy push_subscriptions_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_subscriptions_insert on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
revoke update on public.push_subscriptions from authenticated;
