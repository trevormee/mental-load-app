-- Phase 2 step 4: invites (SPEC F9).
-- An invited person's account is created by the server (Supabase admin invite). When their
-- auth user is created, the signup trigger finds the pending invite for that email and puts
-- their profile straight into the inviter's household instead of creating a new one.

-- One pending invite per email (an email can be invited to only one household at a time).
create unique index household_invites_one_pending_per_email
  on public.household_invites (lower(email))
  where accepted_at is null;

-- Members create invites for their own household, as themselves; members can cancel them.
create policy household_invites_insert on public.household_invites for insert to authenticated
  with check (
    household_id = (select app_private.current_household_id())
    and invited_by = (select auth.uid())
  );
create policy household_invites_delete on public.household_invites for delete to authenticated
  using (household_id = (select app_private.current_household_id()));

create or replace function app_private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_invite_id uuid;
  v_name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
                          split_part(coalesce(new.email, ''), '@', 1),
                          'Me');
begin
  -- Invited? Join that household (no new household or hats).
  select i.id, i.household_id into v_invite_id, v_household_id
  from public.household_invites i
  where lower(i.email) = lower(coalesce(new.email, ''))
    and i.accepted_at is null
    and i.expires_at > now()
  order by i.created_at desc
  limit 1;

  if v_invite_id is not null then
    insert into public.profiles (id, display_name, email, household_id)
    values (new.id, v_name, coalesce(new.email, ''), v_household_id);
    insert into public.newsletter_prefs (user_id) values (new.id);
    update public.household_invites set accepted_at = now() where id = v_invite_id;
    return new;
  end if;

  -- Otherwise: a new household of their own with the default hats.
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
