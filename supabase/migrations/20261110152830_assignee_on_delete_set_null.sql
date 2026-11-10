-- Deleting a profile that is assigned to someone else's item used to fail (the composite FK
-- had no ON DELETE action). Now only the assignee is cleared; the item and its household stay.
-- Postgres 15+ column-list form: SET NULL (assigned_to) leaves household_id untouched.
alter table public.items drop constraint items_assigned_to_household_id_fkey;
alter table public.items
  add constraint items_assigned_to_household_id_fkey
  foreign key (assigned_to, household_id) references public.profiles (id, household_id)
  on delete set null (assigned_to);
