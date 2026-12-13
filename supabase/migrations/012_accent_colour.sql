-- 012_accent_colour.sql
-- Phase 8d: the company colour, set in Settings.
--
-- app_settings.accent_color: a six-digit hex colour in lower case ('#1d4ed8', the blue the
-- app used until now, unless it is changed). The app uses it for buttons, links, the current
-- menu item and the focus ring, and on estimates, invoices and contracts. The app also
-- refuses a colour too pale for white text; the database checks only the format.
--
-- Safe to re-run: a colour already chosen is kept.

begin;

alter table public.app_settings
  add column if not exists accent_color text not null default '#1d4ed8';

alter table public.app_settings
  drop constraint if exists app_settings_accent_color_check;
alter table public.app_settings
  add constraint app_settings_accent_color_check check (accent_color ~ '^#[0-9a-f]{6}$');

commit;
