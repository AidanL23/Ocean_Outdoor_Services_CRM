-- 007_next_number_guard.sql
-- Phase 5 review fix: the database itself keeps the next project (P) and maintenance (M)
-- numbers above every number already used.
--
-- Until now the Settings page checked this in the app before saving. That check could miss
-- numbers (it read at most 1,000 M invoices) and ran apart from the save (a project created
-- in between could be missed). A wrong next number makes every later project or maintenance
-- invoice fail with a duplicate-number error.
--
-- 1. A trigger on app_settings refuses to lower a next number to one already used.
--    Raising it is always allowed, so the numbering triggers (which only add 1, or move it
--    past an imported number) are unaffected. The check runs in the same statement as the
--    save, with the settings row locked, so nothing can slip in between.
-- 2. Stops (and changes nothing) if a next number is already at or below a used one.
--
-- Safe to re-run.

begin;

create or replace function public.app_settings_next_numbers()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  highest integer;
begin
  if new.next_project_number < old.next_project_number then
    select max(project_number) into highest from public.jobs;
    if highest is not null and new.next_project_number <= highest then
      raise exception 'P% is already used, so the next project number must be % or more.',
        highest, highest + 1;
    end if;
  end if;

  if new.next_maintenance_number < old.next_maintenance_number then
    select max(substr(number, 2)::integer) into highest
    from public.invoices
    where number ~ '^M[0-9]+$';
    if highest is not null and new.next_maintenance_number <= highest then
      raise exception 'M% is already used, so the next maintenance invoice number must be % or more.',
        highest, highest + 1;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists app_settings_next_numbers on public.app_settings;
create trigger app_settings_next_numbers
  before update on public.app_settings
  for each row execute function public.app_settings_next_numbers();

-- The next numbers must already be above every number used.
do $$
declare
  s public.app_settings;
  highest_p integer;
  highest_m integer;
begin
  select * into s from public.app_settings where id;
  select max(project_number) into highest_p from public.jobs;
  select max(substr(number, 2)::integer) into highest_m
  from public.invoices
  where number ~ '^M[0-9]+$';

  if s.next_project_number <= coalesce(highest_p, 0) then
    raise exception 'The next project number (%) is not above P%. Fix it in app_settings first.',
      s.next_project_number, highest_p;
  end if;
  if s.next_maintenance_number <= coalesce(highest_m, 0) then
    raise exception 'The next maintenance number (%) is not above M%. Fix it in app_settings first.',
      s.next_maintenance_number, highest_m;
  end if;
end $$;

commit;
