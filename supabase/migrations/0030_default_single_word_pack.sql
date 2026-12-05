-- New rooms start with one built-in pack selected; existing room settings remain unchanged.
alter table public.rooms
  alter column enabled_categories set default array['Food']::text[];
