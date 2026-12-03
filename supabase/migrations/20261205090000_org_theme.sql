-- Workspace branding: each organization picks a theme preset or a custom brand colour.
-- Only admins can change it (existing organizations_update_admins policy). Safe to re-run.

alter table public.organizations
  add column if not exists theme_preset text not null default 'indigo';

alter table public.organizations
  add column if not exists theme_color text;

alter table public.organizations drop constraint if exists organizations_theme_preset_check;
alter table public.organizations add constraint organizations_theme_preset_check
  check (theme_preset in ('indigo','emerald','ocean','rose','amber','violet','teal','slate','custom'));

-- Strict hex format: the value is written into CSS, so nothing else is allowed.
alter table public.organizations drop constraint if exists organizations_theme_color_check;
alter table public.organizations add constraint organizations_theme_color_check
  check (theme_color is null or theme_color ~ '^#[0-9A-Fa-f]{6}$');

alter table public.organizations drop constraint if exists organizations_theme_custom_needs_color;
alter table public.organizations add constraint organizations_theme_custom_needs_color
  check (theme_preset <> 'custom' or theme_color is not null);
