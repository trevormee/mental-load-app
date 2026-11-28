-- Same-day prep steps (offset 0 = a checklist for the day itself) and per-account
-- defaults for the "New item" form.

-- ─────────────────────────────────────────────────────────────────────────────
-- Prep steps: allow 0 days before (the occurrence date itself), and keep their order.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.prep_steps
  drop constraint prep_steps_offset_days_check,
  add constraint prep_steps_offset_days_check check (offset_days >= 0),
  -- Order the user entered the steps in (matters for same-day checklists).
  add column sort_order int not null default 0;

-- ─────────────────────────────────────────────────────────────────────────────
-- Profiles: default type and hat pre-selected when creating an item.
-- null = app default (Event / first hat). Deleting the hat clears the default.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles
  add column default_item_type text
    check (default_item_type is null or default_item_type in ('event', 'recurring', 'deadline', 'goal', 'backlog')),
  add column default_hat_id uuid references public.hats (id) on delete set null;

grant update (default_item_type, default_hat_id) on public.profiles to authenticated;
